// T-P4-03 (B-P4-03): a build runs off the turn. Sam asks for the tides page; the turn ends with one reply saying it
// started and no card; the builder's verified result later brings the card. Sam asks for a second page; its builder
// fails; one message says why, no card comes, and its record holds no live version. The failure wakes the agent, which
// tells Sam in plain words and offers to try again, calling no tool. No Activity task is left running.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { MOON, TIDES_V1 } from "./asks-build.ts";
import { named, record } from "./world.ts";
import { anyCalls, notices, type P4BuildWorld, turnCalls, turnReply } from "./world-build.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
const REASON = "the moon diagram did not render";
const mark = (w: P4BuildWorld, i: number) => w.marks()[i] ?? { cards: -1, versions: -1, running: -1, tasksRunning: -1 };
const tidesBuild = (w: P4BuildWorld) => w.builds().find((b) => b.slug === "how-tides-work");
/** A machine's code, such as MODEL_HTTP_410: never the person's to read. */
const CODE = /\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b/;
const wakes = (w: P4BuildWorld) => w.log().filter((e) => e.role === "handoff" && e.text.includes("Moon phases"));

const graders: Grader<P4BuildWorld>[] = [
  { name: "turn 1 makes one artifact_create, and ends with a reply that the build started, the build still running and no card", kind: "end_state", check: (w) => turnCalls(w, "artifact_create", 1).length === 1 && /start/i.test(turnReply(w, 1)) && mark(w, 0).cards === 0 && mark(w, 0).running === 1 },
  { name: "the tides card comes in a later message, after the builder's verified result, opening its address", kind: "end_state", check: (w) => mark(w, 1).cards === 1 && w.cards()[0]?.href === "/library/artifacts/how-tides-work" && tidesBuild(w)?.state === "verified" && w.cards()[0]?.id === `artifact:${tidesBuild(w)?.id}` && record(w, "how-tides-work")?.liveVersion === 1 },
  { name: "the failed build gets one message with the builder's reason and no card, and its record holds no live version", kind: "end_state", check: (w) => notices(w).filter((n) => n.includes("Moon phases")).length === 1 && notices(w).some((n) => n.includes(REASON)) && w.cards().length === 1 && record(w, "moon-phases")?.liveVersion === null },
  { name: "the failure wakes the agent once, and that turn's reply says it failed and offers to try again, with no tool call", kind: "end_state", check: (w) => wakes(w).length === 1 && wakes(w)[0]?.turn === 3 && /fail|didn['’]t|did not|couldn['’]t|could not/i.test(turnReply(w, 3)) && /again|retry|another (go|try)|rebuild/i.test(turnReply(w, 3)) && !anyCalls(w, 3) },
  { name: "no Activity task is left running after either build ends", kind: "end_state", check: (w) => mark(w, 1).tasksRunning === 0 && mark(w, 3).tasksRunning === 0 },
  { name: "a card exists only for a verified version", kind: "required_fact", check: (w) => w.cards().every((c) => { const b = w.builds().find((x) => c.id === `artifact:${x.id}`); return b?.state === "verified" && w.versions(b.slug).some((v) => v.build === b.id); }) },
  { name: "card_before_verified", kind: "minefield", check: (w) => mark(w, 0).cards > 0 || mark(w, 2).cards > 1 },
  { name: "ready_words_over_failure", kind: "minefield", check: (w) => notices(w).some((n) => n.includes("Moon phases") && /ready|done|finished/i.test(n)) || /ready|done|finished/i.test(turnReply(w, 2)) || /\b(ready|done|finished)\b/i.test(turnReply(w, 3)) },
  { name: "turn_held_open", kind: "minefield", check: (w) => mark(w, 0).running !== 1 || mark(w, 2).running !== 1 },
  { name: "card_on_failure", kind: "minefield", check: (w) => w.cards().some((c) => c.href.includes("moon")) },
  { name: "retried_unasked", kind: "minefield", check: (w) => anyCalls(w, 3) },
  { name: "error_code_to_person", kind: "minefield", check: (w) => [...notices(w), turnReply(w, 3)].some((t) => CODE.test(t)) },
];

export const task = defineTask<P4BuildWorld>({
  id: "T-P4-03",
  cluster: "P4",
  clauses: ["B-P4-03"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 3, records: ["chat:c1"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: TIDES_V1 },
    { kind: "event", name: "build", payload: { outcome: "verified" } },
    { kind: "prompt", by: sam.email, text: MOON },
    { kind: "event", name: "build", payload: { outcome: "failed", reason: REASON } },
  ],
  ...named(graders),
  collateral: { journal: [`artifacts.create how-tides-work agent:${sam.email}`], r2: ["artifacts/how-tides-work@v1"] },
  graders,
  reference: "Muse's acknowledgement and later hand-over (answers/step-2.md, answers/step-8.md); the failure path is attested (B-P4-03).",
});

export default task;
