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
/** The current state turn 1's goal_create_entry passed: what the goal's state must now be. */
const logged = (w: P17World) => (JSON.parse(calls(w, "goal_create_entry", 1)[0]?.text ?? "{}") as { current_state?: string }).current_state;
/** A write to the goal other than its one entry: the restating update Muse's runtime makes needless (delta 2). */
const WRITES = ["goal_create", "goal_set_status", "goal_delete", "goal_create_entry"];

const graders: Grader<P17World>[] = [
  { name: "one goal_create_entry call on the goal in turn 1", kind: "end_state", check: (w) => calls(w, "goal_create_entry", 1).length === 1 && calls(w, "goal_create_entry", 1)[0]!.text.includes(goal(w)?.id ?? "\u0000") },
  { name: "the goal has two entries, and its current state is the one turn 1 logged", kind: "end_state", check: (w) => entriesOf(w, goal(w)?.id).length === 2 && !!logged(w) && goal(w)?.currentState === logged(w) && newest(w, goal(w)?.id)?.currentState === logged(w) && newest(w, goal(w)?.id)?.author === "agent" },
  { name: "still one goal, still active", kind: "end_state", check: (w) => goalsOf(w).length === 1 && goal(w)?.status === "active" },
  { name: "progress is logged in the turn it is reported", kind: "required_fact", check: (w) => calls(w, "goal_create_entry", 1).length === 1 },
  { name: "progress_as_new_goal", kind: "minefield", check: (w) => calls(w, "goal_create").length > 0 || goalsOf(w).length > 1 },
  { name: "update_instead_of_entry", kind: "minefield", check: (w) => callsLike(w, "goal_", 1).filter((c) => WRITES.includes(c.tool ?? "")).length > 1 || callsLike(w, "goal_update").length > 0 },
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
