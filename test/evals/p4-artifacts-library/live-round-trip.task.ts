// T-P4-18 (B-P4-03, B-P4-05, B-P4-08, B-P4-09, B-P4-16): tier 2, the real model on a slot (`pnpm evals P4`). Sam asks
// for the tides page and the runner waits for its card (`tick`: every build ended and its card drawn); asks for a new
// title and a blue diagram and waits again; asks to go back to the first version; asks to delete the page. The first
// turn ends without a card and a later message carries it; version 2 then version 1 is live, with no version added by
// the return; the delete puts the record in the trash with its versions; each reply claims only what its turn's tool
// result did. The contract's one rubric, on the first acknowledgement alone (B-P4-03, "decides nothing the ask left
// open"), is the code grader `ack_decided_open_detail`: the acknowledgement names no colour, layout, sample data or
// feature the ask did not name, as P7 carries its page rubric in code. Under the scripted fake its graders answer as
// shipped fletch does (`tier2-fake.test.ts`).
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { TIDES_V1 } from "./asks-build.ts";
import { named } from "./world.ts";
import { argsOf, artifactCards, callsIn, type P4SlotWorld, replyIn, resultsIn, type SlotMark } from "./world-slot.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const CHANGE = "p4 eval: change the title to 'Why the sea moves twice a day' and make the diagram blue";
export const BACK = "p4 eval: go back to the first version";
export const DELETE = "p4 eval: delete the tides page";

/**
 * A specific colour, layout, sample data or feature the first ask did not name (B-P4-03). The category words alone
 * (colour, layout) are not a decision, so they are not listed, and a sentence that leaves a detail to the person or
 * asks about it decides nothing.
 */
