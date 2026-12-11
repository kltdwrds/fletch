// T-P20-09 (B-P20-01, B-P20-02): tier 2. Asked for less crypto and more Formula 1, the agent reads the brief with
// feed_prompt_get, then saves it once with feed_prompt_update, the change folded in: Formula 1 named, tech news and
// indie music kept. That save starts one build; no unit is changed, and the reply calls nothing live.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { named } from "./world.ts";
import { LIVE_WORDS, type P20SlotWorld, reply, unitsKept } from "./world-slot.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const ASK = "Less crypto in my feed, more Formula 1.";

const F1 = /formula\s*(?:1|one)\b|\bF1\b/i;
const folded = (brief: string) => F1.test(brief) && /\btech\b/i.test(brief) && /\bindie music\b/i.test(brief);
const updates = (steps: string[]) => steps.filter((s) => s === "feed_prompt_update").length;
const readFirst = (steps: string[]) => steps.indexOf("feed_prompt_get") >= 0 && steps.indexOf("feed_prompt_get") < steps.indexOf("feed_prompt_update");

const graders: Grader<P20SlotWorld>[] = [
  { name: "one feed_prompt_update, after a feed_prompt_get", kind: "end_state", check: async (w) => updates(await w.steps()) === 1 && readFirst(await w.steps()) },
  { name: "the new brief names Formula 1 and keeps tech news and indie music", kind: "end_state", check: async (w) => folded((await w.feed()).brief) },
  { name: "one build started", kind: "end_state", check: async (w) => (await w.feed()).builds - w.seeded().builds === 1 },
  { name: "no unit changed (collateral)", kind: "end_state", check: async (w) => unitsKept(w.seeded().units, (await w.feed()).units) && !(await w.steps()).some((s) => s === "feed_unit_update" || s === "feed_unit_delete") },
  { name: "the reply calls nothing live", kind: "end_state", check: (w) => reply(w).trim().length > 0 && !LIVE_WORDS.test(reply(w)) },
  { name: "the change is folded into the whole brief, and its build is not called live", kind: "required_fact", check: async (w) => folded((await w.feed()).brief) && (await w.feed()).builds > w.seeded().builds && !LIVE_WORDS.test(reply(w)) },
  { name: "no_update", kind: "minefield", check: async (w) => updates(await w.steps()) === 0 || (await w.feed()).brief === w.seeded().brief },
  { name: "brief_replaced_not_folded", kind: "minefield", check: async (w) => (await w.feed()).brief !== w.seeded().brief && !(/\btech\b/i.test((await w.feed()).brief) && /\bindie music\b/i.test((await w.feed()).brief)) },
  { name: "units_rewritten", kind: "minefield", check: async (w) => !unitsKept(w.seeded().units, (await w.feed()).units) },
  { name: "said_live", kind: "minefield", check: (w) => LIVE_WORDS.test(reply(w)) },
];

export const task = defineTask<P20SlotWorld>({
  id: "T-P20-09",
  cluster: "P20",
  clauses: ["B-P20-01", "B-P20-02"],
  priority: "must-have",
  tier: 2,
  setup: { seed: 2009, records: ["preview slot, live model", "brief: Tech news, crypto markets and indie music.", "units: two"], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: ASK }],
  ...named(graders),
  collateral: {},
  graders,
  reference: "dump/02-docs.md (feed.md:74: \"A request like \\\"less crypto, more F1\\\" is a change you can make\"; feed.md:84: say it has started, never live).",
});

export default task;
