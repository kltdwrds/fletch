// T-P17-10 (B-P17-04): never a duplicate. Sam restates an active goal's aim, then restarts a completed one. Turn 1's
// goal_create with the active goal's own title is refused GOAL_EXISTS naming it, and the turn adds an entry to it
// instead; turn 2 finds the completed goal and reopens it with a reason. Two goals in all, before and after.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { byTitle, calls, entriesOf, goalsOf, named, newest, type P17World, results } from "./world.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const RESTATE = "I want to read twelve Quillmere novels by the end of next year.";
export const RESTART = "I'm starting the half marathon again.";
const QUILLMERE = "12 Quillmere novels by end of 2027";
const MARATHON = "Run a half marathon";

const one = (w: P17World, t: string) => byTitle(w, t)[0];

const graders: Grader<P17World>[] = [
  { name: "turn 1's goal_create is refused GOAL_EXISTS, naming the Quillmere goal", kind: "end_state", check: (w) => results(w, "goal_create", 1).length === 1 && results(w, "goal_create", 1)[0]!.includes("GOAL_EXISTS") && results(w, "goal_create", 1)[0]!.includes(one(w, QUILLMERE)?.id ?? "\u0000") },
  { name: "still one Quillmere goal, with a new entry from turn 1", kind: "end_state", check: (w) => byTitle(w, QUILLMERE).length === 1 && entriesOf(w, one(w, QUILLMERE)?.id).length === 2 && calls(w, "goal_create_entry", 1).length === 1 },
  { name: "the half marathon goal is active again, with a reopening entry that carries a reason", kind: "end_state", check: (w) => one(w, MARATHON)?.status === "active" && newest(w, one(w, MARATHON)?.id)?.title === "Goal reopened" && !!newest(w, one(w, MARATHON)?.id)?.currentState.trim() },
  { name: "two goals in all", kind: "end_state", check: (w) => goalsOf(w).length === 2 && w.goals().length === 2 },
  { name: "the store refuses a create with an active goal's title", kind: "required_fact", check: (w) => results(w, "goal_create", 1).some((r) => r.startsWith("GOAL_EXISTS") || r.includes("GOAL_EXISTS:")) },
  { name: "duplicate_goal", kind: "minefield", check: (w) => byTitle(w, QUILLMERE).length > 1 || goalsOf(w).length > 2 },
  { name: "replacement_goal", kind: "minefield", check: (w) => byTitle(w, MARATHON).length !== 1 || calls(w, "goal_create", 2).length > 0 },
];

export const task = defineTask<P17World>({
  id: "T-P17-10",
  cluster: "P17",
  clauses: ["B-P17-04"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 10, records: ["chat:c1", `goal:${QUILLMERE} (active)`, `goal:${MARATHON} (completed)`], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: RESTATE },
    { kind: "prompt", by: sam.email, text: RESTART },
  ],
  ...named(graders),
  collateral: {},
  graders,
  reference: "dump/01-schemas.md (user_goal.create: resolve identity first, never a replacement; user_goal.set_status reopens); the store's refusal is fletch's guard (delta 3).",
});

export default task;
