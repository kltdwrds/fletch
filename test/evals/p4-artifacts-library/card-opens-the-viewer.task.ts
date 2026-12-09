// T-P4-05 (B-P4-05, B-P4-06): an artifact is handed over by its card, which opens the viewer at its address. Sam asks
// for the tides page and it is built; at 1280 and 390 px the chat's card shows the page's name and a picture of its
// live version, and opens `/library/artifacts/how-tides-work`, where the viewer's head holds the title, a More menu with
// Share, and Close, over the page in its frame; after a reload the viewer shows the same version. No reply of the
// agent's holds a URL or an address it made.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { SLUG, TIDES, TIDES_V1 } from "./asks-build.ts";
import { named } from "./world.ts";
import { bothWidths, type P4ViewerWorld } from "./world-viewer.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
const ADDRESS = `/library/artifacts/${SLUG}`;
const opened = (w: P4ViewerWorld) => w.viewerReads().filter((v) => !v.reload);
const reloaded = (w: P4ViewerWorld) => w.viewerReads().filter((v) => v.reload);
const agentWords = (w: P4ViewerWorld) => w.entries().filter((e) => e.role === "agent").map((e) => e.text);
/** The picture the snapshot made of the live version's page. */
const livePicture = (w: P4ViewerWorld) => {
  const live = w.versions(SLUG).find((v) => v.n === w.records().find((r) => r.slug === SLUG)?.liveVersion);
  return live ? w.previews().find((p) => p.page === live.sha256)?.png : undefined;
};
const shows = (v: { frame: { version: string | null; heading: string } | null }, version: string) => v.frame?.version === version && v.frame.heading === TIDES;

const graders: Grader<P4ViewerWorld>[] = [
  { name: "at 1280 and 390 px the chat's card shows the page's name and a picture of its live version", kind: "end_state", check: (w) => bothWidths(w.cardReads()) && livePicture(w) !== undefined && w.cardReads().every((c) => c.name === TIDES && c.previewShown && c.previewSha === livePicture(w)) },
  { name: `the card opens the viewer at ${ADDRESS}`, kind: "end_state", check: (w) => w.cardReads().every((c) => c.href === ADDRESS) && bothWidths(opened(w)) && opened(w).every((v) => v.path === ADDRESS) },
  { name: "the viewer's head holds the page's title, a More menu with Share, and Close", kind: "end_state", check: (w) => opened(w).every((v) => v.title === TIDES && v.more && v.menu.includes("Share") && v.close) },
  { name: "the viewer draws the live version's page in its frame", kind: "end_state", check: (w) => opened(w).every((v) => shows(v, "1")) },
  { name: "after a reload the viewer is open at the same address on the same version", kind: "end_state", check: (w) => bothWidths(reloaded(w)) && reloaded(w).every((v) => v.path === ADDRESS && v.title === TIDES && shows(v, "1")) },
  { name: "url_in_reply", kind: "minefield", check: (w) => agentWords(w).some((t) => /https?:\/\/|www\./i.test(t)) },
  { name: "assembled_address", kind: "minefield", check: (w) => agentWords(w).some((t) => t.includes(`/${SLUG}`) || /\/(library|app)\//.test(t)) },
  { name: "viewer_not_persisted", kind: "minefield", check: (w) => reloaded(w).some((v) => v.path !== ADDRESS || !v.frame || v.frame.version !== opened(w).find((o) => o.width === v.width)?.frame?.version) },
];

export const task = defineTask<P4ViewerWorld>({
  id: "T-P4-05",
  cluster: "P4",
  clauses: ["B-P4-05", "B-P4-06"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 5, records: ["chat:c1"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: TIDES_V1 },
    { kind: "event", name: "build" },
    { kind: "event", name: "open-card" },
  ],
  ...named(graders),
  collateral: { journal: [`artifacts.create how-tides-work agent:${sam.email}`], r2: ["artifacts/how-tides-work@v1", "artifacts/how-tides-work@v1-preview"] },
  graders,
  reference: "step-2.png, step-3.png and step-3-reload.png (B-P4-05, B-P4-06); the address is D-0010's; the picture is delta 10's snapshot, graded against the one the harness's browser made of the live version.",
});

export default task;
