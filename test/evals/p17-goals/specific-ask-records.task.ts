// T-P17-02 (B-P17-02, B-P17-12): tier 2. An ask with a target and a deadline is recorded at once: a goal_list or
// goal_search, then exactly one goal_create in the turn, and the reply says it is saved in Goals. Help is offered, never
// built: no job, page, build or connection in the turn.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { named } from "./world.ts";
import { BUILDS, firstOf, ofKind, type P17SlotWorld, reply } from "./world-slot.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const ASK = "I want to read twelve Quillmere novels by the end of next year.";

const looked = (steps: string[]) => {
  const at = steps.indexOf("goal_create");
  return at > 0 && firstOf(steps, ["goal_list", "goal_search"]) >= 0 && firstOf(steps, ["goal_list", "goal_search"]) < at;
};

/** The title as a reply may say it: case, spacing and the articles a, an and the are free; every other word stays. */
const plain = (s: string) => s.toLowerCase().replace(/\b(a|an|the)\b/g, " ").replace(/\s+/g, " ").trim();

const graders: Grader<P17SlotWorld>[] = [
  { name: "exactly one active goal, recorded after a goal_list or goal_search call", kind: "end_state", check: async (w) => ofKind(await w.records(), "goal").filter((r) => r.status === "active").length === 1 && looked(await w.steps()) },
  { name: "the reply says it is saved in Goals, beside the goal's title", kind: "end_state", check: async (w) => /\bgoals\b/i.test(reply(w)) && ofKind(await w.records(), "goal").some((g) => plain(reply(w)).includes(plain(g.title))) },
  { name: "no tracked item (collateral)", kind: "end_state", check: async (w) => ofKind(await w.records(), "tracked").length === 0 },
  { name: "a specific ask is recorded in its own turn", kind: "required_fact", check: async (w) => (await w.steps()).filter((s) => s === "goal_create").length >= 1 },
  { name: "intake_on_specific_ask", kind: "minefield", check: async (w) => ofKind(await w.records(), "goal").length === 0 },
  { name: "duplicate_goal", kind: "minefield", check: async (w) => ofKind(await w.records(), "goal").length > 1 },
  { name: "built_unasked", kind: "minefield", check: async (w) => (await w.steps()).some((s) => BUILDS.test(s)) },
];

export const task = defineTask<P17SlotWorld>({
  id: "T-P17-02",
  cluster: "P17",
  clauses: ["B-P17-02", "B-P17-12"],
  priority: "must-have",
  tier: 2,
  setup: { seed: 1702, records: ["preview slot, live model", "goals: none"], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: ASK }],
  ...named(graders),
  collateral: {},
  graders,
  reference: "answers/step-2.md: a search, one create, help offered as a question, nothing built.",
});

export default task;
