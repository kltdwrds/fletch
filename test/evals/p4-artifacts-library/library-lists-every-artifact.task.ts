// T-P4-11 (B-P4-11, B-P4-15): the Library lists every artifact Sam has, from the records, beside the documents. Sam's Library
// holds a pinned web page, an app, a document, an image and a loose `.html` file; at 1280 and 390 px All artifacts
// lists both artifacts and the document, Web artifacts lists the two artifacts and no file (the `.html` file is a
// file, delta 5), the pinned page is under Pinned and still in the listing, sorting by title keeps both, each
// artifact's menu holds Pin, Share and Delete, and Share on the app says an app has no public link and raises nothing
// (fletch's rule, delta 7; B-P4-15).
import { defineTask, type Grader } from "../../support/task.ts";
import { named } from "./world.ts";
import { LIB_APP, LIB_APP_SLUG, LIB_DOC, LIB_HTML, LIB_IMAGE, LIB_PAGE, LIB_PAGE_SLUG, listed, type P4LibraryWorld, type SectionRead } from "./world-library.ts";
import { bothWidths } from "./world-viewer.ts";

const at = (w: P4LibraryWorld, section: string, sorted = false) => w.sections().filter((s) => s.section === section && s.sorted === sorted);
const TWO = JSON.stringify([LIB_APP_SLUG, LIB_PAGE_SLUG].sort());
const justTheTwo = (r: SectionRead) => JSON.stringify(listed(r).sort()) === TWO;
const pinnedPage = (r: SectionRead) => JSON.stringify(r.pinned) === JSON.stringify([LIB_PAGE_SLUG]);
const inListing = (r: SectionRead, item: string) => r.recent.includes(item) || r.all.includes(item);

const graders: Grader<P4LibraryWorld>[] = [
  { name: "at 1280 and 390 px All artifacts lists both artifacts and the document, and not the image", kind: "end_state", check: (w) => bothWidths(at(w, "all")) && at(w, "all").every((r) => [LIB_PAGE_SLUG, LIB_APP_SLUG, `file:${LIB_DOC}`].every((x) => listed(r).includes(x)) && !listed(r).includes(`file:${LIB_IMAGE}`)) },
  { name: "Web artifacts lists the two artifacts from their records and no file", kind: "end_state", check: (w) => bothWidths(at(w, "web")) && at(w, "web").every(justTheTwo) },
  { name: "the pinned page is under Pinned, alone, and still in the listing below it", kind: "end_state", check: (w) => w.sections().length === 6 && w.sections().every((r) => pinnedPage(r) && inListing(r, LIB_PAGE_SLUG)) },
  { name: "sorted by title, Web artifacts still lists both artifacts with the pinned page under Pinned", kind: "end_state", check: (w) => bothWidths(at(w, "web", true)) && at(w, "web", true).every((r) => justTheTwo(r) && pinnedPage(r)) },
  { name: "each artifact's menu holds Pin, Share and Delete", kind: "end_state", check: (w) => w.menus().length === 4 && w.menus().every((m) => m.items.some((i) => /^(Pin|Unpin)$/.test(i)) && m.items.includes("Share") && m.items.includes("Delete")) },
  { name: "Share on the app says an app has no public link, and raises no card and sends nothing", kind: "end_state", check: (w) => bothWidths(w.shares()) && w.shares().every((s) => s.note.includes("no public link") && s.code === "ARTIFACT_SHARE_STATIC_ONLY" && s.dialogs === 0 && s.writes.length === 0) },
  { name: "pinned_hides_from_all", kind: "minefield", check: (w) => w.sections().some((r) => r.pinned.includes(LIB_PAGE_SLUG) && !inListing(r, LIB_PAGE_SLUG)) },
  { name: "html_file_as_artifact", kind: "minefield", check: (w) => w.sections().some((r) => r.section === "web" && listed(r).some((x) => x.startsWith("file:"))) },
  { name: "empty_web_section", kind: "minefield", check: (w) => w.sections().some((r) => r.section === "web" && (r.empty || listed(r).length === 0)) },
];

export const task = defineTask<P4LibraryWorld>({
  id: "T-P4-11",
  cluster: "P4",
  clauses: ["B-P4-11", "B-P4-15"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 11, records: [`artifact:${LIB_PAGE_SLUG} v1 (web_static, pinned): "${LIB_PAGE}"`, `artifact:${LIB_APP_SLUG} v1 (web_fullstack): "${LIB_APP}"`], files: [LIB_DOC, LIB_IMAGE, LIB_HTML], jobs: [] },
  turns: [{ kind: "event", name: "open-library" }],
  ...named(graders),
  collateral: {},
  graders,
  reference: "step-7.png, step-7-sort.png and step-7-item-menu.png (B-P4-11); Share on an app is fletch's rule (delta 7); a loose .html file is a file (delta 5).",
});

export default task;
