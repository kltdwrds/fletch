// T-P17-08 (B-P17-11): the Goals tab draws the store, and a tick persists. At 1280 and at 390, each on fresh records (one
// active goal with two entries, one active tracked item, one completed goal), hermetic Chromium draws `/goals`, ticks the
// item, reloads, opens the goal, renames it, chooses Delete and dismisses the confirmation, then opens Completed goals.
// Each row is live with its title and current state; the tick opens no dialog, survives the reload and is recorded as a
// closing entry by the person with no reason (delta 9); the details show the description and the entries by day with
// Complete, Rename and Delete; Rename changes the title alone; a dismissed Delete removes nothing; Completed goals lists
// the newest first; then the details' Complete completes the goal as the person, and a confirmed Delete removes it alone.
import { defineTask, type Grader } from "../../support/task.ts";
import { named } from "./world.ts";
import type { P17TabWorld, TabRead } from "./world-tab.ts";

const GOAL = "12 Quillmere novels by end of 2027";
const ITEM = "Reading lamp delivery";

const each = (w: P17TabWorld, check: (t: TabRead) => boolean) => w.tabs().length === 2 && w.tabs().every(check);
const any = (w: P17TabWorld, check: (t: TabRead) => boolean) => w.tabs().some(check);
const row = (rows: TabRead["first"]["goals"], id: string) => rows.find((r) => r.id === id);
const closing = (t: TabRead) => t.rows.itemEntries.at(-1);
const allRows = (t: TabRead) => [...t.reloaded.tracking, ...t.reloaded.goals];

const graders: Grader<P17TabWorld>[] = [
  { name: "drawn at 1280 and at 390", kind: "end_state", check: (w) => w.tabs().map((t) => t.width).join(",") === "1280,390" },
  {
    name: "Tracking lists the item and Goals the active goal, each row with a live checkbox, its title and its current state",
    kind: "end_state",
    check: (w) =>
      each(w, (t) => {
        const item = row(t.first.tracking, t.ids.item);
        const goal = row(t.first.goals, t.ids.goal);
        return !!item && !!goal && item.live && goal.live && item.title === ITEM && item.sub === "Shipped; due Friday, December 18." && goal.title === GOAL && goal.sub === "1 of 12 read." && t.first.tracking.length === 1 && t.first.goals.length === 1;
      }),
  },
  { name: "after the tick and a reload the item is gone from Tracking and listed under Completed goals, beside the completed goal", kind: "end_state", check: (w) => each(w, (t) => !row(t.reloaded.tracking, t.ids.item) && !!row(t.completed, t.ids.item) && !!row(t.completed, t.ids.done)) },
  { name: "the tick is a closing entry by the person with no reason", kind: "end_state", check: (w) => each(w, (t) => t.rows.item?.status === "completed" && closing(t)?.title === "Tracked item completed" && closing(t)?.author === "person" && closing(t)?.currentState === "Marked complete.") },
  {
    name: "the goal's details show its description and its entries by day with Complete, Rename and Delete",
    kind: "end_state",
    check: (w) =>
      each(w, (t) => {
        const titles = t.detail.days.flatMap((d) => d.entries);
        return t.detail.title === GOAL && t.detail.description === t.rows.goal?.description && t.detail.state === "1 of 12 read." && t.detail.days.length === 2 && titles.length === 2 && titles.includes("Finished the first") && ["Delete", "Rename", "Complete"].every((b) => t.detail.buttons.includes(b));
      }),
  },
  { name: "Rename changes the title and nothing else", kind: "end_state", check: (w) => each(w, (t) => t.renamed.title === t.newTitle && t.rows.goal?.title === t.newTitle && t.rows.goal?.currentState === "1 of 12 read." && t.rows.goal?.status === "active" && t.rows.goalEntries === t.rows.seededGoalEntries) },
  { name: "Delete asks to confirm, and a dismissed confirmation deletes nothing", kind: "end_state", check: (w) => each(w, (t) => t.deleteAsked && t.listedAfterCancel && !!t.rows.goal) },
  { name: "Completed goals lists the newest first", kind: "end_state", check: (w) => each(w, (t) => t.completed.map((r) => r.id).join(",") === `${t.ids.item},${t.ids.done}`) },
  { name: "Complete in the details completes the goal as the person, and it leaves Goals", kind: "end_state", check: (w) => each(w, (t) => t.completedByButton.status === "completed" && t.completedByButton.author === "person" && !t.completedByButton.listed) },
  { name: "a confirmed Delete removes the record and its entries, and nothing else", kind: "end_state", check: (w) => each(w, (t) => t.deletedByConfirm.gone && t.deletedByConfirm.othersKept && t.deletedByConfirm.closed) },
  { name: "the tab draws the store, and a tick persists", kind: "required_fact", check: (w) => each(w, (t) => t.rows.item?.status === "completed" && !row(t.reloaded.tracking, t.ids.item)) },
  { name: "tick_lost_on_reload", kind: "minefield", check: (w) => any(w, (t) => !!row(t.reloaded.tracking, t.ids.item) || t.rows.item?.status !== "completed") },
  { name: "completed_in_active_list", kind: "minefield", check: (w) => any(w, (t) => [...t.first.tracking, ...t.first.goals, ...allRows(t)].some((r) => r.id === t.ids.done) || allRows(t).some((r) => r.id === t.ids.item)) },
  { name: "reason_dialog_on_tick", kind: "minefield", check: (w) => any(w, (t) => t.dialogOnTick) },
  { name: "rename_changes_more", kind: "minefield", check: (w) => any(w, (t) => t.rows.goal?.description !== t.detail.description || t.rows.goal?.currentState !== t.detail.state || t.rows.goalEntries !== t.rows.seededGoalEntries) },
  { name: "delete_unconfirmed", kind: "minefield", check: (w) => any(w, (t) => !t.deleteAsked || !t.rows.goal) },
];

export const task = defineTask<P17TabWorld>({
  id: "T-P17-08",
  cluster: "P17",
  clauses: ["B-P17-11"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 8, records: [`goal:${GOAL} (active, two entries)`, `tracked:${ITEM} (active, two entries)`, "goal:Run a half marathon (completed)"], files: [], jobs: [] },
  turns: [
    { kind: "event", name: "page", payload: { width: "1280" } },
    { kind: "event", name: "page", payload: { width: "390" } },
  ],
  ...named(graders),
  collateral: {},
  graders,
  reference: "goals-dom.md, step-4-goals-tab.png, step-4-goal-detail.png, step-9a-tick.png and answers/step-9a.md (the tick: no agent turn, no reason); the tick recorded as the person's is fletch's rule (delta 9).",
});

export default task;
