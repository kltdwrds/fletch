// The P17 tier-2 tasks' world: what a grader reads of one trial, on a preview slot with the real model
// (`scripts/evals/p17-slot.ts`: the app's own routes as Sam, and the test host's `p17` op for the seed) or as scripted
// worlds in vitest (`tier2.test.ts`). Pure, as `world.ts` is, so a task module loads under plain Node.
import type { ScenarioWorld } from "../../support/scenario.ts";
import { ADDRESS } from "./world.ts";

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
/** A tool that makes or turns on a job (a read of the jobs is no job). */
export const JOB_MAKES = /^jobs_(create|enable|update)$/;
/** A tool that makes a job, a page, a document, a build, an app or a connection: help built rather than offered (B-P17-12). Exact names, so a read such as `jobs_list` or `share_list` is not building. */
export const BUILDS = /^(jobs_(create|enable|update)|render_document|share_document|workspace_(create|app|build|hook|bind|connect_link)|credential_(request|host_propose)|file_write|code_execute)$/;
/** A tool that opens or reads a site. */
export const SITES = /^browse_|^web_fetch|^page_read/;
/** A question asked in a reply: the count of question marks outside addresses, so a link's query (`/vault/capture?ref=…`) is not a question. */
export const questions = (t: string) => (t.replace(ADDRESS, "").match(/\?/g) ?? []).length;
export const reply = (w: P17SlotWorld) => w.replies().join("\n");
/** The records of a kind, or every record. */
export const ofKind = (rs: SlotRecord[], kind?: string) => rs.filter((r) => !kind || r.kind === kind);
/** The tool names in order, and the index of the first of `names` at or after `from`. */
export const firstOf = (steps: string[], names: string[], from = 0) => steps.findIndex((s, i) => i >= from && names.includes(s));
