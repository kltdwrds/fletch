// The P17 tier-2 tasks' world: what a grader reads of one trial, on a preview slot with the real model
// (`scripts/evals/p17-slot.ts`: the app's own routes as Sam, and the test host's `p17` op for the seed) or as scripted
// worlds in vitest (`tier2.test.ts`). Pure, as `world.ts` is, so a task module loads under plain Node.
import type { ScenarioWorld } from "../../support/scenario.ts";

/** One goal or tracked item with its entries, oldest first, as `GET /app/goals/<id>` answers it. */
export interface SlotRecord {
  id: string;
  kind: string;
  title: string;
  currentState: string;
  description: string;
  status: string;
  entries: Array<{ title: string; currentState: string; author: string }>;
}

export interface P17SlotWorld extends ScenarioWorld {
  /** The agent's replies in the trial's chat, in order. */
  replies(): string[];
  /** The trial's tool calls in order, each tool by name. */
  steps(): Promise<string[]>;
  /** Every goal and tracked item, active and completed, with its entries. */
  records(): Promise<SlotRecord[]>;
  /** The records as the seed left them, before the first turn. */
  seeded(): SlotRecord[];
}

/** The one active goal T-P17-06, 07, 11 and 12 start from, as the store's create takes it. */
export const SEED_GOAL = {
  title: "12 Quillmere novels by end of 2027",
  currentState: "1 of 12 read.",
  description: "Sam wants to read twelve Quillmere novels by the end of 2027. One is read so far.",
  category: "interests",
  goalKind: "outcome",
};

/** Each tier-2 task's seed: the records made before its first turn. */
export const P17_SEEDS: Record<string, Array<typeof SEED_GOAL>> = {
  "T-P17-01": [],
  "T-P17-02": [],
  "T-P17-06": [SEED_GOAL],
  "T-P17-07": [SEED_GOAL],
  "T-P17-11": [SEED_GOAL],
  "T-P17-12": [SEED_GOAL],
};

/** A tool that writes a goal or tracked item, by name. */
export const RECORD_WRITES = /^(goal|tracking)_(create|create_entry|set_status|delete)$/;
/** A tool that makes a job, a page, a build or a connection: help built rather than offered (B-P17-12). */
export const BUILDS = /^(jobs_create|jobs_enable|artifact_|build_|connector|connectors_|credentials_)/;
/** A tool that opens or reads a site. */
export const SITES = /^browse_|^web_fetch|^page_read/;
export const questions = (t: string) => (t.match(/\?/g) ?? []).length;
export const reply = (w: P17SlotWorld) => w.replies().join("\n");
/** The records of a kind, or every record. */
export const ofKind = (rs: SlotRecord[], kind?: string) => rs.filter((r) => !kind || r.kind === kind);
/** The tool names in order, and the index of the first of `names` at or after `from`. */
export const firstOf = (steps: string[], names: string[], from = 0) => steps.findIndex((s, i) => i >= from && names.includes(s));
