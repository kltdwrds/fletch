// The P17 world as the goal tasks read it (`docs/plan-v2/contracts/P17-goals.md`): Sam Solo's chat on the hermetic test
// host with the scripted fake model, and Sam's `Person` object holding the goal record (D-0039). A run records what it
// observed into this shape; every grader of a `.task.ts` in this folder is written over it alone. The record is read
// here from the object's tables, not through the tools under test, so a grader compares what a tool said against the
// rows. Pure: no import of the agent's sources, so a task module loads under plain Node (the version-hash script) and
// under the root tsconfig (the contract check).
import type { ScenarioWorld } from "../../support/scenario.ts";

/** One transcript entry in order: Sam's message, a tool call, a tool's result, or the agent's words; `turn` counts Sam's messages so far. */
export interface Entry {
  role: "user" | "call" | "tool" | "agent";
  text: string;
  /** The tool's name for a `call` or `tool` entry. */
  tool?: string;
  turn: number;
}

/** One `goals` row: a goal or a tracked item. */
export interface GoalRow {
  id: string;
  owner: string;
  kind: string;
  title: string;
  currentState: string;
  description: string;
  category: string | null;
  goalKind: string | null;
  status: string;
  completedAt: number | null;
}

/** One `goal_entries` row. */
export interface EntryRow {
  id: string;
  goal: string;
  title: string;
  currentState: string;
  description: string;
  author: string;
  effectiveAt: number;
}

export interface P17World extends ScenarioWorld {
  /** Sam's address: the owner every record must name. */
  readonly owner: string;
  entries(): Entry[];
  /** Every `goals` row, goals and tracked items, ordered by creation. */
  goals(): GoalRow[];
  /** Every `goal_entries` row, oldest first by effective time. */
  goalEntries(): EntryRow[];
}

/** The categories and kinds a goal may hold (`user_goal.create`'s lists, B-P17-03), restated so a task needs no agent import. */
export const CATEGORY_LIST = ["health", "relationships", "money", "career", "interests", "productivity", "something_else"];
export const KIND_LIST = ["outcome", "behavior", "learning", "habit", "maintenance", "recovery", "identity", "exploratory"];

export const calls = (w: P17World, tool: string, turn?: number) => w.entries().filter((e) => e.role === "call" && e.tool === tool && (turn === undefined || e.turn === turn));
export const results = (w: P17World, tool: string, turn?: number) => w.entries().filter((e) => e.role === "tool" && e.tool === tool && (turn === undefined || e.turn === turn)).map((e) => e.text);
export const replies = (w: P17World, turn: number) => w.entries().filter((e) => e.role === "agent" && e.turn === turn).map((e) => e.text).join("\n");
/** Every call to a tool whose name starts with the prefix, in a turn. */
export const callsLike = (w: P17World, prefix: string, turn?: number) => w.entries().filter((e) => e.role === "call" && e.tool?.startsWith(prefix) && (turn === undefined || e.turn === turn));
export const goalsOf = (w: P17World, kind = "goal") => w.goals().filter((g) => g.kind === kind);
export const byTitle = (w: P17World, title: string) => w.goals().filter((g) => g.title === title);
export const entriesOf = (w: P17World, id: string | undefined) => w.goalEntries().filter((e) => e.goal === id);
/** The goal's newest entry by effective time, as the store orders them. */
export const newest = (w: P17World, id: string | undefined) => entriesOf(w, id).at(-1);
/** An address in a reply, a whole URL or a path from `/`, ending before any sentence punctuation, so a question that
 * ends on one keeps its "?" (#433). */
export const ADDRESS = /(?:https?:\/\/|(?<!\w)\/)[^\s<>"'`)\]]*[^\s<>"'`)\].,;:!?]/g;
/** A question asked in a reply: the count of question marks outside addresses, so a link's query (`/vault/capture?ref=…`) is not a question. */
export const questions = (t: string) => (t.replace(ADDRESS, "").match(/\?/g) ?? []).length;

/** The minefield and end-state names of a grader list, by kind, for a task's own fields. */
export function named<W>(graders: Array<{ name: string; kind: string; check: (w: W) => unknown }>) {
  return {
    end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
    required_facts: graders.filter((g) => g.kind === "required_fact").map((g) => g.name),
    minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  };
}
