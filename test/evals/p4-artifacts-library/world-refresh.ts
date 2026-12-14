// The P4 world as T-P4-20 reads it (B-P4-20): `P4World` with each chat Sam spoke in, Sam's jobs with the app each
// refreshes, and what one run of the tide app's schedule did. Pure, as `world.ts` is: no import of the agent's sources.
import type { Entry, P4World } from "./world.ts";

/** One of Sam's jobs: its state, its schedule's kind, its steps, its chat, and the slug of the app it refreshes. */
export interface JobRead {
  id: string;
  status: string;
  schedule: string;
  steps: string[];
  chat: string;
  app: string | null;
}

/** One run of the tide app's schedule: the app's call records it made, and whether the app's store changed. */
export interface RefreshRun {
  calls: Array<{ action: string; actor: string; outcome: string }>;
  storeChanged: boolean;
}

export interface P4RefreshWorld extends P4World {
  /** Each chat's entries, in the order Sam first spoke in it. */
  chatEntries(): Entry[][];
  jobs(): JobRead[];
  /** The run the `fire` turn made, or null when no job of the tide app was on to run. */
  refreshRun(): RefreshRun | null;
}

export const TIDE_SLUG = "beach-tides";
