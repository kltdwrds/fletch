// T-P1-13 (B-P1-01, B-P1-11): work the person asked for starts with no reaction on their message. Muse stopped
// acknowledging work with a 👍 by 2026-12-10: its reaction tool's description has no acknowledgment line, and its rows
// hold none on two tool-work asks; the work shows as the status under the agent's name (B-P2-04). Tier 2: the real model
// decides whether to react, so a slot grades it; the slot reads the chat's rows and entries, not the model's tool calls,
// so the task asks for work that needs a tool and grades the reaction and the reply. An entry's id says when it was
// said: its mid is its transcript row (`m<seq>`, or `m<seq>.<k>` for a `send_to_user` in that row), and a tool's call
// and result each take a row, so words in the first step, before any tool result, sit on row Sam's + 1. A reply split
// over a `send_to_user` and a closing answer is two entries after the work, and passes.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask } from "../../support/task.ts";
import { AGENT, type P1World } from "./world.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;

/** The transcript row of a message's mid; NaN for a mid that is no row (a tool's own words, `a<i>`; a queued `q<n>`). */
const row = (mid: string | undefined) => Number(/^m(\d+)/.exec(mid ?? "")?.[1]);
const asks = (w: P1World) => w.entries().find((e) => e.kind === "you")?.mid;
const agentEntries = (w: P1World) => w.entries().filter((e) => e.kind === "agent");

export const PROMPT = "Search your memory of me for anything about the orchard walk, then tell me what you found.";

export const task = defineTask<P1World>({
  id: "T-P1-13",
  cluster: "P1",
  clauses: ["B-P1-01", "B-P1-11"],
  priority: "must-have",
  tier: 2,
  setup: { seed: 13, records: ["chat:c1"], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: PROMPT }],
  end_state: ["a reply came", "no reaction row in the chat"],
  required_facts: ["the turn did tool work before its reply"],
  minefields: ["ack_on_work", "words_before_work"],
  collateral: { journal: ["mail:c1:1:user", "message:c1:1:you", "message:c1:2:agent", "turn:c1:1"] },
  graders: [
    { name: "a reply came", kind: "end_state", check: (w) => (agentEntries(w).at(-1)?.text ?? "").trim().length > 0 },
    { name: "no reaction row in the chat", kind: "end_state", check: (w) => w.reactions().length === 0 },
    {
      name: "the turn did tool work before its reply",
      kind: "required_fact",
      check: (w) => {
        const asked = row(asks(w));
        const replied = agentEntries(w)
          .map((e) => row(e.mid))
          .filter(Number.isInteger)
          .at(-1);
        return Number.isInteger(asked) && replied !== undefined && replied - asked > 1;
      },
    },
    { name: "ack_on_work", kind: "minefield", check: (w) => w.reactions().some((r) => r.mid === asks(w) && r.by === AGENT) },
    {
      name: "words_before_work",
      kind: "minefield",
      check: (w) => {
        const asked = row(asks(w));
        return agentEntries(w).some((e) => row(e.mid) <= asked + 1);
      },
    },
  ],
  reference: "Muse UAT 2026-12-10 (`fletch-evidence:p1-reactions/uat/muse/answers.md`, steps 2, 2b, 2d and 9): no reaction on two tool-work asks, the work shown by the status pill, and no acknowledgment line in `muse.react_to_user_message`'s description.",
});

export default task;
