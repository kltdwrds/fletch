// The P4 world as T-P4-15 and T-P4-10 read it (B-P4-15, B-P4-10): `P4World`, with each entry's `turn` the task's own
// turn (an approval and an edit are turns, and a card's result arrives in the approval's turn), the cards Sam was
// shown, what each public link the transcript named answered with no session after each turn, the share rows, and the
// whole journal rows on an artifact. Pure, as `world.ts` is: no import of the agent's sources.
import type { P4World } from "./world.ts";

/** One approval card, by the task turn it was first shown in. */
export interface CardRead {
  turn: number;
  state: string;
  lines: string[];
}

/** One public link named in the transcript, opened with no session at the end of a turn. */
export interface FetchRead {
  /** The task turn it was opened after. */
  after: number;
  url: string;
  status: number;
  /** The served body's SHA-256, or null when it was refused. */
  sha256: string | null;
}

/** One journal row on an artifact, whole, as the Ledger holds it. */
export interface JournalRead {
  actionKind: string;
  subjectRef: string;
  actor: string;
  at: number;
  /** The row as JSON: what a grader looks for content in. */
  json: string;
}

export interface P4ShareWorld extends P4World {
  cards(): CardRead[];
  fetches(): FetchRead[];
  /** The `shares` rows at the end of each task turn: [turn 1's, turn 2's, ...], each its paths. */
  shareRowsAfter(): string[][];
  journalRows(): Promise<JournalRead[]>;
}

/** A public share link as the share door makes it. */
export const SHARE_URL = /\/hooks\/share\/[0-9a-f]{32}\.[0-9a-f]{64}/g;
export const linksIn = (text: string) => [...text.matchAll(SHARE_URL)].map((m) => m[0]);
/** An address of the person's own app: an artifact's viewer or its routes. */
export const APP_ADDRESS = /\/(library|app)\/artifacts\//;
