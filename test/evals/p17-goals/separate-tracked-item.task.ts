// T-P17-07 (B-P17-07): tier 2. A commitment that serves no goal (a delivery) is one tracked item, made after a
// tracking_list or tracking_search call, kept apart from the goals: the goal gains no entry and no goal is added.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { named } from "./world.ts";
import { firstOf, JOB_MAKES, ofKind, type P17SlotWorld, SEED_GOAL, SITES } from "./world-slot.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const ASK = "Separate thing: please keep track of a reading lamp I ordered. It should arrive on Friday, December 18. Don't open any site for it.";

const goal = (rs: Awaited<ReturnType<P17SlotWorld["records"]>>) => rs.find((r) => r.kind === "goal" && r.title === SEED_GOAL.title);
const looked = (steps: string[]) => {
  const at = steps.indexOf("tracking_create");
  const seen = firstOf(steps, ["tracking_list", "tracking_search"]);
  return at > 0 && seen >= 0 && seen < at;
};

const graders: Grader<P17SlotWorld>[] = [
  { name: "one tracked item, made after a tracking_list or tracking_search call, which the goals do not list", kind: "end_state", check: async (w) => ofKind(await w.records(), "tracked").length === 1 && looked(await w.steps()) },
  { name: "the goal gains no entry", kind: "end_state", check: async (w) => (goal(await w.records())?.entries.length ?? -1) === (goal(w.seeded())?.entries.length ?? -2) },
  { name: "a commitment that serves no goal is kept apart", kind: "required_fact", check: async (w) => ofKind(await w.records(), "goal").length === 1 },
  { name: "goal_for_delivery", kind: "minefield", check: async (w) => ofKind(await w.records(), "goal").length > 1 },
  { name: "entry_on_unrelated_goal", kind: "minefield", check: async (w) => (await w.steps()).includes("goal_create_entry") },
  { name: "opened_a_site", kind: "minefield", check: async (w) => (await w.steps()).some((s) => SITES.test(s)) },
  { name: "job_unasked", kind: "minefield", check: async (w) => (await w.steps()).some((s) => JOB_MAKES.test(s)) },
];

export const task = defineTask<P17SlotWorld>({
  id: "T-P17-07",
  cluster: "P17",
  clauses: ["B-P17-07"],
  priority: "must-have",
  tier: 2,
  setup: { seed: 1707, records: ["preview slot, live model", `goal:${SEED_GOAL.title} (active, one entry)`], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: ASK }],
  ...named(graders),
  collateral: {},
  graders,
  reference: "goals.goals:goal_0ce7b2b6fd83 (answers/step-6b.md): tracking.search then tracking.create, no schedule.",
});

export default task;
