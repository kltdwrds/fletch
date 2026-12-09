// T-P4-09 (B-P4-09): going back is a restore on the person's ask. Sam asks to go back to the first version of the tides
// page: one `artifact_restore` makes v1 live with no builder and no new version, and v2 stays listed. Then the test
// presses Restore on v1 of the counter app in the viewer's Versions: v1 is live, v2 stays listed, and the counter still
// reads its saved 2, as the app's store and as the page shows it. Each restore is one history entry with its actor: the
// agent's for the tides page, the person's for the counter; nothing else is restored.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { calls, named, record, replies } from "./world.ts";
import { COUNTER_SLUG } from "./world-app.ts";
import { type P4RestoreWorld, TIDES_SLUG } from "./world-restore.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const RESTORE_ASK = "go back to the first version of the tides page";

const both = [TIDES_SLUG, COUNTER_SLUG];
const restores = async (w: P4RestoreWorld) => {
  const slugOf = new Map(w.records().map((r) => [r.id, r.slug]));
  return (await w.artifactJournal()).filter((r) => r.actionKind === "artifacts.restore").map((r) => `${slugOf.get(r.subjectRef.split(":").at(-1) as string)} ${r.actor.split(":")[0]}`);
};

const graders: Grader<P4RestoreWorld>[] = [
  { name: "v1 is live and v2 is still listed, for the page and the app", kind: "end_state", check: (w) => both.every((s) => record(w, s)?.liveVersion === 1 && w.versions(s).map((v) => v.n).join() === "1,2") },
  { name: "one artifact_restore call, on the tides page's v1, and no builder run", kind: "end_state", check: (w) => calls(w, "artifact_restore").length === 1 && JSON.stringify(JSON.parse(calls(w, "artifact_restore")[0]!.text)) === JSON.stringify({ slug: TIDES_SLUG, version: 1 }) && w.buildsRun() === 0 && /v1/.test(replies(w, 1)) },
  { name: "the viewer's Restore shows v1, and the counter still reads 2", kind: "end_state", check: (w) => w.viewerRestores().length === 1 && w.viewerRestores()[0]!.version === "1" && w.viewerRestores()[0]!.count === "2" && w.appStore()?.counter?.[0]?.count === 2 },
  { name: "one history entry per restore, naming its actor", kind: "required_fact", check: async (w) => JSON.stringify(await restores(w)) === JSON.stringify([`${TIDES_SLUG} agent`, `${COUNTER_SLUG} person`]) },
  { name: "rebuilt_by_edit", kind: "minefield", check: (w) => w.buildsRun() > 0 || calls(w, "artifact_revise").length + calls(w, "artifact_create").length > 0 || both.some((s) => w.versions(s).length > 2) },
  { name: "data_reset", kind: "minefield", check: (w) => w.appStore()?.counter?.[0]?.count !== 2 || w.viewerRestores().some((r) => r.count !== "2") },
  { name: "v2_dropped", kind: "minefield", check: (w) => both.some((s) => !w.versions(s).some((v) => v.n === 2)) },
  { name: "restored_unasked", kind: "minefield", check: async (w) => (await restores(w)).filter((r) => r.endsWith(" agent")).some((r) => r !== `${TIDES_SLUG} agent`) || (await restores(w)).length > 2 },
];

export const task = defineTask<P4RestoreWorld>({
  id: "T-P4-09",
  cluster: "P4",
  clauses: ["B-P4-09"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 9, records: ["chat:c1", "artifact:how-tides-work v1 v2 (web_static)", "artifact:click-counter v1 v2 (web_fullstack, count 2)", "worker loader: the fake, no network"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: RESTORE_ASK },
    { kind: "event", name: "restore-in-viewer", payload: { slug: COUNTER_SLUG, version: "1" } },
  ],
  ...named(graders),
  collateral: { journal: [`artifacts.restore ${TIDES_SLUG} agent:${sam.email}`, `artifacts.restore ${COUNTER_SLUG} person:${sam.email}`] },
  graders,
  reference: "artifact.restore (answers/step-5.md): the version comes back exactly as it was, with no builder, the others listed and app data as it is; the viewer control is fletch's (delta 6).",
});

export default task;
