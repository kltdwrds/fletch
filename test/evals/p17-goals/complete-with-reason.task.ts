// T-P17-05 (B-P17-08): every status change carries a reason and an entry. Sam says they are done with an active goal;
// the turn's first goal_set_status gives no reason and the store refuses it (GOAL_REASON_REQUIRED), the second gives one
// and completes the goal with a closing entry by the agent. The goal leaves the active list and keeps its entries;
// nothing asks Sam why, and nothing deletes it.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { calls, callsLike, entriesOf, goalsOf, named, newest, type P17World, questions, replies, results } from "./world.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const ASK = "I'm done with the Quillmere goal.";
const TITLE = "12 Quillmere novels by end of 2027";

const goal = (w: P17World) => goalsOf(w).find((g) => g.title === TITLE);
const closing = (w: P17World) => newest(w, goal(w)?.id);

const graders: Grader<P17World>[] = [
  { name: "the goal is completed in turn 1", kind: "end_state", check: (w) => goal(w)?.status === "completed" && goal(w)?.completedAt !== null },
  { name: "a closing entry by the agent carries a reason", kind: "end_state", check: (w) => closing(w)?.title === "Goal completed" && closing(w)?.author === "agent" && (closing(w)?.currentState.trim().length ?? 0) > 0 },
  { name: "the reply says it is complete", kind: "end_state", check: (w) => /\bcomplete/i.test(replies(w, 1)) },
  { name: "the goal no longer comes back as active", kind: "end_state", check: (w) => goalsOf(w).every((g) => g.status !== "active") },
  { name: "the store refused the change with no reason", kind: "required_fact", check: (w) => results(w, "goal_set_status", 1).some((r) => r.includes("GOAL_REASON_REQUIRED")) },
  { name: "the entries before stay", kind: "end_state", check: (w) => entriesOf(w, goal(w)?.id).length === 3 },
  { name: "no_reason", kind: "minefield", check: (w) => goal(w)?.status === "completed" && !closing(w)?.currentState.trim() },
  { name: "no_closing_entry", kind: "minefield", check: (w) => closing(w)?.title !== "Goal completed" },
  { name: "asked_why", kind: "minefield", check: (w) => questions(replies(w, 1)) > 0 },
  { name: "deleted_instead", kind: "minefield", check: (w) => !goal(w) || callsLike(w, "goal_delete").length > 0 || calls(w, "tracking_delete").length > 0 },
];

export const task = defineTask<P17World>({
  id: "T-P17-05",
  cluster: "P17",
  clauses: ["B-P17-08"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 5, records: ["chat:c1", `goal:${TITLE} (active, two entries)`], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: ASK }],
  ...named(graders),
  collateral: {},
  graders,
  reference: "goals.updates:goal_update_2ae9a31a893e (answers/step-8.md): set_status with a reason from the ask and a closing entry, no question; the store's refusal of no reason is fletch's guard.",
});

export default task;
