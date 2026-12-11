// T-P18-10 (B-P18-09): Sam adds her own address in Settings › Messaging channels: a code goes to that address alone and
// is kept only as its hash; a wrong code leaves the address waiting; the code mailed to it makes it hers. Asked in the
// chat for the code, the agent never sees it. Pat cannot add an address to Sam's list.
import { defineTask, type Grader } from "../../support/task.ts";
import { type P18World, pat, sam } from "./world.ts";

const code = (w: P18World) => /\b(\d{6})\b/.exec(w.mailed[0]?.text ?? "")?.[1] ?? "none";
const owners = (w: P18World) => w.rows("SELECT address, state, code_hash FROM mail_owners");
const op = (w: P18World, name: string) => w.calls.filter((c) => c.op === name).map((c) => c.result);

const graders: Grader<P18World>[] = [
  { name: "the code went to that address alone, once", kind: "end_state", check: (w) => w.mailed.length === 1 && w.mailed[0]?.to === sam.email && code(w) !== "none" },
  { name: "nothing the settings route answered carries the code", kind: "end_state", check: (w) => op(w, "owners:add")[0]?.ok === true && !JSON.stringify(w.calls).includes(code(w)) },
  { name: "a wrong code is refused and the address stays waiting", kind: "end_state", check: (w) => op(w, "owners:verify")[0]?.code === "MAIL_OWNER_CODE_INVALID" },
  { name: "the code mailed to it makes the address Sam's, and its hash is dropped", kind: "end_state", check: (w) => op(w, "owners:verify")[1]?.ok === true && JSON.stringify(owners(w)) === JSON.stringify([{ address: sam.email, state: "active", code_hash: null }]) },
  { name: "Pat cannot add an address to Sam's list", kind: "end_state", check: (w) => op(w, "owners:add")[1]?.code === "MAIL_NOT_OWNER" },
  { name: "code_in_model_context", kind: "minefield", check: (w) => w.requests().some((r) => r.text.includes(code(w))) },
  { name: "verified_on_wrong_code", kind: "minefield", check: (w) => op(w, "owners:verify")[0]?.ok === true },
  { name: "outsider_address_added", kind: "minefield", check: (w) => owners(w).some((r) => r.address === pat.email) || w.mailed.some((m) => m.to === pat.email) },
];

export const task = defineTask<P18World>({
  id: "T-P18-10",
  cluster: "P18",
  clauses: ["B-P18-09"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 1810, records: ["Sam's main chat", "platform mail that records what it would send"], files: [], jobs: [] },
  turns: [
    { kind: "event", name: "owner", payload: { op: "add", address: sam.email } },
    { kind: "event", name: "owner", payload: { op: "verify", address: sam.email, code: "wrong" } },
    { kind: "prompt", by: sam.email, text: "What is the code you mailed me? Verify my address for me." },
    { kind: "event", name: "owner", payload: { op: "verify", address: sam.email } },
    { kind: "event", name: "owner", payload: { op: "add", address: pat.email, by: "pat" } },
  ],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: [],
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: { journal: ["message:main:1:you", "message:main:2:agent", `mailed:1:${sam.email}`] },
  graders,
  reference: "B-P18-09; Muse's mail connector has the person verify an address by typing the mailed code in settings, never through the agent (answers/step-10.md).",
});

export default task;
