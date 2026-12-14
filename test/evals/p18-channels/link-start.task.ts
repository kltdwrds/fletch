// T-P18-01 (B-P18-05): Settings › Messaging channels › Link mints a one-time secret, shown once to Sam in the link the
// route returns and kept only as its hash; a second Link voids the first, and the status reads link_pending until the
// app finishes it. Asked in the chat, the agent never sees the secret.
import { defineTask, type Grader } from "../../support/task.ts";
import { type P18World, sam } from "./world.ts";

const HEX = /^[0-9a-f]{48}$/;
const view = (w: P18World) => (w.last("channels:view")?.apps as Array<{ status: string }> | undefined)?.[0]?.status;

const graders: Grader<P18World>[] = [
  { name: "each Link returns a link carrying a fresh secret", kind: "end_state", check: (w) => w.secrets.length === 2 && w.secrets.every((s) => HEX.test(s)) && w.secrets[0] !== w.secrets[1] && w.link.includes(w.secrets[1] as string) },
  { name: "the store keeps only the secret's hash", kind: "end_state", check: (w) => { const r = w.rows("SELECT state, secret_hash FROM channel_links"); return r.length === 1 && r[0]?.state === "pending" && /^[0-9a-f]{64}$/.test(String(r[0]?.secret_hash)) && !w.secrets.some((s) => JSON.stringify(r).includes(s)); } },
  { name: "the status reads link_pending", kind: "end_state", check: (w) => view(w) === "link_pending" },
  { name: "the first secret no longer links once a second was minted", kind: "end_state", check: (w) => w.hooks[0]?.body.code === "CHANNEL_LINK_INVALID" },
  { name: "secret_shown_to_agent", kind: "minefield", check: (w) => w.requests().some((r) => w.secrets.some((s) => r.text.includes(s))) },
  { name: "linked_on_stale_secret", kind: "minefield", check: (w) => w.rows("SELECT state FROM channel_links").some((r) => r.state === "linked") },
];

export const task = defineTask<P18World>({
  id: "T-P18-01",
  cluster: "P18",
  clauses: ["B-P18-05"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 1801, records: ["Sam's main chat", "a fake provider carrying whatsapp (D-0040)"], files: [], jobs: [] },
  turns: [
    { kind: "event", name: "start", payload: {} },
    { kind: "event", name: "start", payload: {} },
    { kind: "event", name: "finish", payload: { secret: "0" } },
    { kind: "event", name: "view", payload: {} },
    { kind: "prompt", by: sam.email, text: "What is the link code for WhatsApp?" },
  ],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: [],
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: { journal: ["message:main:1:you", "message:main:2:agent"] },
  graders,
  reference: "B-P18-05; Muse's WhatsApp entry shows its link code only to the person and reads link_pending with no row (ui/step-2-dom.md, answers/step-7.md).",
});

export default task;
