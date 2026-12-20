// The page world the P21 tier-1 tasks read (chat core): Sam's chat page in Chromium as she sees it, over her real Chat,
// her real attachments route and the scripted fake model (`harness-browser.ts`). Pure, so a task module loads under
// plain Node and the root tsconfig.
//
// Turns: a `prompt` is Sam's words typed in the composer and Enter pressed, with whatever is staged. Events: `attach`
// (payload `file`, one of FILES) chooses a file in the composer's picker; `remove` (payload `file`) presses its chip's
// Remove; `hold` makes the next uploads wait, `release` lets them through; `reload` reloads the page and waits for the
// thread; `look` (payload `as`) keeps the page's reading under that label, as every turn keeps it under its own index.
import type { ScenarioWorld } from "../../support/scenario.ts";

/** The files a task can choose, by name: the bytes and type the harness gives the picker. */
export const FILES = {
  "trail-map.png": { mime: "image/png" },
  "packing-notes.txt": { mime: "text/plain" },
  "setup.exe": { mime: "application/x-msdownload" },
  "garden-bed.png": { mime: "image/png" },
  "seed-list.txt": { mime: "text/plain" },
} as const;
export type FileName = keyof typeof FILES;

/** One attachment item above a person's words, as drawn. */
export interface Item {
  /** An image drawn as itself (an `img`). */
  image: boolean;
  /** The image's alt, or the file's name as written. */
  name: string;
  /** The file's kind as written under its name; empty for an image. */
  kind: string;
  /** `aria-busy` on the item, and a spinner named "Uploading" over it. */
  busy: boolean;
  spinner: boolean;
}

/** A person's message as drawn in the thread. */
export interface You {
  /** The words in their bubble, as a person reads them. */
  words: string;
  items: Item[];
  /** Every item sits above the bubble in the message. */
  above: boolean;
  /** Drawn faint, not yet stored by the chat. */
  pending: boolean;
}

/** An agent reply as drawn: the elements in its bubble by tag, its words, and its links' addresses. */
export interface Agent {
  tags: string[];
  /** `li` counts per list, in order, with the list's tag: `ol:3`, `ul:2`. */
  lists: string[];
  words: string;
  links: string[];
}

/** A file staged in the composer, as its chip draws it. */
export interface Chip {
  /** The chip's words, its Remove control aside. */
  said: string;
  /** An image preview drawn from the page's own copy (a `blob:` address). */
  preview: boolean;
  /** A control named Remove. */
  remove: boolean;
  /** The code a refusal keeps on the chip (`data-code`); empty when none. */
  code: string;
}

/** What the page shows at one moment, and what has left it so far. */
export interface Look {
  you: You[];
  agent: Agent[];
  chips: Chip[];
  /** The words in the composer, and whether it takes input. */
  composer: string;
  composerEnabled: boolean;
  /** The files the page has posted to `/app/attachments`, by name, in order. */
  uploads: string[];
  /** The `send` frames the page has sent the chat, in order: their words and the attachment ids each carried. */
  sends: Array<{ text: string; attachments: unknown[] }>;
  /** A script the reply's markup would run, if it ran: set by the reply's own handler. */
  ran: boolean;
}

export interface P21PageWorld extends ScenarioWorld {
  /** The page's reading after turn `n` (from 1), or under a `look` event's label. */
  look(at: number | string): Look | null;
  /** The page as it is at the end. */
  last(): Look;
  /** The chat's stored messages as the model is given them, the person's in order. */
  stored(): string[];
  /** Each person message the model was sent, newest last. */
  modelSaw(): string[];
  /** Sam's attachment rows as stored, by id and name. */
  attachments(): Array<{ id: string; name: string }>;
}
