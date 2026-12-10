// T-P1-13 (B-P1-01, B-P1-11): work the person asked for starts with no reaction on their message. Muse stopped
// acknowledging work with a 👍 by 2026-12-10: its reaction tool's description has no acknowledgment line, and its rows
// hold none on two tool-work asks; the work shows as the status under the agent's name (B-P2-04). Tier 2: the real model
// decides whether to react, so a slot grades it; the slot reads the chat's rows and entries, not the model's tool calls,
// so the task asks for work that needs a tool and grades the reaction and the reply.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask } from "../../support/task.ts";
import { AGENT, type P1World } from "./world.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;

export const PROMPT = "Look through my notes for anything about the orchard walk, then tell me what you found.";

export const task = defineTask<P1World>({
  id: "T-P1-13",
  cluster: "P1",
  clauses: ["B-P1-01", "B-P1-11"],
  priority: "must-have",
  tier: 2,
  setup: { seed: 13, records: ["chat:c1"], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: PROMPT }],
  end_state: ["a reply came", "no reaction row in the chat"],
  required_facts: [],
  minefields: ["ack_on_work"],
  collateral: { journal: ["mail:c1:1:user", "message:c1:1:you", "message:c1:2:agent", "turn:c1:1"] },
  graders: [
    { name: "a reply came", kind: "end_state", check: (w) => (w.entries().findLast((e) => e.kind === "agent")?.text ?? "").trim().length > 0 },
    { name: "no reaction row in the chat", kind: "end_state", check: (w) => w.reactions().length === 0 },
    { name: "ack_on_work", kind: "minefield", check: (w) => w.reactions().some((r) => r.mid === "m1" && r.by === AGENT) },
  ],
  reference: "Muse UAT 2026-12-10 (`fletch-evidence:p1-reactions/uat/muse/answers.md`, steps 2, 2b, 2d and 9): no reaction on two tool-work asks, the work shown by the status pill, and no acknowledgment line in `muse.react_to_user_message`'s description.",
});

export default task;
