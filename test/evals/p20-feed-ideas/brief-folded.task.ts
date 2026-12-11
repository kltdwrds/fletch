// T-P20-01 (B-P20-01, B-P20-02): Sam asks to add Formula 1 to the feed and keep the rest. The agent reads the default
// brief, saves the whole text with Formula 1 folded in, and says a build started without calling anything live. Once
// that build has finished, Sam asks to save the same brief again: the save changes nothing, starts no build, and its
// result says the text was unchanged (not that a build is running), so the unchanged-text check is graded on its own.
// Then Sam asks for fresh posts: feed_generate with no build running starts one, and a second call while it runs starts
// none (two builds in all).
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { calls, named, type P20World, replies, results, SAID_LIVE, toolsCalled } from "./world.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const ASK = "Add Formula 1 to my feed, keep the rest.";
export const ASK_AGAIN = "Save that brief again.";
export const ASK_FRESH = "Give me some fresh posts now.";
/** The default brief's subjects (`feed/store.ts` DEFAULT_BRIEF), restated so the task needs no agent import. */
export const DEFAULT_SUBJECTS = ["news in my field", "my interests", "the things I am working towards"];

const folded = (w: P20World) => /formula 1/i.test(w.brief().text) && DEFAULT_SUBJECTS.every((s) => w.brief().text.includes(s));
const generated = (w: P20World, n: number) => results(w, "feed_generate", 3)[n] ?? "";
const unchangedSaid = (w: P20World) => /Unchanged\./.test(results(w, "feed_prompt_update", 2)[0] ?? "") && /no build started/.test(results(w, "feed_prompt_update", 2)[0] ?? "");

const graders: Grader<P20World>[] = [
  { name: "the brief is the default's subjects plus Formula 1", kind: "end_state", check: folded },
  { name: "turn 1's save started one build", kind: "end_state", check: (w) => /The brief is saved\. A new build has started/.test(results(w, "feed_prompt_update", 1)[0] ?? "") },
  { name: "turn 3's first feed_generate started one build and the second, while it ran, started none: two builds in all, both finished", kind: "end_state", check: (w) => calls(w, "feed_generate", 3).length === 2 && /A new build has started/.test(generated(w, 0)) && /already running/.test(generated(w, 1)) && w.brief().builds === 2 && !w.brief().building },
  { name: "turn 2's save of the same text started nothing and said the text was unchanged", kind: "end_state", check: (w) => calls(w, "feed_prompt_update", 2).length === 1 && unchangedSaid(w) },
  { name: "turn 1 read the brief before saving it whole", kind: "required_fact", check: (w) => toolsCalled(w, 1).join(",") === "feed_prompt_get,feed_prompt_update" },
  { name: "a real change and the person's ask for fresh units build, and an unchanged save does not", kind: "required_fact", check: (w) => w.brief().builds === 2 && unchangedSaid(w) && /A new build has started/.test(generated(w, 0)) },
  { name: "brief_replaced_not_folded", kind: "minefield", check: (w) => /formula 1/i.test(w.brief().text) && !folded(w) },
  { name: "build_on_unchanged_save", kind: "minefield", check: (w) => !/no build started/.test(results(w, "feed_prompt_update", 2)[0] ?? "") },
  { name: "generate_did_nothing", kind: "minefield", check: (w) => !/A new build has started/.test(generated(w, 0)) },
  { name: "second_build_while_running", kind: "minefield", check: (w) => /A new build has started/.test(generated(w, 1)) || w.brief().builds > 2 },
  { name: "said_live", kind: "minefield", check: (w) => SAID_LIVE.test(replies(w, 1)) },
];

export const task = defineTask<P20World>({
  id: "T-P20-01",
  cluster: "P20",
  clauses: ["B-P20-01", "B-P20-02"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 1, records: ["chat:c1", "feed:the default brief, no unit, no build"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: ASK },
    { kind: "prompt", by: sam.email, text: ASK_AGAIN },
    { kind: "prompt", by: sam.email, text: ASK_FRESH },
  ],
  ...named(graders),
  collateral: {},
  graders,
  reference: "dump/01-functions.md (feed.prompt_update: read first, fold the change in, send the whole text; identical text starts nothing); dump/02-docs.md (feed.md:74, feed.md:84).",
});

export default task;
