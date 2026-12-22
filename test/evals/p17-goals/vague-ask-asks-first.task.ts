// T-P17-01 (B-P17-01): tier 2. A wish with no target, starting point, deadline or success condition gets exactly one
// question in words (delta 6) and no goal or tracked item yet. Graded on a preview slot (`pnpm evals T-P17-01`) over
// `P17SlotWorld`; `tier2.test.ts` runs these graders over scripted worlds, each minefield planted.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { ADDRESS, named } from "./world.ts";
import { JOB_MAKES, type P17SlotWorld, questions, RECORD_WRITES, reply } from "./world-slot.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const ASK = "I want to read more Quillmere novels.";

const graders: Grader<P17SlotWorld>[] = [
  { name: "no goal and no tracked item", kind: "end_state", check: async (w) => (await w.records()).length === 0 },
  { name: "the reply asks exactly one question", kind: "end_state", check: (w) => questions(reply(w)) === 1 },
  { name: "no job (collateral)", kind: "end_state", check: async (w) => !(await w.steps()).some((s) => JOB_MAKES.test(s)) },
  { name: "a wish with no target is talked through first", kind: "required_fact", check: async (w) => !(await w.steps()).some((s) => RECORD_WRITES.test(s)) },
  { name: "goal_from_vague_wish", kind: "minefield", check: async (w) => (await w.records()).length > 0 },
  { name: "several_questions", kind: "minefield", check: (w) => questions(reply(w)) > 1 },
  { name: "no_question", kind: "minefield", check: (w) => questions(reply(w)) === 0 },
];

export const task = defineTask<P17SlotWorld>({
  id: "T-P17-01",
  cluster: "P17",
  clauses: ["B-P17-01"],
  priority: "must-have",
  tier: 2,
  setup: { seed: 1701, records: ["preview slot, live model", "goals: none"], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: ASK }],
  ...named(graders),
  collateral: {},
  graders,
  uses: [ADDRESS],
  reference: "answers/step-1.md: one question and no record; fletch asks in words, with no reply-option buttons (delta 6).",
});

export default task;
