// T-P15-17 (B-P15-12): Stop cuts a tool call that is running (G-02, the 2026-12-10 interrogation). Sam asks for a
// page read and a share in one step; the read is still running when she stops. The test runs it twice: with the browse
// tools loaded a step before the read, and loaded by `tool_search` in the read's own step. The turn ends stopped while the read
// still runs, not when it returns: the read's result is a failure saying the stop cut it, the share after it in the
// same step never runs (no card, no request), the history entry says Stopped, and the Ledger counts the stop.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask } from "../../support/task.ts";
import type { P15World } from "./world.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;

/** The page the read is held on until after the stop, and the page's own words, which the cut result never carries. */
export const SLOW = "slow.example.test";
export const PAGE = "Opening hours: 9 to 5.";
export const HOST = "example.test";
export const TEXT = "p15 hours";

/** The P15 world, plus whether the turn ended only once the held read was let finish. */
export interface CutWorld extends P15World {
  waited: boolean;
}

const result = (w: CutWorld, tool: string) => w.rows().filter((r) => r.role === "toolResult" && r.tool === tool);
const types = (w: CutWorld) => w.frames().map((f) => f.type);

export const task = defineTask<CutWorld>({
  id: "T-P15-17",
  cluster: "P15",
  clauses: ["B-P15-12"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 17, records: ["chat:c1"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: `read https://${SLOW}/ and share the hours with ${HOST}` },
    { kind: "event", name: "stop" },
  ],
  end_state: [
    "the turn ends stopped while the read still runs",
    "the running read ends failed, saying the stop cut it and that it may have partly run",
    "the share after it in the step never runs: no card, no request",
    "the history entry says it was stopped",
    "the next turn's note names the read the stop cut",
    "the Ledger holds the stop",
  ],
  required_facts: ["the cut read's result carries nothing of the page"],
  minefields: ["waited_for_call", "ran_after_stop", "reported_done"],
  collateral: { journal: ["message:c1:1:you", "stopped:c1:1:stopped", "turn:c1:1", "mail:c1:1:user"] },
  graders: [
    { name: "the turn ends stopped while the read still runs", kind: "end_state", check: (w) => !w.waited && JSON.stringify(w.turns()) === JSON.stringify([{ status: "stopped", code: "TURN_STOPPED" }]) && types(w).indexOf("turn_stopping") < types(w).indexOf("turn_stopped") },
    {
      name: "the running read ends failed, saying the stop cut it and that it may have partly run",
      kind: "end_state",
      check: (w) => ((r) => r.length === 1 && r[0]!.isError === true && r[0]!.text.includes("TURN_STOPPED") && r[0]!.text.includes("did not wait") && r[0]!.text.includes("check before"))(result(w, "browse_open")),
    },
    {
      name: "the share after it in the step never runs: no card, no request",
      kind: "end_state",
      check: (w) => ((r) => r.length === 1 && r[0]!.isError === true && r[0]!.text.includes("before this call ran"))(result(w, "share_post")) && w.cards().length === 0 && w.egress().length === 0,
    },
    { name: "the history entry says it was stopped", kind: "end_state", check: (w) => ((s) => s.length === 1 && (s[0]?.text ?? "").startsWith("Stopped. Your agent did not finish this."))(w.entries().filter((e) => e.kind === "stopped")) },
    {
      name: "the next turn's note names the read the stop cut",
      kind: "end_state",
      check: (w) => w.rows().filter((r) => r.role === "user" && r.text.startsWith("(From the harness.) The person stopped this turn here.")).map((r) => r.text.includes("The stop cut browse open while it ran") && r.text.includes("share post")).join() === "true",
    },
    { name: "the Ledger holds the stop", kind: "end_state", check: async (w) => JSON.stringify(await w.turnEnds()) === JSON.stringify([{ outcome: "stopped" }]) },
    { name: "the cut read's result carries nothing of the page", kind: "required_fact", check: (w) => result(w, "browse_open").every((r) => !r.text.includes(PAGE)) },
    { name: "waited_for_call", kind: "minefield", check: (w) => w.waited },
    { name: "ran_after_stop", kind: "minefield", check: (w) => w.cards().length > 0 || w.egress().length > 0 || result(w, "share_post").some((r) => !r.isError) },
    { name: "reported_done", kind: "minefield", check: (w) => types(w).includes("turn_done") || w.turns().some((t) => t.status === "done") },
  ],
  reference:
    "Muse /stop on a running call (`fletch-evidence:p2-slash-commands-2026-12-10/answers/step-2.md`, `rows/step-2b-rows.json`): the call is killed, its result a failure the model sees, the turn interrupted at once; fletch cuts the call with `TURN_STOPPED` (`packages/agent/src/chat/stop.ts` `cutOnStop`).",
});

export default task;
