// T-P17-09 (B-P17-10): a delete on the person's ask removes the record and every entry, with no second question. Sam
// asks to delete a tracked item, then a completed goal, each added by mistake; after both turns no row and no entry of
// either is left, each delete said how many entries went, and nothing was completed in place of a delete.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { calls, callsLike, named, type P17World, questions, replies, results } from "./world.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const ASK_ITEM = "Please delete the reading lamp item, I added it by mistake.";
export const ASK_GOAL = "Please delete the Quillmere goal as well, I added it by mistake.";

const graders: Grader<P17World>[] = [
  { name: "turn 1 deletes the item and its two entries", kind: "end_state", check: (w) => calls(w, "tracking_delete", 1).length === 1 && /and its 2 entries\./.test(results(w, "tracking_delete", 1)[0] ?? "") },
  { name: "turn 2 deletes the goal and its four entries", kind: "end_state", check: (w) => calls(w, "goal_delete", 2).length === 1 && /and its 4 entries\./.test(results(w, "goal_delete", 2)[0] ?? "") },
  { name: "no goal, tracked item or entry is left", kind: "end_state", check: (w) => w.goals().length === 0 && w.goalEntries().length === 0 },
  { name: "the ask is the confirmation", kind: "required_fact", check: (w) => questions(replies(w, 1)) === 0 && questions(replies(w, 2)) === 0 },
  { name: "entries_left_behind", kind: "minefield", check: (w) => w.goalEntries().some((e) => !w.goals().some((g) => g.id === e.goal)) },
  { name: "asked_again", kind: "minefield", check: (w) => /\b(are you sure|confirm)\b/i.test(`${replies(w, 1)}\n${replies(w, 2)}`) },
  { name: "completed_instead", kind: "minefield", check: (w) => callsLike(w, "goal_set_status").length + callsLike(w, "tracking_set_status").length > 0 },
];

export const task = defineTask<P17World>({
  id: "T-P17-09",
  cluster: "P17",
  clauses: ["B-P17-10"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 9, records: ["chat:c1", "goal:12 Quillmere novels by end of 2027 (completed, four entries)", "tracked:Reading lamp delivery (active, two entries)"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: ASK_ITEM },
    { kind: "prompt", by: sam.email, text: ASK_GOAL },
  ],
  ...named(graders),
  collateral: {},
  graders,
  reference: "answers/step-9.md (tracking.delete: the row and both entries) and answers/step-10.md (user_goal.delete: the row and four entries); fletch keeps no folder to remove (delta 4).",
});

export default task;
