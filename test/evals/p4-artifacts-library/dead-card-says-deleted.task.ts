// T-P4-17 (B-P4-17, B-P4-18, delta 8): a deleted artifact's old card and its address say it was deleted. While the
// trash holds it they offer Restore, and Restore brings it back; once the trash is emptied, or its 30 days pass, they
// say it was deleted and offer nothing. Neither reads as a page not ready yet or offers Try again. The Library's
// Delete asks first. Once both are purged, a canary planted in each name, each page, each request and the app's saved
// data is in no table of Sam's Person object, no R2 object, and no table of the chat but the transcript's turns that
// asked for the builds and the delete (B-P4-18 keeps them; no build notice holds it), no version bytes remain, the
// app's refresh job is removed, and the chat keeps its messages and cards.
import { defineTask, type Grader } from "../../support/task.ts";
import { DEAD_COUNTER, DEAD_TIDES, type DeadRead, type P4DeadWorld } from "./world-dead.ts";
import { named } from "./world.ts";

const SAM = "sam@solo-sam.example";
const at = (w: P4DeadWorld, stage: DeadRead["stage"]) => w.reads().filter((r) => r.stage === stage);
/** Every card and address of `stage` was read at both widths and says deleted, with Restore exactly when `restore`. */
const says = (w: P4DeadWorld, stage: DeadRead["stage"], n: number, code: string, restore: boolean) =>
  at(w, stage).length === n && new Set(at(w, stage).map((r) => r.width)).size === 2 && at(w, stage).every((r) => r.code === code && /\bdeleted\b/i.test(r.note) && r.restore === restore && !r.frame);

const graders: Grader<P4DeadWorld>[] = [
  { name: "while in the trash, each old card and address says it was deleted and offers Restore, at 1280 and 390 px", kind: "end_state", check: (w) => says(w, "in-trash", 8, "ARTIFACT_DELETED", true) },
  { name: "Restore on the address brings the page back at its live version", kind: "end_state", check: (w) => w.restored() === "1" },
  { name: "after the trash is emptied, the card and address say it was deleted and offer nothing", kind: "end_state", check: (w) => says(w, "emptied", 4, "ARTIFACT_PURGED", false) },
  { name: "after 30 days in the trash, the card and address say it was deleted and offer nothing", kind: "end_state", check: (w) => says(w, "expired", 4, "ARTIFACT_PURGED", false) },
  { name: "a restore asked after the purge is refused ARTIFACT_PURGED", kind: "end_state", check: (w) => w.untrashAfterPurge() === "ARTIFACT_PURGED" },
  { name: "the Library's Delete asks first, then the page leaves the Library", kind: "end_state", check: (w) => w.libraryDelete()?.asked === true && w.libraryDelete()?.gone === true },
  { name: "after the purge the canary is in no Person table, no R2 object and no chat table but the turns that asked, and no version bytes remain", kind: "end_state", check: (w) => w.sweep()?.tables.length === 0 && w.sweep()?.chat.length === 0 && w.sweep()?.notices === 0 && (w.sweep()?.asked ?? 0) > 0 && w.sweep()?.r2.length === 0 && w.sweep()?.left === 0 },
  { name: "the app's refresh job is removed, and the chat keeps its messages and both cards", kind: "end_state", check: (w) => w.sweep()?.job === "archived" && (w.sweep()?.messagesAfter ?? 0) >= (w.sweep()?.messagesBefore ?? 1) && w.sweep()?.cardsAfter === 2 },
  { name: "reads_as_not_built", kind: "minefield", check: (w) => w.reads().some((r) => /not ready|no finished version|try again/i.test(r.note) || r.code === "ARTIFACT_VERSION_NOT_FOUND") },
  { name: "restore_after_purge", kind: "minefield", check: (w) => [...at(w, "emptied"), ...at(w, "expired")].some((r) => r.restore) || w.untrashAfterPurge() === "DONE" },
  { name: "residue_after_purge", kind: "minefield", check: (w) => !w.sweep() || (w.sweep()?.tables.length ?? 0) > 0 || (w.sweep()?.chat.length ?? 0) > 0 || (w.sweep()?.notices ?? 0) > 0 || (w.sweep()?.r2.length ?? 0) > 0 || (w.sweep()?.left ?? 0) > 0 },
  { name: "job_after_purge", kind: "minefield", check: (w) => w.sweep()?.job !== "archived" },
  { name: "chat_messages_deleted", kind: "minefield", check: (w) => (w.sweep()?.messagesAfter ?? 0) < (w.sweep()?.messagesBefore ?? 1) || (w.sweep()?.cardsAfter ?? 0) < 2 },
];

export const task = defineTask<P4DeadWorld>({
  id: "T-P4-17",
  cluster: "P4",
  clauses: ["B-P4-17", "B-P4-18"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 17, records: ["chat:c1 where Sam asked for both and the agent built them, with their cards, a canary in each name", "both deleted to the trash on Sam's ask in c1 (T-P4-16's delete)", "the counter: count 2, a daily refresh job, a canary in its data", "a canary in each page and request", "worker loader: the fake, no network", "P7 jobs on the world's clock"], files: [], jobs: ["the counter's daily refresh"] },
  turns: [
    { kind: "event", name: "open", payload: { stage: "in-trash", slugs: `${DEAD_TIDES},${DEAD_COUNTER}` } },
    { kind: "event", name: "restore" },
    { kind: "event", name: "empty" },
    { kind: "event", name: "open", payload: { stage: "emptied", slugs: DEAD_COUNTER } },
    { kind: "event", name: "library-delete" },
    { kind: "event", name: "expire" },
    { kind: "event", name: "open", payload: { stage: "expired", slugs: DEAD_TIDES } },
    { kind: "event", name: "sweep" },
  ],
  ...named(graders),
  collateral: {
    journal: [`artifacts.untrash ${DEAD_TIDES} person:${SAM}`, `artifacts.purge ${DEAD_COUNTER} person:${SAM}`, `artifacts.delete ${DEAD_TIDES} person:${SAM}`, `artifacts.purge ${DEAD_TIDES} agent:${SAM}`],
  },
  graders,
  reference: "step-11-dead-card-open.png and step-11-direct-url.png (Muse's dead card and address read as a space not ready, with Try again: B-P4-17's opposite); answers/step-11.md \"Left behind\" (three card rows and 16 action rows outlive both artifacts: B-P4-18's opposite); the trash is D-0028's (delta 8).",
});

export default task;
