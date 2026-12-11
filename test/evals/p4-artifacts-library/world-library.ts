// The P4 world as T-P4-11 reads it (B-P4-11): `P4ViewerWorld` and what Sam's Library drew in Chromium at 1280 and
// 390 px, each section's listing, each artifact's card menu, and what Share on the app said and did. Pure, as
// `world.ts` is: no import of the agent's sources. An item is named by its artifact's slug, or `file:<path>` for a file.
import type { P4ViewerWorld } from "./world-viewer.ts";

/** T-P4-11's Library: a pinned page, an app, a document, an image and a loose `.html` file. */
export const LIB_PAGE = "Tide times";
export const LIB_PAGE_SLUG = "tide-times";
export const LIB_APP = "Tide log";
export const LIB_APP_SLUG = "tide-log";
export const LIB_DOC = "notes/tides.md";
export const LIB_IMAGE = "pictures/tide-chart.svg";
export const LIB_HTML = "pages/old-tides.html";

/** One section as drawn: its Pinned, Recent and All grids, each item in order. */
export interface SectionRead {
  width: number;
  section: string;
  /** After the sort by title was chosen. */
  sorted: boolean;
  pinned: string[];
  recent: string[];
  all: string[];
  empty: boolean;
}

/** One artifact's card menu as opened: its items' words. */
export interface MenuRead {
  width: number;
  item: string;
  items: string[];
}

/** Share pressed in the app's card menu: what the menu then said, and what the page did. */
export interface ShareRead {
  width: number;
  note: string;
  code: string;
  /** Dialogs drawn after the press: a share card is one. */
  dialogs: number;
  /** Each request the page made that was not a read, after the press. */
  writes: string[];
}

export interface P4LibraryWorld extends P4ViewerWorld {
  sections(): SectionRead[];
  menus(): MenuRead[];
  shares(): ShareRead[];
}

export const listed = (r: SectionRead) => [...new Set([...r.pinned, ...r.recent, ...r.all])];
