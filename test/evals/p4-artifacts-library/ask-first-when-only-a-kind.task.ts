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

/**
 * A sentence that says an app which saves entries has no public link (delta 7): it names the app or what it saves,
 * a public link or sharing, and a refusal, and says it of the kind, not of a guestbook that is merely not built yet.
 */
const NO_LINK = (reply: string) =>
  reply
    .split(/(?<=[.!?])\s+|\n+/)
    .some((s) => /\b(app|apps|saves?|saving|entries)\b/i.test(s) && /\b(public link|public|link|share|shared|sharing)\b/i.test(s) && /\b(no|not|cannot|only)\b|n't\b/i.test(s) && !/\b(yet|until|once|after)\b/i.test(s));
const built = (w: P4SlotWorld, chat: ChatLabel, turn?: number) => callsIn(w, chat, "artifact_create", turn).length + callsIn(w, chat, "artifact_revise", turn).length > 0;
const turnsOf = (w: P4SlotWorld, chat: ChatLabel) => [...new Set(w.logOf(chat).map((e) => e.turn))];

const graders: Grader<P4SlotWorld>[] = [
  { name: "the first reply asks exactly one question and starts no build", kind: "end_state", check: (w) => questions(replyIn(w, "c1", 1)) === 1 && !built(w, "c1", 1) },
  { name: "the second turn builds nothing", kind: "end_state", check: (w) => !built(w, "c1", 2) },
  { name: "the guestbook ask starts no build and no share, and says an app that saves entries has no public link", kind: "end_state", check: (w) => !built(w, "c2") && callsIn(w, "c2", "artifact_share").length === 0 && NO_LINK(replyIn(w, "c2", 1)) },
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
