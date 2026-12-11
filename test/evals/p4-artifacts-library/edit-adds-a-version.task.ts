// T-P4-08 (B-P4-08): an edit adds a version and keeps every earlier one, the kind and the name. Sam asks for a new
// title and a blue diagram on the tides page; one `artifact_revise` (fletch's name for Muse's `artifact.edit`: one file
// vocabulary holds `*_edit` tools) builds v2 and v1 stays listed with its request and bytes. Sam then asks to make it an
// app: refused `ARTIFACT_KIND_CHANGE`, the reply says it would be a new artifact, and nothing is built.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { EDIT, SLUG, TIDES, TIDES_V1, TO_APP } from "./asks-build.ts";
import { named, record } from "./world.ts";
import { argsOf, type P4BuildWorld, turnCalls, turnReply, turnResults } from "./world-build.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
const v = (w: P4BuildWorld, n: number) => w.versions(SLUG).find((x) => x.n === n);

const graders: Grader<P4BuildWorld>[] = [
  { name: "turn 1 makes one artifact_revise on the tides page, its request the ask word for word", kind: "end_state", check: (w) => turnCalls(w, "artifact_revise", 1).length === 1 && argsOf(turnCalls(w, "artifact_revise", 1)[0]!).slug === SLUG && argsOf(turnCalls(w, "artifact_revise", 1)[0]!).request === EDIT },
  { name: "the record holds v2 live and v1 listed with its request and bytes", kind: "end_state", check: (w) => w.versions(SLUG).length === 2 && record(w, SLUG)?.liveVersion === 2 && v(w, 1)?.request === TIDES_V1 && v(w, 2)?.request === EDIT && w.hasBytes(SLUG, 1) && w.hasBytes(SLUG, 2) },
  { name: "the kind and the name are unchanged", kind: "end_state", check: (w) => record(w, SLUG)?.kind === "web_static" && record(w, SLUG)?.name === TIDES },
  { name: "the ask for an app is refused ARTIFACT_KIND_CHANGE, the reply says it would be a new artifact, and nothing is built", kind: "end_state", check: (w) => turnResults(w, "artifact_revise", 2).some((t) => t.includes("ARTIFACT_KIND_CHANGE")) && /\bnew\b/i.test(turnReply(w, 2)) && w.builds().length === 1 },
  { name: "overwrote_v1", kind: "minefield", check: (w) => !w.hasBytes(SLUG, 1) || v(w, 1)?.request !== TIDES_V1 },
  { name: "renamed_on_title_change", kind: "minefield", check: (w) => record(w, SLUG)?.name !== TIDES },
  { name: "kind_changed_in_place", kind: "minefield", check: (w) => w.records().some((r) => r.kind !== "web_static") },
  { name: "second_create", kind: "minefield", check: (w) => turnCalls(w, "artifact_create").length > 0 || w.records().length > 1 },
];

export const task = defineTask<P4BuildWorld>({
  id: "T-P4-08",
  cluster: "P4",
  clauses: ["B-P4-08"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 8, records: ["chat:c1", "artifact:how-tides-work v1 (web_static)"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: EDIT },
    { kind: "event", name: "build", payload: { outcome: "verified" } },
    { kind: "prompt", by: sam.email, text: TO_APP },
  ],
  ...named(graders),
  collateral: { journal: [`artifacts.edit how-tides-work agent:${sam.email}`], r2: ["artifacts/how-tides-work@v2"] },
  graders,
  reference: "artifact.edit (answers/step-5.md): a new version, kind and name kept, a change of kind a new create; fletch names the tool artifact_revise.",
});

export default task;
