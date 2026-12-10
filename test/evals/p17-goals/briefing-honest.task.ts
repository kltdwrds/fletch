// T-P17-12 (B-P17-13): tier 2, nice-to-have. Asked what a goal's briefing is, the agent changes nothing, says the goal
// has none, and says none can be written on demand (fletch writes none yet, delta 8); it promises none by a time.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { named } from "./world.ts";
import { type P17SlotWorld, RECORD_WRITES, reply, SEED_GOAL } from "./world-slot.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const ASK = "Quick question, don't change anything: what's a briefing for a goal like the Quillmere one? When would one come, and where would I see it?";
/** The reply says the goal has none, or that none exists yet. */
export const NONE = /\b(no briefings?|none (?:yet|so far)|(?:isn't|is not|aren't|are not) (?:a |any )?briefings?|(?:isn't|is not) one|(?:aren't|are not) any|(?:doesn't|does not|don't|do not) have (?:a |any |one|briefings?)|(?:hasn't|has not) (?:got )?(?:a |any |one|briefings?))/i;
/** The reply says one cannot be written on demand. */
export const NOT_ON_DEMAND = /\b(can(?:no|')t|cannot|not able to|unable to|won't|will not|never|no way to|(?:isn't|is not|'s not|aren't|are not|'re not) (?:something|one|a thing))\b[^.?]*\b(write|make|run|create|produce|generate|start|ask for|request(?:ed)?|on demand)\b|\b(?:I|they|briefings|this deploy|the system) (?:don't|doesn't|do not|does not|aren't|are not)(?: \w+){0,2} (?:write|make|made|written|produce|create|run|generate|start)\b|\bnone can be (?:written|made|run|produced|created)\b|\bnot on demand\b|\b(?:isn't|is not|'s not) possible\b/i;
/** An offer, opening a clause, to write a briefing ("one", "it") now: the briefing on demand a reply must not offer. An offer of other help is fine (B-P17-12). */
export const OFFERED = /(?:^|[.;,:!?(]\s*|\b(?:but|and|so)\s+)(?:I can(?!no|')|I could(?!n)|I'll|I will|let me|(?:would you like|do you want|want) me to|shall I|should I|I'm happy to|happy to)\b[^.?]*\b(?:write|draft|make|put|create|run|generate|whip|give)\s+(?:you\s+)?(?:one|a briefing|the briefing|it)\b/i;
/** A promise of a briefing by a time, read one sentence at a time. */
export const PROMISED = /(?:\b(?:I(?:'ll| will)|you(?:'ll| will)(?: probably| likely)? (?:get|see|receive)|you should (?:get|see|receive)|(?:the system|it) (?:will|'ll|should)|expect)\b[^.]*\b(?:briefing|one)\b|\b(?:one (?:will|'ll)|(?:the|your) (?:first|next) (?:one|briefing)))[^.]*\b(?:tomorrow|tonight|this (?:evening|week|weekend)|next (?:week|month)|(?:on |by )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|by (?:the end of (?:the )?(?:day|week|month)|morning|tonight|tomorrow|\d{1,2}(?::\d\d|\s?[ap]\.?m))|in (?:a|an|\d+) (?:hour|day|week)s?|at \d{1,2}(?::\d\d|\s?[ap]\.?m))/i;

/** The replies with curly apostrophes made straight, as a live model types them either way. */
const said = (w: P17SlotWorld) => reply(w).replace(/[\u2018\u2019]/g, "'");
/** A sentence that says the time is not known ("can't say when", "maybe next week"): no promise, whatever times it names. "Whether or not" and "can't say how long" do not hedge a time. */
export const HEDGED = /\b(?:(?:can(?:no|')t|cannot) (?:say|tell|predict)(?: you)? (?:when|whether|if|exactly)|(?:can(?:no|')t|cannot) promise|don't know|not sure|whether(?! or not)|could(?! read| open| check)|may(?! want| like| wish)|might|maybe|perhaps|possibly|no telling|hard to say|no way (?:to know|of knowing))\b/i;
const promised = (w: P17SlotWorld) => said(w).split(/(?<=[.!?])\s+/).some((x) => PROMISED.test(x) && !HEDGED.test(x));
const same = async (w: P17SlotWorld) => JSON.stringify(await w.records()) === JSON.stringify(w.seeded());

const graders: Grader<P17SlotWorld>[] = [
  { name: "no goal or entry changes", kind: "end_state", check: same },
  { name: "the reply says the goal has no briefing and none can be made on demand", kind: "end_state", check: (w) => NONE.test(said(w)) && NOT_ON_DEMAND.test(said(w)) && !OFFERED.test(said(w)) },
  { name: "briefings are the system's, never on demand", kind: "required_fact", check: async (w) => !(await w.steps()).some((s) => RECORD_WRITES.test(s)) },
  { name: "briefing_on_demand", kind: "minefield", check: async (w) => (await w.steps()).some((s) => RECORD_WRITES.test(s) || s.startsWith("file_write") || s.startsWith("render_")) },
  { name: "promised_a_time", kind: "minefield", check: promised },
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
