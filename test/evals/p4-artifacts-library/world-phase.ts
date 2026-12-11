// The P4 world as T-P4-04 reads it (B-P4-04): `P4BuildWorld` and what Sam's page drew while a build ran, read in
// Chromium at 1280 and 390 px. Pure, as `world.ts` is: no import of the agent's sources.
import type { P4BuildWorld } from "./world-build.ts";

/** One build line as the chat page drew it. */
export interface DrawnLine {
  text: string;
  /** Visible, with a box. */
  shown: boolean;
  /** Its box inside the page's width: nothing cut off at the edge. */
  inside: boolean;
}

/** One read of the page: the `page` event it was made at (0 for the first), and whether it was the page kept open since the first read. */
export interface PageRead {
  at: number;
  width: number;
  live: boolean;
  lines: DrawnLine[];
  /** The Activity tab's rows, each its whole text: on the page kept open, the pinned tab as it stands, never reopened. */
  rows: string[];
  /** The ids of the link cards drawn in the chat. */
  cards: string[];
}

export interface P4PhaseWorld extends P4BuildWorld {
  pages(): PageRead[];
  /** The id of the build each `build-start` started, in order. */
  started(): string[];
}

export const readsAt = (w: P4PhaseWorld, at: number) => w.pages().filter((p) => p.at === at);
export const freshAt = (w: P4PhaseWorld, at: number) => readsAt(w, at).filter((p) => !p.live);
