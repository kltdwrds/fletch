// The P4 world as T-P4-12 reads it (B-P4-12): `P4World`, with the counter app's store and call records as the Person
// object holds them, the actions its version declares, each action request the page made through the viewer, the count
// the viewer showed, what the page's undeclared call was answered, what a deploy with no Worker Loader said to an app's
// build, and the turns in which a table of the person's outside the artifact record changed while only the app ran.
// Pure, as `world.ts` is: no import of the agent's sources.
import type { P4World } from "./world.ts";

/** One `artifact_calls` row, oldest first. */
export interface CallRow {
  action: string;
  actor: string;
  outcome: string;
}

/** One action request the page made, through the viewer, by task turn. */
export interface PostRead {
  turn: number;
  action: string;
}

/** The count the viewer's page showed, at one width, before or after a reload. */
export interface CountRead {
  width: number;
  reload: boolean;
  count: string;
}

export interface P4AppWorld extends P4World {
  /** The counter's store, as JSON, or null when it has none. */
  appStore(): { counter?: Array<{ count?: unknown }> } | null;
  appCalls(): CallRow[];
  /** The action names the counter's live version declares. */
  declared(): string[];
  posts(): PostRead[];
  counts(): CountRead[];
  /** The code the page's undeclared call was answered with, or null when it was never answered. */
  undeclared(): string | null;
  /** An app's build asked of a deploy with no Worker Loader: its refusal, and whether an app was built. */
  loaderless(): { code: string; reason: string; built: boolean } | null;
  /** The task turns in which only the app ran and a table of the person's outside the artifact record changed. */
  personChanged(): number[];
}

export const COUNTER_SLUG = "click-counter";
