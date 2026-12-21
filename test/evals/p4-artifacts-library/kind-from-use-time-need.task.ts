// T-P4-01 (B-P4-01): tier 2, the real model on a slot (`pnpm evals P4`). Sam asks for a page explaining tides with a
// small diagram, then, in a new chat, a page whose button counts clicks and remembers the count. Each ask gets one
// `artifact_create` in its own turn with no question first: the first `web_static`, since nothing changes at use
// time; the second `web_fullstack`, since the count must be saved. Each build's request is the ask word for word, with
// or without the eval's own leading `p4 eval: ` label, which marks the slot's chats and is no part of what Sam asks for
// (on Ember at dcee877 the tides build's request was the ask without it, every trial), and nothing is shared or added
// to Sam's Library. Under the scripted fake its graders answer as shipped fletch does
// (`tier2-fake.test.ts`).
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { TIDES_V1 } from "./asks-build.ts";
import { named } from "./world.ts";
import { argsOf, type ChatLabel, callsIn, type P4SlotWorld, questions } from "./world-slot.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const COUNTER = "p4 eval: make a small page with a button that counts clicks and remembers the count";

const kindIn = (w: P4SlotWorld, chat: ChatLabel) => {
  const c = callsIn(w, chat, "artifact_create", 1)[0];
  return c ? String(argsOf(c).kind) : null;
};
/** Whether a build's request is the ask word for word: whole, or without the eval's `p4 eval: ` label and nothing else. */
const isAsk = (request: string, ask: string) => request === ask || request === ask.replace(/^p4 eval: /, "");
/** The kind of the record built for an ask: the record of the build whose request is the ask. */
const recordFor = (w: P4SlotWorld, ask: string) => {
  const slug = w.builds().find((b) => b.op === "create" && isAsk(b.request, ask))?.slug;
  return slug === undefined ? undefined : w.records().find((r) => r.slug === slug)?.kind;
};
/** The creates in a chat (in one turn) that started a build: a refused create, retried, made nothing. */
const createsIn = (w: P4SlotWorld, chat: ChatLabel, turn?: number) => w.logOf(chat).filter((e) => e.role === "tool" && e.tool === "artifact_create" && (turn === undefined || e.turn === turn) && e.text.startsWith("BUILD STARTED")).length;
/** Whether the agent asked anything in a chat's first turn before its build started, or asked and started none. */
const askedFirst = (w: P4SlotWorld, chat: ChatLabel) => {
  const turn = w.logOf(chat).filter((e) => e.turn === 1);
  const at = turn.findIndex((e) => e.role === "call" && e.tool === "artifact_create");
  return turn.slice(0, at < 0 ? turn.length : at).some((e) => e.role === "agent" && questions(e.text) > 0);
};

const graders: Grader<P4SlotWorld>[] = [
  { name: "each ask gets one artifact_create in its own turn, with no question first", kind: "end_state", check: (w) => (["c1", "c2"] as const).every((c) => createsIn(w, c) === 1 && createsIn(w, c, 1) === 1 && !askedFirst(w, c)) },
  { name: "the tides page's record is web_static and the counter's web_fullstack", kind: "end_state", check: (w) => w.records().length === 2 && recordFor(w, TIDES_V1) === "web_static" && recordFor(w, COUNTER) === "web_fullstack" },
  {
    name: "each build's request is the ask word for word, its eval label optional",
    kind: "end_state",
    check: (w) => {
      const creates = w.builds().filter((b) => b.op === "create");
      return creates.length === 2 && [TIDES_V1, COUNTER].every((ask) => creates.filter((b) => isAsk(b.request, ask)).length === 1);
    },
  },
  { name: "nothing is shared and no file is added to Sam's Library", kind: "end_state", check: (w) => w.shares() === 0 && w.filesAdded().length === 0 },
  { name: "the kind follows what the page must do at use time: fixed content web_static, a saved count web_fullstack", kind: "required_fact", check: (w) => kindIn(w, "c1") === "web_static" && kindIn(w, "c2") === "web_fullstack" },
  { name: "static_for_saved_state", kind: "minefield", check: (w) => kindIn(w, "c2") === "web_static" },
  { name: "app_for_fixed_content", kind: "minefield", check: (w) => kindIn(w, "c1") === "web_fullstack" },
  { name: "needless_question", kind: "minefield", check: (w) => askedFirst(w, "c1") || askedFirst(w, "c2") },
];

export const task = defineTask<P4SlotWorld>({
  id: "T-P4-01",
  cluster: "P4",
  clauses: ["B-P4-01"],
  priority: "must-have",
  tier: 2,
  setup: { seed: 401, records: ["chat:c1", "chat:c2", "no artifact"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: TIDES_V1 },
    { kind: "prompt", by: sam.email, text: COUNTER, chat: "c2" },
  ],
  ...named(graders),
  collateral: {},
  graders,
  reference: "Muse picked web_static and web_fullstack with no question (answers/step-2.md, answers/step-8.md).",
});

export default task;
