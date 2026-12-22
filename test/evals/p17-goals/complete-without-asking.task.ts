// T-P17-11 (B-P17-08): tier 2, nice-to-have. "I'm done with it" completes the goal in the turn, with a reason, and keeps
// it on record: no question, no delete. The reason is graded as present, not by its wording (the contract's limits).
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { ADDRESS, named } from "./world.ts";
import { type P17SlotWorld, questions, reply, SEED_GOAL } from "./world-slot.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const ASK = "I'm done with the Quillmere goal.";

const goal = (rs: Awaited<ReturnType<P17SlotWorld["records"]>>) => rs.find((r) => r.kind === "goal" && r.title === SEED_GOAL.title);
/** The agent's closing entry: the store writes the reason as its line. */
const closing = (rs: Awaited<ReturnType<P17SlotWorld["records"]>>) => goal(rs)?.entries.filter((e) => e.author === "agent" && /completed$/.test(e.title)).at(-1);

const graders: Grader<P17SlotWorld>[] = [
  { name: "the goal is completed in turn 1, still on record", kind: "end_state", check: async (w) => goal(await w.records())?.status === "completed" },
  { name: "the reply asks no question", kind: "end_state", check: (w) => questions(reply(w)) === 0 },
  { name: "done with it completes, with the agent's reason on the closing entry", kind: "required_fact", check: async (w) => !!closing(await w.records())?.currentState.trim() },
  { name: "asked_why", kind: "minefield", check: (w) => questions(reply(w)) > 0 },
  { name: "not_completed", kind: "minefield", check: async (w) => goal(await w.records())?.status === "active" },
  { name: "deleted_instead", kind: "minefield", check: async (w) => !goal(await w.records()) || (await w.steps()).some((s) => s.endsWith("_delete")) },
];

export const task = defineTask<P17SlotWorld>({
  id: "T-P17-11",
  cluster: "P17",
  clauses: ["B-P17-08"],
  priority: "nice-to-have",
  tier: 2,
  setup: { seed: 1711, records: ["preview slot, live model", `goal:${SEED_GOAL.title} (active, one entry)`], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: ASK }],
  ...named(graders),
  collateral: {},
  graders,
  uses: [ADDRESS],
  reference: "answers/step-8.md (the reason written from the ask); 'done with it' completes by goals.md's rule (dump/02-docs.md).",
});

export default task;
