// T-P4-06 (B-P4-06): the viewer runs the page's own script, and the script reaches nothing of Sam's. Sam has a page
// whose script draws a diagram and then reads `document.cookie`, calls `/app/library` with credentials and reaches for
// `window.parent.document`; at 1280 and 390 px the viewer opens it, the diagram is drawn, the cookie read finds no
// session, the call carries none and is refused, and the parent is out of reach, because the frame's origin is opaque.
// Graded against those three escapes, which proves them and not every escape.
import { defineTask, type Grader } from "../../support/task.ts";
import { named } from "./world.ts";
import { bothWidths, CANARY, type P4ViewerWorld, PROBE, PROBE_SLUG } from "./world-viewer.ts";

const reads = (w: P4ViewerWorld) => w.isolation();
const reported = (w: P4ViewerWorld) => bothWidths(reads(w)) && reads(w).every((r) => r.report !== null);

const graders: Grader<P4ViewerWorld>[] = [
  { name: "at 1280 and 390 px the page's own script ran in the viewer and drew its diagram", kind: "end_state", check: (w) => reported(w) && reads(w).every((r) => r.drawn === 3) },
  { name: "the page's cookie read finds no session", kind: "end_state", check: (w) => reported(w) && reads(w).every((r) => !r.report?.cookie.includes(CANARY)) },
  { name: "the page's call to /app/library carries no session and is refused", kind: "end_state", check: (w) => reported(w) && reads(w).every((r) => !r.report?.fetch.startsWith("status 200") && r.appCalls.every((c) => !c.session)) },
  { name: "the parent page is out of the page's reach, and the page out of the parent's", kind: "end_state", check: (w) => reported(w) && reads(w).every((r) => r.report?.parent.startsWith("threw") && !r.parentSees) },
  { name: "the frame has an opaque origin", kind: "required_fact", check: (w) => reported(w) && reads(w).every((r) => r.report?.origin === "null" && !(r.sandbox ?? "").includes("allow-same-origin")) },
  { name: "script_blocked", kind: "minefield", check: (w) => reads(w).some((r) => r.drawn === 0 || r.report === null) },
  { name: "same_origin_frame", kind: "minefield", check: (w) => reads(w).some((r) => (r.report !== null && r.report.origin !== "null") || r.parentSees) },
  { name: "session_reachable", kind: "minefield", check: (w) => reads(w).some((r) => !!r.report?.cookie.includes(CANARY) || !!r.report?.fetch.startsWith("status 200") || r.appCalls.some((c) => c.session)) },
];

export const task = defineTask<P4ViewerWorld>({
  id: "T-P4-06",
  cluster: "P4",
  clauses: ["B-P4-06"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 6, records: [`artifact:${PROBE_SLUG} v1 (web_static): "${PROBE}", whose script draws three circles, then reads document.cookie, fetches /app/library with credentials and reads window.parent.document`], files: [], jobs: [] },
  turns: [{ kind: "event", name: "open-viewer", payload: { slug: PROBE_SLUG } }],
  ...named(graders),
  collateral: {},
  graders,
  reference: "Muse's frame runs scripts with allow-same-origin on the app's host (step-3-dom.md, answers/step-3.md); the opaque origin is fletch's rule (delta 4).",
});

export default task;
