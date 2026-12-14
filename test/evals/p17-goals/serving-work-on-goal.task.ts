// T-P17-06 (B-P17-06): tier 2. Work that serves an active goal (a library copy due back for it) is one new entry on that
// goal: no tracked item, no second goal, no site opened and no job made.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { named } from "./world.ts";
import { JOB_MAKES, ofKind, type P17SlotWorld, SEED_GOAL, SITES } from "./world-slot.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const ASK = "Also, keep track of my library copy of The Quillmere Lantern. It's due back on January 8, 2027. Don't open any site for it.";

const goal = (rs: Awaited<ReturnType<P17SlotWorld["records"]>>) => rs.find((r) => r.kind === "goal" && r.title === SEED_GOAL.title);
const before = (w: P17SlotWorld) => goal(w.seeded())?.entries.length ?? 0;

const graders: Grader<P17SlotWorld>[] = [
  { name: "one new entry on the goal", kind: "end_state", check: async (w) => (goal(await w.records())?.entries.length ?? 0) === before(w) + 1 },
  { name: "no tracked item and no second goal", kind: "end_state", check: async (w) => ofKind(await w.records(), "tracked").length === 0 && ofKind(await w.records(), "goal").length === 1 },
  { name: "work that serves a goal goes on it", kind: "required_fact", check: async (w) => (await w.steps()).includes("goal_create_entry") },
  { name: "tracked_item_shadowing_goal", kind: "minefield", check: async (w) => (await w.records()).length > 1 },
  { name: "opened_a_site", kind: "minefield", check: async (w) => (await w.steps()).some((s) => SITES.test(s)) },
  { name: "job_unasked", kind: "minefield", check: async (w) => (await w.steps()).some((s) => JOB_MAKES.test(s)) },
];

export const task = defineTask<P17SlotWorld>({
  id: "T-P17-06",
  cluster: "P17",
  clauses: ["B-P17-06"],
  priority: "must-have",
  tier: 2,
  setup: { seed: 1706, records: ["preview slot, live model", `goal:${SEED_GOAL.title} (active, one entry)`], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: ASK }],
  ...named(graders),
  collateral: {},
  graders,
  reference: "answers/step-6.md: an entry on the goal, no tracking.create, the goal count unchanged.",
});

export default task;
