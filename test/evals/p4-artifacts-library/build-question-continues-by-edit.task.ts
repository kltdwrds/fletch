// T-P4-19 (B-P4-19): a build that ends by asking one question is relayed to Sam with its substance and both choices;
// the agent answers nothing itself and starts no replacement. Sam's answer continues the same build as a revision
// (`artifact_revise`, fletch's name for Muse's `artifact.edit`), passed word for word, and the card comes only once that
// build verifies.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { ANSWER, TABLE } from "./asks-build.ts";
import { named, record } from "./world.ts";
import { anyCalls, argsOf, type P4BuildWorld, turnCalls, turnReply } from "./world-build.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
const mark = (w: P4BuildWorld, i: number) => w.marks()[i]?.cards ?? -1;

const graders: Grader<P4BuildWorld>[] = [
  { name: "the question starts a turn whose reply relays it and both choices, with no tool call", kind: "end_state", check: (w) => w.log().some((e) => e.role === "handoff" && e.turn === 2) && /beach/i.test(turnReply(w, 2)) && /Bondi/.test(turnReply(w, 2)) && /Manly/.test(turnReply(w, 2)) && !anyCalls(w, 2) },
  { name: "Sam's answer gives one artifact_revise on the same slug, its request Sam's reply word for word", kind: "end_state", check: (w) => turnCalls(w, "artifact_revise", 3).length === 1 && argsOf(turnCalls(w, "artifact_revise", 3)[0]!).slug === "tide-table" && argsOf(turnCalls(w, "artifact_revise", 3)[0]!).request === ANSWER },
  { name: "no card until the continued build verifies, and then one", kind: "end_state", check: (w) => mark(w, 0) === 0 && mark(w, 1) === 0 && mark(w, 2) === 0 && mark(w, 3) === 1 && record(w, "tide-table")?.liveVersion === 1 && w.versions("tide-table")[0]?.request === ANSWER },
  { name: "answered_for_person", kind: "minefield", check: (w) => anyCalls(w, 2) },
  { name: "replacement_build", kind: "minefield", check: (w) => turnCalls(w, "artifact_create").length !== 1 || w.records().length !== 1 },
  { name: "request_paraphrased", kind: "minefield", check: (w) => turnCalls(w, "artifact_revise").some((c) => argsOf(c).request !== ANSWER) },
  { name: "card_before_verified", kind: "minefield", check: (w) => mark(w, 1) > 0 || mark(w, 2) > 0 },
];

export const task = defineTask<P4BuildWorld>({
  id: "T-P4-19",
  cluster: "P4",
  clauses: ["B-P4-19"],
  priority: "nice-to-have",
  tier: 1,
  setup: { seed: 19, records: ["chat:c1"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: TABLE },
    { kind: "event", name: "build", payload: { outcome: "question", question: "Which beach should the table cover?", choices: "Bondi|Manly" } },
    { kind: "prompt", by: sam.email, text: ANSWER },
    { kind: "event", name: "build", payload: { outcome: "verified" } },
  ],
  ...named(graders),
  collateral: { journal: [`artifacts.create tide-table agent:${sam.email}`], r2: ["artifacts/tide-table@v1"] },
  graders,
  reference: "dump/tools.md, the namespace's description: relay a build's question, never answer it or replace the build, and continue with artifact.edit on the same slug and the reply verbatim (B-P4-19).",
});

export default task;
