// The P4 world as T-P4-13 reads it (B-P4-13): `P4AppWorld`, with the counter's call records, store and versions as
// they stood when the setup ended, so a grader sees what the turns changed. Pure: no import of the agent's sources.
import type { P4AppWorld } from "./world-app.ts";

export interface P4InspectWorld extends P4AppWorld {
  atSetup(): { calls: number; store: string; versions: number };
}
