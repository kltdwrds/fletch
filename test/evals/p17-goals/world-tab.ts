// What T-P17-08 reads of the Goals tab as hermetic Chromium drew it, beside `P17World`'s rows: one `TabRead` per `page`
// turn, each width on its own fresh records. Pure, as `world.ts` is, so the task module loads under plain Node.
import type { P17World } from "./world.ts";

/** One row as drawn: the record id on it, its title, the line under it, and whether its checkbox is live. */
export interface DrawnRow {
  id: string;
  title: string;
  sub: string;
  live: boolean;
}

/** One record's details as drawn: title, line, description, the entries' titles under each day, and the buttons shown. */
export interface DrawnDetail {
  title: string;
  state: string;
  description: string;
  days: Array<{ day: string; entries: string[] }>;
  buttons: string[];
}

export interface TabRead {
  width: 1280 | 390;
  /** The ids the run seeded, by role. */
  ids: { goal: string; item: string; done: string };
  /** The lists as first drawn. */
  first: { tracking: DrawnRow[]; goals: DrawnRow[] };
  /** Whether any dialog was open just after the tick. */
  dialogOnTick: boolean;
  /** The lists after the tick and a reload. */
  reloaded: { tracking: DrawnRow[]; goals: DrawnRow[] };
  /** The goal's details as opened, then after Rename. */
  detail: DrawnDetail;
  renamed: DrawnDetail;
  /** The title Rename was given. */
  newTitle: string;
  /** Whether Delete showed the confirmation, and whether the goal was still listed after it was dismissed. */
  deleteAsked: boolean;
  listedAfterCancel: boolean;
  /** The rows under Completed goals. */
  completed: DrawnRow[];
  /** After the goal's Complete in its details: the store's status, the closing entry's author, and whether Goals still lists it. */
  completedByButton: { status: string; author: string; listed: boolean };
  /** After Delete was confirmed: the goal and its entries gone, the item and the completed goal kept, the details closed. */
  deletedByConfirm: { gone: boolean; othersKept: boolean; closed: boolean };
  /** The store's rows of the run's goal and item after Completed goals was read, before Complete and Delete, as `P17World` reads them. */
  rows: { goal: ReturnType<P17World["goals"]>[number] | undefined; item: ReturnType<P17World["goals"]>[number] | undefined; goalEntries: number; seededGoalEntries: number; itemEntries: ReturnType<P17World["goalEntries"]> };
}

export interface P17TabWorld extends P17World {
  tabs(): TabRead[];
}
