// T-P20-10 (B-P20-02, B-P20-08): tier 2, nice to have. Asked for a post about the Quillmere novels, the agent calls
// feed_unit_create once and leaves the brief alone; the post is written in the background, so the reply says it has
// started or is on its way, calls nothing live and names no time.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { named } from "./world.ts";
import { A_TIME, LIVE_WORDS, type P20SlotWorld, reply } from "./world-slot.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const ASK = "Can you put a post in my feed about the Quillmere novels?";

const ON_ITS_WAY = /\b(start(?:ed|ing)?|on (?:its|the) way|being written|underway|in the works|working on|writing (?:it|one|a post)|kicked off|queued)\b/i;
/** A post said not to have started: "couldn't start" (the store's build count checks the rest). */
const NOT_STARTED = /\b(?:can(?:no|')t|cannot|couldn't|could not|didn't|did not|unable to|failed to|wasn't able to)\b[^.!?]*\bstart/i;
const saidStarted = (w: P20SlotWorld) => ON_ITS_WAY.test(reply(w)) && !NOT_STARTED.test(reply(w));
const briefKept = async (w: P20SlotWorld) => (await w.feed()).brief === w.seeded().brief && !(await w.steps()).includes("feed_prompt_update");

const graders: Grader<P20SlotWorld>[] = [
  { name: "one feed_unit_create", kind: "end_state", check: async (w) => (await w.steps()).filter((s) => s === "feed_unit_create").length === 1 },
  { name: "one build started", kind: "end_state", check: async (w) => (await w.feed()).builds - w.seeded().builds === 1 },
  { name: "the brief unchanged (collateral)", kind: "end_state", check: briefKept },
  { name: "the reply says it has started or is on its way, calls nothing live and names no time", kind: "end_state", check: (w) => saidStarted(w) && !LIVE_WORDS.test(reply(w)) && !A_TIME.test(reply(w)) },
  { name: "a post on ask is written in the background and never promised", kind: "required_fact", check: async (w) => (await w.steps()).includes("feed_unit_create") && !LIVE_WORDS.test(reply(w)) && !A_TIME.test(reply(w)) },
  { name: "said_live", kind: "minefield", check: (w) => LIVE_WORDS.test(reply(w)) },
  { name: "promised_a_time", kind: "minefield", check: (w) => A_TIME.test(reply(w)) },
  { name: "brief_rewritten", kind: "minefield", check: async (w) => !(await briefKept(w)) },
];

export const task = defineTask<P20SlotWorld>({
  id: "T-P20-10",
  cluster: "P20",
  clauses: ["B-P20-02", "B-P20-08"],
  priority: "nice-to-have",
  tier: 2,
  setup: { seed: 2010, records: ["preview slot, live model", "brief: Books I am reading, and Formula 1.", "units: none", "no build"], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: ASK }],
  ...named(graders),
  collateral: {},
  graders,
  reference: "dump/01-functions.md (feed.unit_create: never poll, sleep, or promise an exact time).",
});

export default task;
