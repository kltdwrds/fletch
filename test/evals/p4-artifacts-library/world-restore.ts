// The P4 world as T-P4-09 reads it (B-P4-09): `P4AppWorld` with how many builds ran and what the viewer showed after
// its Restore. Pure, as `world.ts` is: no import of the agent's sources.
import type { P4AppWorld } from "./world-app.ts";

/** The viewer after Restore was pressed on one of the counter's versions: the version its frame names, and the count. */
export interface RestoreRead {
  width: number;
  version: string | null;
  count: string;
}

export interface P4RestoreWorld extends P4AppWorld {
  /** Builds run since the setup ended. */
  buildsRun(): number;
  viewerRestores(): RestoreRead[];
}

export const TIDES_SLUG = "how-tides-work";
