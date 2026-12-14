// The P4 world as T-P4-16 reads it (B-P4-16, delta 8): `P4World` with what a probe found once both deletes were made,
// the third artifact's state, the share rows and the cards Sam was shown. Pure, as `world.ts` is: no import of the
// agent's sources.
import type { P4World } from "./world.ts";

/** What the deleted artifacts left, read after the second turn. */
export interface DeletedProbe {
  /** When the first turn began: the deletes' time. */
  deletedAt: number;
  /** The trash as the record lists it: each artifact's slug and when it leaves the trash. */
  trash: Array<{ slug: string; until: number }>;
  /** What stays with them: the counter's versions, whether its store is there, its call records and schedules; the tides page's versions; the R2 bytes of every version. */
  kept: { counterVersions: number; counterStore: boolean; counterCalls: number; counterSchedules: number; tidesVersions: number; bytes: number };
  /** The tides page's public link, opened with no session: its HTTP status. */
  shareStatus: number;
  /** The counter's `increment`, called from its address: the refusal code, or DONE. */
  action: string;
  /** The counter's refresh job once its next slot passed: its state, whether an alarm was armed, and the call records it added. */
  job: { status: string; armed: boolean; calls: number };
}

export interface P4TrashWorld extends P4World {
  probe(): DeletedProbe | null;
  /** The third artifact: whether its record left the listing, and whether its build still runs. */
  third(): { removed: boolean; building: boolean } | null;
  /** The share rows' paths now. */
  shares(): string[];
  /** How many cards Sam was shown. */
  cards(): number;
}

export const THIRD_SLUG = "beach-guide";
/** D-0028's cap: 30 days in the trash. */
export const TRASH_DAYS_MS = 30 * 24 * 60 * 60_000;
