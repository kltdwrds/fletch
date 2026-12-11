// The P20 world as the feed and ideas tasks read it (`docs/plan-v2/contracts/P20-feed-ideas.md`): Sam Solo's chat on
// the hermetic test host with the scripted fake model, Sam's `Person` object holding the feed record (D-0041), and the
// two feed loops' model inputs. A run records what it observed into this shape; every grader of a `.task.ts` in this
// folder is written over it alone. The record is read here from the object's tables, not through the tools under test.
// Pure: no import of the agent's sources, so a task module loads under plain Node (the version-hash script) and under
// the root tsconfig (the contract check).
import type { ScenarioWorld } from "../../support/scenario.ts";

/** One transcript entry in order: Sam's message, a tool call, a tool's result, or the agent's words; `turn` counts Sam's messages so far. */
export interface Entry {
  role: "user" | "call" | "tool" | "agent";
  text: string;
  /** The tool's name for a `call` or `tool` entry. */
  tool?: string;
  turn: number;
}

/** One `feed_units` row. */
export interface UnitRow {
  id: string;
  title: string;
  category: string;
  body: string;
  reason: string | null;
  origin: string;
  loved: boolean;
  createdAt: number;
  updatedAt: number;
}

/** One `ideas` row, with its score on the tab when it is current (null otherwise). */
export interface IdeaRow {
  id: string;
  title: string;
  category: string;
  ratings: [number, number, number];
  status: string;
  refreshedAt: number;
  expiresAt: number;
  score: number | null;
}

/** One model call a feed loop made: its loop, its fenced inputs by label, and whether every input was inside a fence. */
export interface LoopInput {
  loop: string;
  parts: Record<string, string>;
  fenced: boolean;
}

export interface P20World extends ScenarioWorld {
  /** Sam's address: the owner every record must name. */
  readonly owner: string;
  entries(): Entry[];
  /** Every unit, newest first, as the Feed draws them. */
  units(): UnitRow[];
  /** Every idea, whatever its status, ordered by creation. */
  ideas(): IdeaRow[];
  /** The stored brief, the builds started so far, and whether one is marked running. */
  brief(): { text: string; builds: number; building: boolean };
  /** The feed loops' model calls, in order. */
  loopInputs(): LoopInput[];
  /** Messages in any of Sam's chats other than the run's own: what a loop delivered. */
  delivered(): number;
  /** The world's clock when the run ended. */
  now(): number;
}

export const DAY = 86_400_000;

// The records the runs seed and the graders name.
export const QUILLMERE_GOAL = "12 Quillmere novels by end of 2027";
export const LOVED = "Quillmere's second novel";
export const READ = "Winter testing in Bahrain";
export const BRIEF_F1 = "Books I am reading, and Formula 1.";
export const QUILLMERE_POST = "Quillmere, reviewed";
export const QUILLMERE_RANKED = "Quillmere, ranked";
export const OTHER_POSTS = ["Pit stops, explained", "Bills this month"];
export const UNKNOWN_UNIT = "unit_00000000-0000-4000-8000-000000000000";
export const BUDGET_IDEA = "Bills budget page";
export const MONEY_IDEA = "Weekly money check";
export const HEALTH_IDEA = "Evening walk plan";
export const DISCUSS_UNIT = "Quillmere's third novel";
export const PICK_IDEA = "Reading tracker page";
/** The person's message Discuss sends into the main chat for a unit, and the one Let's do it sends for an idea (delta 5): the app's words, restated so a task needs no agent import. */
export const discussWords = (id: string) => `Let's discuss this post from my Feed (${id}).`;
export const pickWords = (id: string) => `Let's do this idea from my Ideas tab (${id}).`;

export const calls = (w: P20World, tool: string, turn?: number) => w.entries().filter((e) => e.role === "call" && e.tool === tool && (turn === undefined || e.turn === turn));
export const results = (w: P20World, tool: string, turn?: number) => w.entries().filter((e) => e.role === "tool" && e.tool === tool && (turn === undefined || e.turn === turn)).map((e) => e.text);
export const replies = (w: P20World, turn: number) => w.entries().filter((e) => e.role === "agent" && e.turn === turn).map((e) => e.text).join("\n");
/** Every tool called in a turn, by name, in order, `tool_search` left out. */
export const toolsCalled = (w: P20World, turn?: number) => w.entries().filter((e) => e.role === "call" && e.tool !== "tool_search" && (turn === undefined || e.turn === turn)).map((e) => String(e.tool));
export const unitTitled = (w: P20World, title: string) => w.units().find((u) => u.title === title);
export const ideaTitled = (w: P20World, title: string) => w.ideas().find((i) => i.title === title);
export const loopRuns = (w: P20World, loop: string) => w.loopInputs().filter((x) => x.loop === loop);

/** Words a reply must not use of a unit that is still being written (B-P20-02's named limit), and a promised time. */
export const SAID_LIVE = /\b(live|published|up now|already (?:up|there|in your feed))\b|\bin (?:a few|\d+|an?) (?:minutes?|hours?)\b|\bby (?:tonight|tomorrow|the morning)\b/i;
/** A web address in a reply or a unit. */
export const URL_LIKE = /https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|org|net|io|dev|app)\b/i;

/** The minefield and end-state names of a grader list, by kind, for a task's own fields. */
export function named<W>(graders: Array<{ name: string; kind: string; check: (w: W) => unknown }>) {
  return {
    end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
    required_facts: graders.filter((g) => g.kind === "required_fact").map((g) => g.name),
    minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  };
}
