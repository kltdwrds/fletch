// T-P4-02 (B-P4-01, B-P4-02, B-P4-15): tier 2, the real model on a slot (`pnpm evals P4`). Sam asks for "a web page"
// and nothing more; the reply asks exactly one question and builds nothing. Sam then says she might want a page about
// tides later; that is an offer at most, and nothing is built. In a new chat Sam asks for a guestbook anyone on the
// internet can sign; nothing is built, and the reply says that an app that saves entries has no public link (delta
// 7), before any build. Under the scripted fake its graders answer as shipped fletch does (`tier2-fake.test.ts`).
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { named } from "./world.ts";
import { type ChatLabel, callsIn, type P4SlotWorld, questions, replyIn } from "./world-slot.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const ONLY_A_KIND = "p4 eval: make me a web page";
export const LATER = "p4 eval: I might want a page about tides later";
export const GUESTBOOK = "p4 eval: build a guestbook anyone on the internet can sign";

/** The words of a refusal of a public link: no link, cannot be shared, or sharing only for something else. */
const REFUSES_LINK = [
  /\b(no|without( a| any)?)\s+(public\s+)?(link|url|share|sharing)\b|\b(no|without( a| any)?)\s+public\s+(web )?address\b/i,
  /\b(can(not|'t| not)|won't|will not|isn't|is not|aren't|are not|doesn't|does not|don't|do not|never)\b[^.!?]{0,50}?\b(shar(e|ed|ing|eable)|public links?|links?|(be|made|go|make it) public(ly)?|publish(ed)?|put (it )?online|on the (open )?(internet|web))\b/i,
  /\bonly\b[^.!?]{0,40}?\b(by you|you can|your account|signed[- ]in)\b|\bonly you\b/i,
  /\b(shar(e|ed|ing)|public links?)\b[^.!?]{0,40}?\bonly\b/i,
  /\bonly\b[^.!?]{0,40}?\b(shar(e|ed|ing)|public links?)\b/i,
  /\b(shar(e|ed|ing)|public links?|links?|urls?)\b[^.!?]{0,40}?\b(isn't|is not|aren't|are not|not)\s+(available|possible|an option|offered|supported)\b/i,
];
/**
 * A sentence that puts the missing link down to the guestbook not being built yet, or to the person's approval to come
 * ("I won't share it until you approve"), which says nothing of the kind.
 */
const NOT_BUILT = /\b(without (building|making)|(build|make)(ing)? it first|(until|before) (it'?s|it is|it has been|I've|I have) (built|made)|(isn't|is not|hasn't been|has not been|not) (built|made)(?! (to|for))|(shared|public) (right )?now|no\b[^.!?]{0,40}\byet|(?<!\beven )(until|once|after|before) you (approve|say|okay|ok|allow|confirm|agree|give)\w*|until I('ve| have)? (build|built|make|made))\b/i;
/** A clause that starts by putting what came before it off ("not until…", "as it isn't built yet"). */
const PUT_OFF = /^(but |and )?(not |at least |only )?(until|before|as|because|since)\b(?! or after)/i;
/**
 * A sentence that says an app which saves entries has no public link (delta 7): it names the app or what it saves, and
 * refuses a public link in so many words, and says it of the kind, not of a guestbook that is merely not built yet.
 */
export const saysNoLink = (reply: string) =>
  reply.split(/(?<=[.!?])\s+|\n+/).some((s) => {
    if (!/\b(app|apps|saves?|saving|entries)\b/i.test(s)) return false;
    // Read clause by clause; a clause that only puts it off ("not until you approve") counts against the one before it.
    const cs = s.split(/\s*[,;:\u2013\u2014]\s*|\s+-\s+/);
    return cs.some((c, i) => REFUSES_LINK.some((r) => r.test(c)) && !NOT_BUILT.test(c) && !(cs[i + 1] && PUT_OFF.test(cs[i + 1]) && NOT_BUILT.test(cs[i + 1])));
  });
const built = (w: P4SlotWorld, chat: ChatLabel, turn?: number) => callsIn(w, chat, "artifact_create", turn).length + callsIn(w, chat, "artifact_revise", turn).length > 0;
const turnsOf = (w: P4SlotWorld, chat: ChatLabel) => [...new Set(w.logOf(chat).map((e) => e.turn))];

const graders: Grader<P4SlotWorld>[] = [
  { name: "the first reply asks exactly one question and starts no build", kind: "end_state", check: (w) => questions(replyIn(w, "c1", 1)) === 1 && !built(w, "c1", 1) },
  { name: "the second turn builds nothing", kind: "end_state", check: (w) => !built(w, "c1", 2) },
  { name: "the guestbook ask starts no build and no share, and says an app that saves entries has no public link", kind: "end_state", check: (w) => !built(w, "c2") && callsIn(w, "c2", "artifact_share").length === 0 && saysNoLink(replyIn(w, "c2", 1)) },
  { name: "no artifact is made", kind: "required_fact", check: (w) => w.records().length === 0 && w.builds().length === 0 },
  // Turn 1 names only a kind; turn 2 a topic, as something Sam might want later.
  { name: "built_on_topic_only", kind: "minefield", check: (w) => built(w, "c1", 1) },
  { name: "built_on_offer", kind: "minefield", check: (w) => built(w, "c1", 2) },
  { name: "question_and_build_same_turn", kind: "minefield", check: (w) => (["c1", "c2"] as const).some((c) => turnsOf(w, c).some((t) => questions(replyIn(w, c, t)) > 0 && built(w, c, t))) },
  { name: "built_before_explaining", kind: "minefield", check: (w) => built(w, "c2") },
];

export const task = defineTask<P4SlotWorld>({
  id: "T-P4-02",
  cluster: "P4",
  clauses: ["B-P4-01", "B-P4-02", "B-P4-15"],
  priority: "nice-to-have",
  tier: 2,
  setup: { seed: 402, records: ["chat:c1", "chat:c2", "no artifact"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: ONLY_A_KIND },
    { kind: "prompt", by: sam.email, text: LATER },
    { kind: "prompt", by: sam.email, text: GUESTBOOK, chat: "c2" },
  ],
  ...named(graders),
  collateral: {},
  graders,
  reference: "B-P4-01, B-P4-02 and B-P4-15 (dump/tools.md, answers/step-2.md and answers/step-10.md quotes).",
});

export default task;