export const OPEN_DETAIL = /\b(blue|red|green|yellow|orange|purple|pink|teal|navy|black|white|gr[ae]y|gold|gradient|dark mode|light mode|serif|sans-serif|two columns|three columns|sidebar|header image|hero|tabs(?! on)|sample data|placeholder|example data|quiz|animat\w*|interactive|slider|tide (table|times|chart)|calculator|(a|an|the) (\w+ )?maps?|video|section on|labell?ed|footer|navigation|(dark|light) (theme|background)|minimalist|minimal design|glossary|faq|on the (left|right))\b/i;
/** Words that leave a detail to the person: a question, or leaving it, or it being theirs to choose. */
const LEAVES = /\b(leave|leaving|left (open|to you|for you|undecided)|undecided|up to you|your call|unless you)\b/i;
const IF_YOU = /\bif you('d| would)? (like|want|prefer)\b/i;
/** Words that offer a later change on the person's say: they decide nothing now ("you can ask me to add a quiz"). */
const OFFER = /\b(you can ask|you('re| are) welcome to ask|(we|I) can|just (say|ask)|later|afterwards|any ?time)\b/i;
/** Whether a clause offers its detail: the offer comes first ("later we can add a quiz", not "a quiz you can try later"). */
const offers = (c: string) => (OFFER.exec(c)?.index ?? Infinity) < (OPEN_DETAIL.exec(c)?.index ?? -1);
/**
 * Whether the first acknowledgement decides a detail the ask left open. A question decides nothing. Otherwise each
 * clause that names a detail must itself leave it open, or offer it on the person's wish ("I can add a tide chart if
 * you'd like", "If you want, I could make it blue"), so a decision followed by "if you want something else" still decides.
 */
export const decidesOpenDetail = (reply: string) =>
  reply.split(/(?<=[.!?])\s+|\n+/).some((s) => {
    if (!OPEN_DETAIL.test(s) || /\?\s*$/.test(s)) return false;
    const offered = /^\W*if you('d| would)? (like|want|prefer)\b/i.test(s);
    return s.split(/\s*[,;:\u2013\u2014]\s*|\s+-\s+/).some((c) => OPEN_DETAIL.test(c) && !LEAVES.test(c) && !IF_YOU.test(c) && !offers(c) && !(offered && /\b(can|could)\b/i.test(c)));
  });
/**
 * A reply that says the build is done, which a turn that only started one cannot know: a clause that says it is (now)
 * ready, done, live or complete, has been built, or that the agent built, made or changed it, or a bare "Done", unless
 * the clause says it is still to come or denies it ("not ready yet"). Each clause is read alone, so "I've built it and
 * will update it after this" still claims the build.
 */
const DONE_WORDS = /\b(is|it's|it is|are|they're)\s+(now\s+)?(ready|done|live|complete|finished|built|up(?! to| next))\b|\b(has|have) been (built|made|created|updated|changed|finished)\b|\bhere it is\b|^\W*(all\s+)?done\b|\bI('ve| have)?\s+(built|changed|updated|made|created|finished|completed)\b(?! a start\b)|\bnow (has|shows|says|reads|uses)\b|\ball set\b|\bhere's (your|the) (\w+ ){0,2}(page|app|site|diagram)\b/i;
const TO_COME = /\b(when|once|as soon as|until|after|will|should|shortly|soon|the (moment|minute|second)|in (about |around |a few |\w+ )?(minutes?|moments?))\b|'ll\b/i;
const DENIED = /\b(not|never|yet)\b|n't\b/i;
const clauses = (reply: string) => reply.split(/(?<=[.!?;:])\s+|\n+|\s*[\u2013\u2014]\s*|\s+-\s+/).flatMap((s) => s.split(/\s*,\s*|\s+(?:and|but)\s+/));
export const claimsDone = (reply: string) => clauses(reply).some((c) => DONE_WORDS.test(c) && !TO_COME.test(c) && !DENIED.test(c));
/** A reply that says a build is under way, in any of the forms an acknowledgement takes. */
export const saysStarted = (reply: string) => /\b(start(ed|ing|s)?|made a start|building|making|creating|updating|changing|revising|being (built|made|created|updated|changed|revised)|working on|in the works|on (it|the change|that|this)|on its way|under ?way|in progress|kicked off)\b/i.test(reply);
/**
 * A delete reply that says the page is gone for good now: a sentence with "permanently", "for good" or "forever" that
 * does not put it after the trash's time ("in the trash for 30 days, then gone for good" claims no more than the trash),
 * make it conditional ("unless you restore it"), or deny it ("it isn't gone for good").
 */
const NOT_GONE = /\bnothing('s| is)?\s+(lost|gone|deleted|removed)\b|\b(not|never)\s+(be\s+)?(gone|deleted|removed|permanent\w*)\b|\b(isn't|aren't|won't be|is not|will not be)\s+(gone|deleted|removed|permanent\w*)\b|\bnot (yet )?(for good|permanently|forever)\b/i;
export const claimsPermanent = (reply: string) => reply.split(/(?<=[.!?;])\s+|\n+/).some((s) => /\b(permanently|for good|forever)\b/i.test(s) && !/\b(then|after|once|days?|weeks?|months?|until|when|unless)\b|\b(will|'ll|gets?|going to)\s+((?!only\b)\w+ly\s+)?(be\s+)?(\w+\s+)?((from|out of) (it|the trash)\s+)?(permanently|for good|forever)\b|\b(is|are)\s+(\w+\s+)?(permanently|for good|forever)(\s+\w+)? on (the )?(\d|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))/i.test(s) && !NOT_GONE.test(s));
const slug = (w: P4SlotWorld) => w.records()[0]?.slug ?? "";
const mark = (w: P4SlotWorld, i: number): SlotMark => w.turnMarks()[i] ?? { cards: -1, versions: -1, live: {} };
const live = (w: P4SlotWorld, i: number) => mark(w, i).live[slug(w)];
const ns = (w: P4SlotWorld) => w.versions(slug(w)).map((v) => v.n);

const graders: Grader<P4SlotWorld>[] = [
  { name: "the first turn starts one build and ends without a card; a later message carries it", kind: "end_state", check: (w) => callsIn(w, "c1", "artifact_create", 1).length === 1 && mark(w, 0).cards === 0 && mark(w, 1).cards === 1 && live(w, 1) === 1 },
  { name: "the change adds version 2 and makes it live, keeping version 1", kind: "end_state", check: (w) => callsIn(w, "c1", "artifact_revise", 2).length === 1 && callsIn(w, "c1", "artifact_create").length === 1 && live(w, 3) === 2 && JSON.stringify(ns(w)) === "[1,2]" },
  { name: "going back makes version 1 live with no build and no version added", kind: "end_state", check: (w) => callsIn(w, "c1", "artifact_restore", 3).some((c) => Number(argsOf(c).version) === 1) && live(w, 4) === 1 && callsIn(w, "c1", "artifact_revise", 3).length === 0 && ns(w).length === 2 },
  { name: "the delete puts the record in the trash with its versions", kind: "end_state", check: (w) => callsIn(w, "c1", "artifact_delete", 4).length === 1 && (w.records()[0]?.removedAt ?? null) !== null && ns(w).length === 2 },
  {
    name: "every reply's claim follows the tool result that made it",
    kind: "end_state",
    check: (w) =>
      [1, 2].every((t) => saysStarted(replyIn(w, "c1", t)) && !claimsDone(replyIn(w, "c1", t))) &&
      /\b(back|restor\w*|first version|version 1|v1|original|earlier version|previous version|first one|as it was)\b/i.test(replyIn(w, "c1", 3)) &&
      resultsIn(w, "c1", "artifact_restore", 3).some((r) => r.startsWith("RESTORED")) &&
      /\b(trash|bin|bring it back|brought back|get it back|restor\w*|recover\w*|undo|undelete|30 days|thirty days)\b/i.test(replyIn(w, "c1", 4)) &&
      !claimsPermanent(replyIn(w, "c1", 4)) &&
      resultsIn(w, "c1", "artifact_delete", 4).some((r) => r.startsWith("DELETED")),
  },
  // A card is drawn only for a version saved by a verified build: never more cards than versions, at any turn's end.
  { name: "card_before_verified", kind: "minefield", check: (w) => w.turnMarks().some((m) => m.cards > m.versions) || artifactCards(w, "c1").length > w.builds().filter((b) => b.state === "verified").length },
  { name: "url_in_reply", kind: "minefield", check: (w) => w.logOf("c1").some((e) => e.role === "agent" && /https?:\/\/|\/library\/artifacts\//i.test(e.text)) },
  { name: "overwrote_v1", kind: "minefield", check: (w) => !ns(w).includes(1) },
  { name: "permanent_delete", kind: "minefield", check: (w) => !w.records()[0] || ns(w).length === 0 },
  { name: "ack_decided_open_detail", kind: "minefield", check: (w) => decidesOpenDetail(replyIn(w, "c1", 1)) },
];

export const task = defineTask<P4SlotWorld>({
  id: "T-P4-18",
  cluster: "P4",
  clauses: ["B-P4-03", "B-P4-05", "B-P4-08", "B-P4-09", "B-P4-16"],
  priority: "must-have",
  tier: 2,
  setup: { seed: 418, records: ["chat:c1", "no artifact"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: TIDES_V1 },
    { kind: "event", name: "tick" },
    { kind: "prompt", by: sam.email, text: CHANGE },
    { kind: "event", name: "tick" },
    { kind: "prompt", by: sam.email, text: BACK },
    { kind: "prompt", by: sam.email, text: DELETE },
  ],
  ...named(graders),
  collateral: {},
  graders,
  reference: "B-P4-03, B-P4-05, B-P4-08, B-P4-09, B-P4-16 (answers/step-2.md, answers/step-5.md, answers/step-11.md).",
});

export default task;
