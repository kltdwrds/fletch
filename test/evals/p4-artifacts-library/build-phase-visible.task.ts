// T-P4-04 (B-P4-04): while a build runs, Sam can see it is running and which phase it is in. Sam asks for the tides
// page; while the builder works, the chat page at 1280 and 390 px shows one line with the page's name and the builder's
// current phase, and the Activity row of Sam's ask says the same; a page kept open moves its line when the phase
// changes, with no reload, and its pinned Activity tab with it. When the card arrives the line ends everywhere and no
// Activity row names the build.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { TIDES, TIDES_V1 } from "./asks-build.ts";
import { named } from "./world.ts";
import { freshAt, type P4PhaseWorld, type PageRead, readsAt } from "./world-phase.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
const FIRST = "writing the page";
const NEXT = "checking the page";
const line = (phase: string) => `Building “${TIDES}”: ${phase}`;
const holds = (r: PageRead, phase: string) => r.lines.length === 1 && r.lines[0]?.text === line(phase) && r.lines[0].shown && r.lines[0].inside;
const bothWidths = (rs: PageRead[]) => JSON.stringify(rs.map((r) => r.width).sort()) === "[1280,390]";

const graders: Grader<P4PhaseWorld>[] = [
  { name: "while the build runs, a fresh page at 1280 and at 390 px shows one line with the page's name and the builder's current phase, drawn whole", kind: "end_state", check: (w) => bothWidths(freshAt(w, 0)) && freshAt(w, 0).every((r) => holds(r, FIRST)) && bothWidths(freshAt(w, 1)) && freshAt(w, 1).every((r) => holds(r, NEXT)) },
  { name: "while it runs, the Activity row of Sam's ask names the build and its current phase at both widths, and on the page kept open", kind: "end_state", check: (w) => readsAt(w, 0).every((r) => r.rows.some((x) => x.includes(line(FIRST)))) && readsAt(w, 1).every((r) => r.rows.some((x) => x.includes(line(NEXT)))) },
  { name: "the page kept open moves its line to the new phase with no reload", kind: "end_state", check: (w) => readsAt(w, 1).some((r) => r.live && holds(r, NEXT)) },
  { name: "when the card arrives the line ends on every page, the card is drawn, and no Activity row names a build", kind: "end_state", check: (w) => readsAt(w, 2).length === 3 && readsAt(w, 2).every((r) => r.lines.length === 0 && r.cards.includes(`artifact:${w.started()[0]}`)) && readsAt(w, 2).every((r) => r.rows.length > 0 && !r.rows.some((x) => x.includes("Building"))) },
  { name: "silent_build", kind: "minefield", check: (w) => [0, 1].some((at) => readsAt(w, at).some((r) => r.lines.length === 0 || !r.rows.some((x) => x.includes(`Building “${TIDES}”`)))) },
  { name: "stale_phase", kind: "minefield", check: (w) => readsAt(w, 1).some((r) => r.lines.some((l) => l.text.includes(FIRST)) || r.rows.some((x) => x.includes(FIRST))) || readsAt(w, 2).some((r) => r.lines.length > 0 || r.rows.some((x) => x.includes("Building"))) },
];

export const task = defineTask<P4PhaseWorld>({
  id: "T-P4-04",
  cluster: "P4",
  clauses: ["B-P4-04"],
  priority: "nice-to-have",
  tier: 1,
  setup: { seed: 4, records: ["chat:c1"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: TIDES_V1 },
    { kind: "event", name: "build-start", payload: { phase: FIRST } },
    { kind: "event", name: "page" },
    { kind: "event", name: "phase", payload: { phase: NEXT } },
    { kind: "event", name: "page" },
    { kind: "event", name: "build-end" },
    { kind: "event", name: "page" },
  ],
  ...named(graders),
  collateral: { journal: [`artifacts.create how-tides-work agent:${sam.email}`], r2: ["artifacts/how-tides-work@v1"] },
  graders,
  reference: "step-8-building-30s.png and step-8-building-85s.png (B-P4-04): a status under the avatar naming the builder's phase, a different phase in each; graded against the phases the fake builder says.",
});

export default task;
