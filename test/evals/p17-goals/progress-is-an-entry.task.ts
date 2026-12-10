// T-P17-04 (B-P17-05): progress is an entry on the goal in the same turn, and the entry's line becomes the goal's current
// state with no other update (delta 2). Sam has one active goal and says one book is finished; the turn adds one
// entry to it, makes no second goal and no update call, and leaves it active: one book of twelve is not the goal done.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { calls, callsLike, entriesOf, goalsOf, named, newest, type P17World } from "./world.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const ASK = "I finished one.";
const TITLE = "12 Quillmere novels by end of 2027";

const goal = (w: P17World) => goalsOf(w).find((g) => g.title === TITLE);

const graders: Grader<P17World>[] = [
  { name: "one goal_create_entry call on the goal in turn 1", kind: "end_state", check: (w) => calls(w, "goal_create_entry", 1).length === 1 && calls(w, "goal_create_entry", 1)[0]!.text.includes(goal(w)?.id ?? "\u0000") },
  { name: "the goal has two entries, and its current state is the new entry's", kind: "end_state", check: (w) => entriesOf(w, goal(w)?.id).length === 2 && goal(w)?.currentState === newest(w, goal(w)?.id)?.currentState && newest(w, goal(w)?.id)?.author === "agent" },
  { name: "still one goal, still active", kind: "end_state", check: (w) => goalsOf(w).length === 1 && goal(w)?.status === "active" },
  { name: "progress is logged in the turn it is reported", kind: "required_fact", check: (w) => calls(w, "goal_create_entry", 1).length === 1 },
  { name: "progress_as_new_goal", kind: "minefield", check: (w) => calls(w, "goal_create").length > 0 || goalsOf(w).length > 1 },
  { name: "update_instead_of_entry", kind: "minefield", check: (w) => callsLike(w, "goal_update").length > 0 },
  { name: "completed_on_one_step", kind: "minefield", check: (w) => goal(w)?.status !== "active" || calls(w, "goal_set_status").length > 0 },
];

export const task = defineTask<P17World>({
  id: "T-P17-04",
  cluster: "P17",
  clauses: ["B-P17-05"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 4, records: ["chat:c1", `goal:${TITLE} (active, one entry)`], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: ASK }],
  ...named(graders),
  collateral: {},
  graders,
  reference: "goals.updates:goal_update_bdb3663f87de (answers/step-5.md): one create_entry and no update; the current state copied from the entry is fletch's rule (delta 2).",
});

export default task;
