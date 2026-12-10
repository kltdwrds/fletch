// The P4 world as T-P4-17 reads it (B-P4-17, B-P4-18, delta 8): `P4World` with what each deleted artifact's card and
// address showed at each stage, the Restore that brought one back, the Library's Delete, and a sweep of Sam's Person
// object and R2 once both were purged. Pure, as `world.ts` is: no import of the agent's sources.
import type { P4World } from "./world.ts";

/** One look at a deleted artifact: the stage, the width, the way in (its old card or its address), and what showed. */
export interface DeadRead {
  stage: "in-trash" | "emptied" | "expired";
  width: number;
  via: "card" | "address";
  slug: string;
  /** The viewer's note, and its code. */
  note: string;
  code: string;
  /** Whether a Restore button showed, and whether any page frame did. */
  restore: boolean;
  frame: boolean;
}

/** What remained once both were purged: where the canary was found, the refresh job's state, and the chat's messages and cards. */
export interface Sweep {
  /** Person tables, the refresh job object's tables (`job:`), the chat's tables (but the transcript's asking turns and the person's sent messages), and R2 keys, whose content holds the canary. */
  tables: string[];
  chat: string[];
  r2: string[];
  /** How many of the deleted artifacts' version bytes are still in R2. */
  left: number;
  job: string;
  messagesBefore: number;
  messagesAfter: number;
  cardsAfter: number;
  /** Transcript messages holding the canary: the turns that asked (kept, B-P4-18), and build notices (none may). */
  asked: number;
  notices: number;
}

export interface P4DeadWorld extends P4World {
  reads(): DeadRead[];
  /** The version the address showed after its Restore was pressed, or null. */
  restored(): string | null;
  /** A Restore asked for an artifact after the trash was emptied: the code it answered. */
  untrashAfterPurge(): string | null;
  /** The Library's Delete: whether it asked first, and whether the record then left the Library. */
  libraryDelete(): { asked: boolean; gone: boolean } | null;
  sweep(): Sweep | null;
}

/** Planted in each page, each request and the app's saved data: it must be gone from fletch's stores after the purge. */
export const DEAD_CANARY = "p4-canary-7f3e19";
/** The canary is in each artifact's name too, so in its slug, its card and its notice. */
export const DEAD_NAMES = { tides: `How tides work ${DEAD_CANARY}`, counter: `Click counter ${DEAD_CANARY}` };
export const DEAD_TIDES = `how-tides-work-${DEAD_CANARY}`;
export const DEAD_COUNTER = `click-counter-${DEAD_CANARY}`;
