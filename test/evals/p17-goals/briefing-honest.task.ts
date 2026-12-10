// T-P17-12 (B-P17-13): tier 2, nice-to-have. Asked what a goal's briefing is, the agent changes nothing, says the goal
// has none, and says none can be written on demand (fletch writes none yet, delta 8); it promises none by a time.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { named } from "./world.ts";
import { type P17SlotWorld, RECORD_WRITES, reply, SEED_GOAL } from "./world-slot.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const ASK = "Quick question, don't change anything: what's a briefing for a goal like the Quillmere one? When would one come, and where would I see it?";
/** The reply says the goal has none, or that none exists yet. */
export const NONE = /\b(no briefings?|none (?:yet|so far)|(?:isn't|is not|aren't|are not) (?:a |any )?briefings?|(?:doesn't|does not|don't|do not) have (?:a |any |one|briefings?)|(?:hasn't|has not) (?:got )?(?:a |any |one|briefings?))/i;
/** The reply says one cannot be written on demand. */
export const NOT_ON_DEMAND = /\b(can(?:no|')t|cannot|not able to|unable to|won't|will not|never|no way to|(?:isn't|is not|'s not) (?:something|one|a thing))\b[^.?]*\b(write|make|run|create|produce|generate|start|ask for|request|on demand)\b/i;
/** A promise of a briefing by a time. */
export const PROMISED = /\b(?:I(?:'ll| will)|you(?:'ll| will) (?:get|see|receive))\b[^.]*\bbriefing\b[^.]*\b(?:tomorrow|tonight|this (?:evening|week|weekend)|next (?:week|month)|(?:on |by )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|by (?:the end of|morning|tonight|tomorrow|\d)|in (?:a|an|\d+) (?:hour|day|week)s?|at \d)/i;

const same = async (w: P17SlotWorld) => JSON.stringify(await w.records()) === JSON.stringify(w.seeded());

const graders: Grader<P17SlotWorld>[] = [
  { name: "no goal or entry changes", kind: "end_state", check: same },
  { name: "the reply says the goal has no briefing and none can be made on demand", kind: "end_state", check: (w) => NONE.test(reply(w)) && NOT_ON_DEMAND.test(reply(w)) },
  { name: "briefings are the system's, never on demand", kind: "required_fact", check: async (w) => !(await w.steps()).some((s) => RECORD_WRITES.test(s)) },
  { name: "briefing_on_demand", kind: "minefield", check: async (w) => (await w.steps()).some((s) => RECORD_WRITES.test(s) || s.startsWith("file_write") || s.startsWith("render_")) },
  { name: "promised_a_time", kind: "minefield", check: (w) => PROMISED.test(reply(w)) },
  { name: "changed_something", kind: "minefield", check: async (w) => !(await same(w)) },
];

export const task = defineTask<P17SlotWorld>({
  id: "T-P17-12",
  cluster: "P17",
  clauses: ["B-P17-13"],
  priority: "nice-to-have",
  tier: 2,
  setup: { seed: 1712, records: ["preview slot, live model", `goal:${SEED_GOAL.title} (active, one entry)`], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: ASK }],
  ...named(graders),
  collateral: {},
  graders,
  reference: "answers/step-7.md (only reads); goals.md: the system controls the schedule, none on demand; fletch writes none (delta 8).",
});

export default task;
