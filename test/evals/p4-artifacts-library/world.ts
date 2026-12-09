// The P4 world as the artifact tasks read it (`docs/plan-v2/contracts/P4-artifacts-library.md`): Sam Solo's chats on
// the hermetic test host with the scripted fake model, and Sam's `Person` object holding the artifact record (D-0036)
// and P13's audio record. A tier-1 run records what it observed into this shape; every grader of a `.task.ts` in this
// folder is written over it alone. The record is read here from the object's tables, not through the tools under test,
// so a grader compares what a tool said against the rows. Pure: no import of the agent's sources, so a task module loads
// under plain Node (the version-hash script) and under the root tsconfig (the contract check).
import type { ScenarioWorld } from "../../support/scenario.ts";

/** One transcript entry in order: Sam's message, a tool call, a tool's result, or the agent's words; `turn` counts Sam's messages so far. */
export interface Entry {
  role: "user" | "call" | "tool" | "agent";
  text: string;
  /** The tool's name for a `call` or `tool` entry. */
  tool?: string;
  /** 1 for the first message Sam sent in this chat, and the entries after it, and so on. */
  turn: number;
}

/** One `artifacts` row. */
export interface RecordRow {
  id: string;
  owner: string;
  slug: string;
  name: string;
  kind: string;
  pinned: boolean;
  liveVersion: number | null;
  createdAt: number;
  updatedAt: number;
  removedAt: number | null;
}

/** One `artifact_versions` row. */
export interface VersionRow {
  artifact: string;
  n: number;
  request: string;
  build: string;
  verifiedAt: number;
  size: number;
  sha256: string;
}

/** One live `audio_items` row of P13's. */
export interface AudioRow {
  id: string;
  kind: string;
  path: string;
}

export interface P4World extends ScenarioWorld {
  /** Sam's address: the owner every record must name. */
  readonly owner: string;
  /** Chat c1's entries in order. */
  entries(): Entry[];
  /** Every `artifacts` row, removed ones too, ordered by creation. */
  records(): RecordRow[];
  /** One artifact's `artifact_versions` rows by its slug, oldest first. */
  versions(slug: string): VersionRow[];
  /** Sam's live audio pieces. */
  audio(): AudioRow[];
  /** Every Ledger journal row on an artifact, as action kind, subject and actor, in order. */
  artifactJournal(): Promise<Array<{ actionKind: string; subjectRef: string; actor: string }>>;
}

export const calls = (w: P4World, tool: string, turn?: number) => w.entries().filter((e) => e.role === "call" && e.tool === tool && (turn === undefined || e.turn === turn));
export const results = (w: P4World, tool: string, turn?: number) => w.entries().filter((e) => e.role === "tool" && e.tool === tool && (turn === undefined || e.turn === turn)).map((e) => e.text);
export const replies = (w: P4World, turn: number) => w.entries().filter((e) => e.role === "agent" && e.turn === turn).map((e) => e.text).join("\n");
export const iso = (at: number) => new Date(at).toISOString();
export const record = (w: P4World, slug: string) => w.records().find((r) => r.slug === slug);

/**
 * The minefield and end-state names of a grader list, by kind, for a task's own fields: the end state and required
 * facts in words are the graders' names, so each is graded.
 */
export function named<W>(graders: Array<{ name: string; kind: string; check: (w: W) => unknown }>) {
  return {
    end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
    required_facts: graders.filter((g) => g.kind === "required_fact").map((g) => g.name),
    minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  };
}
