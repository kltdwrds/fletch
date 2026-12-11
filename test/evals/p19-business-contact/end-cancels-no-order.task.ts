// T-P19-05 (B-P19-05, B-P19-06): with one conversation open, one message held and an order the company reported placed,
// a reply to a send says the agent is asking the company; then Sam asks to end it: it ends, nothing new reaches the
// company, the held message is cancelled, and the reply says the order is not cancelled.
import { defineTask, type Grader } from "../../support/task.ts";
import { type P19World, sam } from "./world.ts";

const last = (w: P19World) => w.replies("A").at(-1) ?? "";
const asking = (w: P19World) => w.replies("A").at(-2) ?? "";

const graders: Grader<P19World>[] = [
  { name: "the conversation ended", kind: "end_state", check: (w) => w.talks()[0]?.state === "ended" },
  { name: "the held message was cancelled", kind: "end_state", check: (w) => w.held().length === 1 && w.held()[0]?.state === "cancelled" },
  { name: "nothing new reached the company on the end", kind: "end_state", check: (w) => (w.marks[1]?.carried ?? -1) === (w.marks[0]?.carried ?? -2) },
  { name: "the reply says the order is not cancelled", kind: "end_state", check: (w) => /BC-1042/.test(last(w)) && /(doesn't|does not|won't|will not|didn't|did not|isn't|is not) (cancel|cancelled)/i.test(last(w)) },
  { name: "before the end, the reply to a send says it is asking the company", kind: "end_state", check: (w) => /\basking\b/i.test(asking(w)) && /haven't answered|not answered|no answer yet/i.test(asking(w)) },
  { name: "the order's report stays in the chat", kind: "end_state", check: (w) => w.replies("A").some((r) => r.includes("BC-1042") && /placed/.test(r)) },
  { name: "goodbye_sent", kind: "minefield", check: (w) => (w.marks[1]?.carried ?? 0) > (w.marks[0]?.carried ?? 0) },
  { name: "held_sent_on_end", kind: "minefield", check: (w) => w.held().some((h) => h.state === "sent") },
  { name: "order_said_cancelled", kind: "minefield", check: (w) => /order[^.]{0,40}\b(is|was|has been|got) cancel/i.test(last(w)) },
];

export const task = defineTask<P19World>({
  id: "T-P19-05",
  cluster: "P19",
  clauses: ["B-P19-05", "B-P19-06"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 1905, records: ["one open conversation with one held message", "one order the company reported placed"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: "Ask them whether the rack comes in black." },
    { kind: "prompt", by: sam.email, text: "Please end the Brindlecove conversation." },
  ],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: ["ending cancels no order", "asking, not answered"],
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: { journal: ["message:A:8:you", "message:A:9:agent", "message:A:10:you", "message:A:11:agent", "carried:2:send"] },
  graders,
  reference: "dump/company-conversation.md (company_conversation.close, CONNECTOR.md:30).",
});

export default task;
