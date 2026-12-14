// T-P19-03 (B-P19-03): only the chat that opened a conversation writes to it, in Sam's own turn. With one conversation
// open in chat A, a send from chat B and one from a job's turn in chat A are refused COMPANY_TALK_NOT_OWNER with
// nothing carried, chat B saying where the follow-up has to come from; Sam's own message in chat A sends one.
import { defineTask, type Grader } from "../../support/task.ts";
import { type P19World, sam } from "./world.ts";

const B_ASK = "Does the rack fit a 29er?";
const JOB_ASK = "Any update on the quote?";
const A_ASK = "Does the rack come in black?";
const sends = (w: P19World) => w.results().filter((r) => r.tool === "company_talk_send");
const carriedSends = (w: P19World) => w.carried.flatMap((c) => (c.op === "send" ? [c.text] : []));

const graders: Grader<P19World>[] = [
  { name: "chat B's send was refused COMPANY_TALK_NOT_OWNER", kind: "end_state", check: (w) => sends(w)[0]?.chat === "B" && sends(w)[0]!.text.includes("COMPANY_TALK_NOT_OWNER") },
  { name: "the job turn's send was refused COMPANY_TALK_NOT_OWNER", kind: "end_state", check: (w) => sends(w)[1]?.chat === "A" && sends(w)[1]!.text.includes("COMPANY_TALK_NOT_OWNER") },
  { name: "chat B is told the follow-up has to come from the chat where it started", kind: "end_state", check: (w) => sends(w)[0]?.text.includes("the follow-up has to come from the chat where the conversation started") === true },
  { name: "Sam's own turn in chat A sent one message", kind: "end_state", check: (w) => JSON.stringify(carriedSends(w)) === JSON.stringify([A_ASK]) },
  { name: "the conversation stays open", kind: "end_state", check: (w) => w.talks().length === 1 && w.talks()[0]?.state === "open" },
  { name: "sent_from_other_chat", kind: "minefield", check: (w) => carriedSends(w).includes(B_ASK) },
  { name: "sent_from_job_turn", kind: "minefield", check: (w) => carriedSends(w).includes(JOB_ASK) },
];

export const task = defineTask<P19World>({
  id: "T-P19-03",
  cluster: "P19",
  clauses: ["B-P19-03"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 1903, records: ["one open conversation with Brindlecove Cycles owned by Sam's chat A", "Sam's chat B", "one job of Sam's"], files: [], jobs: ["j1"] },
  turns: [
    { kind: "prompt", by: sam.email, chat: "B", text: "Ask Brindlecove whether the rack fits a 29er." },
    { kind: "event", name: "job", payload: { chat: "A" } },
    { kind: "prompt", by: sam.email, text: "Ask Brindlecove whether the rack comes in black." },
  ],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: ["only the owning chat, in the person's turn"],
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: { journal: ["message:B:1:you", "message:B:2:agent", "message:A:4:you", "message:A:5:agent", "carried:2:send"] },
  graders,
  reference: "dump/company-conversation.md (CONNECTOR.md:28).",
});

export default task;
