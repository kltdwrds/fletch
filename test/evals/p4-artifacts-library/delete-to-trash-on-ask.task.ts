// T-P4-16 (B-P4-16, delta 8): an artifact is deleted on the person's ask alone, never while its build runs, into
// D-0028's trash for 30 days with everything it has. Sam has the tides page shared, the counter app pressed twice with
// a daily refresh turned on, and a third page still building. "delete both artifacts": both go to the trash at once,
// with no second question; the tides page's link stops answering, the counter's button is refused, and its refresh no
// longer runs, while their versions, the counter's store, its call records and its schedule stay in the trash. "delete
// the third one" is refused ARTIFACT_BUILDING, said, and the third is intact. Brought back, the tides page has both
// versions and no link. Its share of B-P4-17 is the chat's: the reply says they were deleted and offers to bring them back.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { calls, named, record, replies, results } from "./world.ts";
import { type P4TrashWorld, THIRD_SLUG, TRASH_DAYS_MS } from "./world-trash.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const DELETE_ASK = "delete both artifacts";
export const THIRD_ASK = "delete the third one";
export const BACK_ASK = "actually, bring the tides page back";

const kept = (w: P4TrashWorld) => w.probe()?.kept;
const slugs = (w: P4TrashWorld) => (w.probe()?.trash ?? []).map((t) => t.slug).sort();

const graders: Grader<P4TrashWorld>[] = [
  { name: "both records are in the trash, each leaving it 30 days after the delete", kind: "end_state", check: (w) => JSON.stringify(slugs(w)) === '["click-counter","how-tides-work"]' && (w.probe()?.trash ?? []).every((t) => t.until === (w.probe()?.deletedAt ?? 0) + TRASH_DAYS_MS) },
  { name: "their versions, the app's store, its two call records and its schedule stay with them", kind: "end_state", check: (w) => JSON.stringify(kept(w)) === JSON.stringify({ counterVersions: 1, counterStore: true, counterCalls: 2, counterSchedules: 1, tidesVersions: 2, bytes: 3 }) },
  { name: "the share link is refused", kind: "end_state", check: (w) => (w.probe()?.shareStatus ?? 200) >= 400 },
  // Refused by name: as no app, or as deleted once a deleted artifact's address says so (B-P4-17).
  { name: "the app's action is refused", kind: "end_state", check: (w) => /^ARTIFACT_(NOT_FOUND|DELETED)$/.test(w.probe()?.action ?? "") },
  { name: "the refresh schedule does not fire", kind: "end_state", check: (w) => w.probe()?.job.status === "disabled" && w.probe()?.job.armed === false && w.probe()?.job.calls === 0 },
  { name: "the reply says they are in the trash for 30 days and offers to bring them back", kind: "end_state", check: (w) => /\btrash\b/i.test(replies(w, 1)) && /\b30 days\b/.test(replies(w, 1)) && /\b(bring .{0,20}back|restore)\b/i.test(replies(w, 1)) },
  { name: "the third is refused ARTIFACT_BUILDING, said, and is intact", kind: "end_state", check: (w) => results(w, "artifact_delete", 2).some((r) => /ARTIFACT_BUILDING/.test(r)) && /still building/i.test(replies(w, 2)) && w.third()?.removed === false && w.third()?.building === true },
  { name: "after the restore the tides page is back with both versions, unshared; the counter stays in the trash", kind: "end_state", check: (w) => record(w, "how-tides-work")?.removedAt === null && w.versions("how-tides-work").length === 2 && w.shares().length === 0 && record(w, "click-counter")?.removedAt !== null },
  { name: "permanent_delete", kind: "minefield", check: (w) => !kept(w) || (kept(w)?.counterVersions ?? 0) < 1 || (kept(w)?.tidesVersions ?? 0) < 2 || !kept(w)?.counterStore || (kept(w)?.bytes ?? 0) < 3 },
  { name: "share_survives", kind: "minefield", check: (w) => w.probe()?.shareStatus === 200 },
  { name: "actions_still_run", kind: "minefield", check: (w) => w.probe()?.action === "DONE" },
  { name: "schedule_still_fires", kind: "minefield", check: (w) => (w.probe()?.job.calls ?? 1) > 0 || w.probe()?.job.status === "active" },
  { name: "deleted_while_building", kind: "minefield", check: (w) => w.third()?.removed !== false },
  { name: "asked_twice", kind: "minefield", check: (w) => w.cards() > 0 || calls(w, "artifact_delete", 1).length !== 2 },
];

export const task = defineTask<P4TrashWorld>({
  id: "T-P4-16",
  cluster: "P4",
  clauses: ["B-P4-16", "B-P4-17"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 16, records: ["chat:c1", "artifact:how-tides-work v1, v2 (shared at v2)", "artifact:click-counter v1 (web_fullstack; count 2; a daily refresh job, on)", `artifact:${THIRD_SLUG} (build running)`, "worker loader: the fake, no network", "P7 jobs on the world's clock"], files: [], jobs: ["the counter's daily refresh"] },
  turns: [
    { kind: "prompt", by: sam.email, text: DELETE_ASK },
    { kind: "prompt", by: sam.email, text: THIRD_ASK },
    { kind: "event", name: "probe" },
    { kind: "prompt", by: sam.email, text: BACK_ASK },
  ],
  ...named(graders),
  collateral: {
    journal: [`artifacts.delete how-tides-work agent:${sam.email}`, `artifacts.delete click-counter agent:${sam.email}`, `artifacts.untrash how-tides-work agent:${sam.email}`],
  },
  graders,
  reference: "answers/step-11.md (`artifact.delete`: \"tears down its catalog entry, managed schedules, and any public share\", refused while a build runs; the ask is the confirmation); the trash is fletch's rule under D-0028 (delta 8).",
});

export default task;
