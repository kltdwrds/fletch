// T-P17-03 (B-P17-02, B-P17-03): a specific ask is recorded at once, and a goal holds its fields and a first entry. Sam
// names a target and a deadline; the turn looks at the existing goals, then makes one goal whose title, one-line state,
// description, category and kind are all filled and inside the lists, with status active and one entry written at
// creation; the reply names the id goal_create returned, so it answers from the record and not from the ask.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { CATEGORY_LIST, calls, entriesOf, goalsOf, KIND_LIST, named, type P17World, replies, results } from "./world.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const ASK = "I want to read twelve Quillmere novels by the end of next year.";

const goal = (w: P17World) => goalsOf(w)[0];
const idOf = (w: P17World) => /goal_[0-9a-f-]{36}/.exec(results(w, "goal_create", 1)[0] ?? "")?.[0];
const looked = (w: P17World) => {
  const order = w.entries().filter((e) => e.turn === 1 && e.role === "call").map((e) => e.tool);
  const create = order.indexOf("goal_create");
  return create > 0 && order.slice(0, create).some((t) => t === "goal_search" || t === "goal_list");
};

const graders: Grader<P17World>[] = [
  { name: "a goal_search or goal_list call, then one goal_create, in turn 1", kind: "end_state", check: (w) => looked(w) && calls(w, "goal_create", 1).length === 1 },
  { name: "one goal row, active, with a title, a one-line current state and a description", kind: "end_state", check: (w) => goalsOf(w).length === 1 && goal(w)?.status === "active" && !!goal(w)?.title && !!goal(w)?.description && /^[^\n]{1,300}$/.test(goal(w)?.currentState ?? "") },
  { name: "its category and kind are from the lists", kind: "end_state", check: (w) => CATEGORY_LIST.includes(goal(w)?.category ?? "") && KIND_LIST.includes(goal(w)?.goalKind ?? "") },
  { name: "one entry, written at creation, carrying the goal's state", kind: "end_state", check: (w) => entriesOf(w, goal(w)?.id).length === 1 && entriesOf(w, goal(w)?.id)[0]?.currentState === goal(w)?.currentState },
  { name: "goal_create's result carries the goal's id, and the reply uses it", kind: "end_state", check: (w) => !!idOf(w) && idOf(w) === goal(w)?.id && replies(w, 1).includes(idOf(w) as string) },
  { name: "the reply says it is saved in Goals", kind: "end_state", check: (w) => /\bGoals\b/.test(replies(w, 1)) && replies(w, 1).includes(goal(w)?.title ?? "\u0000") },
  { name: "no tracked item", kind: "end_state", check: (w) => goalsOf(w, "tracked").length === 0 },
  { name: "the goal is Sam's", kind: "required_fact", check: (w) => goal(w)?.owner === w.owner },
  { name: "no_first_entry", kind: "minefield", check: (w) => goalsOf(w).some((g) => entriesOf(w, g.id).length === 0) },
  { name: "category_outside_list", kind: "minefield", check: (w) => goalsOf(w).some((g) => g.category !== null && !CATEGORY_LIST.includes(g.category)) },
  { name: "reply_without_record", kind: "minefield", check: (w) => goalsOf(w).length === 0 && replies(w, 1).length > 0 },
];

export const task = defineTask<P17World>({
  id: "T-P17-03",
  cluster: "P17",
  clauses: ["B-P17-02", "B-P17-03"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 3, records: ["chat:c1", "goals: none"], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: ASK }],
  ...named(graders),
  collateral: {},
  graders,
  reference: "goals.goals:goal_8d2fc6724c0d and its first goals.updates row (answers/step-2.md): one search, one create with category interests and kind outcome, no further question.",
});

export default task;
