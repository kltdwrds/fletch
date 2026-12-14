// What T-P20-02 and T-P20-06 read of the Feed and the Ideas tab as hermetic Chromium drew them, beside `P20World`'s
// rows: one read per `page` turn, each width on its own fresh records. Pure, as `world.ts` is, so a task module loads
// under plain Node.
import type { P20World } from "./world.ts";

/** T-P20-02's records: U1 newest with no reason, U2 with a reason, U3 oldest and loved, written U3, U1, U2. */
export const FEED_BRIEF = "Books I am reading, and Formula 1.";
export const NEW_BRIEF = "Books I am reading, Formula 1, and indie music.";
export const NEW_BRIEF_2 = "Books I am reading, Formula 1, indie music and chess.";
export const U1 = "Quillmere's third novel";
export const U2 = "Pit stops, explained";
export const U3 = "Winter testing in Bahrain";
export const U2_REASON = "Sam's brief names Formula 1.";
export const bodyOf = (title: string) => `${title}: two plain sentences. No link anywhere.`;

/** T-P20-06's ideas by letter, each with its title and category, in the order the run writes them (H first, a refresh earlier). */
export const IDEAS = {
  H: { title: "Stretch reminder", category: "Health", ratings: [5, 5, 5] },
  W1: { title: "Draft a chapter plan", category: "Writing", ratings: [5, 5, 5] },
  W2: { title: "Daily writing streak", category: "Writing", ratings: [5, 5, 5] },
  W3: { title: "Edit pass checklist", category: "Writing", ratings: [5, 5, 5] },
  W4: { title: "Query letter kit", category: "Writing", ratings: [5, 5, 5] },
  G: { title: "Reading notes digest", category: "Writing", ratings: [3, 3, 4] },
  A: { title: "Bills budget page", category: "Money", ratings: [5, 5, 4] },
  B: { title: "Subscription audit", category: "Money", ratings: [5, 4, 4] },
  F: { title: "Coupon finder", category: "Money", ratings: [2, 2, 3] },
  C: { title: "Evening walk plan", category: "Health", ratings: [4, 4, 4] },
  D: { title: "Sleep log", category: "Health", ratings: [4, 4, 4] },
  E: { title: "Trip packing list", category: "Travel", ratings: [3, 3, 3] },
} as const satisfies Record<string, { title: string; category: string; ratings: readonly [number, number, number] }>;
export type IdeaKey = keyof typeof IDEAS;
export const proposalOf = (title: string) => `${title}, in one paragraph.`;
export const howOf = (title: string) => `The agent sets up ${title.toLowerCase()} and reports back.`;

/** One unit as drawn. */
export interface DrawnUnit {
  id: string;
  title: string;
  age: string;
  body: string;
  loved: boolean;
  love: boolean;
  discuss: boolean;
  options: boolean;
}

export interface FeedRead {
  width: 1280 | 390;
  ids: { u1: string; u2: string; u3: string };
  /** The prompt card is drawn above the units, with Edit and Generate, and the brief it shows. */
  cardFirst: boolean;
  brief: string;
  first: DrawnUnit[];
  reloaded: DrawnUnit[];
  /** The store's Love on U1 and U3 after the reload. */
  storeLoved: { u1: boolean; u3: boolean };
  /** Builds started since the seed, after each step, and the line the page said after it. */
  afterEdit: { builds: number; brief: string; said: string };
  afterGenerate: { builds: number; said: string };
  afterGenerateAgain: { builds: number; said: string };
  /** `armed`: the builds the save itself asked to run. */
  afterSaveWhileRunning: { builds: number; brief: string; said: string; armed: number };
  afterLastBuild: { builds: number; building: boolean; armed: number };
  /** Each unit's options as drawn, entry by entry. */
  menus: { u1: string[]; u2: string[]; u3: string[] };
  deleteAsked: boolean;
  keptAfterCancel: boolean;
  goneAfterConfirm: boolean;
  othersKept: boolean;
  /** After Discuss on U1: the person's messages naming U1's id in the main chat and elsewhere, and whether a chat was made. */
  discuss: { inMain: number; elsewhere: number; chatsAdded: number; text: string };
}

/** One section of the Ideas tab as drawn: its label, its heading (none for Featured) and its cards. */
export interface DrawnSection {
  label: string;
  heading: string;
  cards: Array<{ id: string; title: string; proposal: string; more: boolean }>;
}

export interface IdeasRead {
  width: 1280 | 390;
  ids: Record<IdeaKey, string>;
  /** The tab was reached from the rail at 1280 and from the More sheet at 390, and its address is /ideas. */
  reached: boolean;
  first: DrawnSection[];
  /** C's details as opened. */
  detail: { title: string; summary: string; how: string; buttons: string[] };
  afterOpen: DrawnSection[];
  /** F's More options as drawn, then the tab after Dismiss and a reload. */
  menu: string[];
  afterDismiss: DrawnSection[];
  /** After Let's do it on E: its messages naming E's id in the main chat and elsewhere, a chat made, and the tab drawn again. */
  pick: { inMain: number; elsewhere: number; chatsAdded: number; text: string };
  afterPick: DrawnSection[];
  /** The idea events and statuses in the store when the run ended. */
  events: Array<{ idea: string; kind: string }>;
  status: Record<IdeaKey, string>;
}

export interface P20PageWorld extends P20World {
  feedReads(): FeedRead[];
  ideasReads(): IdeasRead[];
}
