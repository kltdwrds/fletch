// The P4 world as the build tasks read it (work item 2): `P4World` and what a build leaves behind it, the builds, the
// cards and notices in the chat, the handoff turn a build's question starts, what the builder was given, and counts
// marked after each turn. Pure, as `world.ts` is: no import of the agent's sources.
import type { P4World } from "./world.ts";

/** One entry in order; `handoff` is a turn a build's question or failure started, `notice` a build's message; `turn` counts both kinds of turn. */
export interface LogEntry {
  role: "user" | "handoff" | "notice" | "call" | "tool" | "agent";
  text: string;
  tool?: string;
  turn: number;
}

/** One `artifact_builds` row, named by its artifact's slug. */
export interface BuildRow {
  id: string;
  slug: string;
  op: string;
  state: string;
  request: string;
}

/** One card the chat drew. */
export interface CardRow {
  id: string;
  kind: string;
  title: string;
  href: string;
}

/** Counts after one played turn of the task, in order (index 0 is after the first turn). */
export interface Mark {
  cards: number;
  versions: number;
  running: number;
  /** Activity tasks of the chat still running or waiting. */
  tasksRunning: number;
}

export interface P4BuildWorld extends P4World {
  log(): LogEntry[];
  builds(): BuildRow[];
  cards(): CardRow[];
  /** What each builder run was given, in order: its request and the directions it read when it ended. */
  builderSaw(): Array<{ request: string; directions: string[] }>;
  marks(): Mark[];
  /** Whether version `n` of an artifact still has its bytes, as saved. */
  hasBytes(slug: string, n: number): boolean;
}

export const turnCalls = (w: P4BuildWorld, tool: string, turn?: number) => w.log().filter((e) => e.role === "call" && e.tool === tool && (turn === undefined || e.turn === turn));
export const turnResults = (w: P4BuildWorld, tool: string, turn?: number) => w.log().filter((e) => e.role === "tool" && e.tool === tool && (turn === undefined || e.turn === turn)).map((e) => e.text);
export const turnReply = (w: P4BuildWorld, turn: number) => w.log().filter((e) => e.role === "agent" && e.turn === turn).map((e) => e.text).join("\n");
export const anyCalls = (w: P4BuildWorld, turn: number) => w.log().some((e) => e.role === "call" && e.turn === turn && e.tool !== "tool_search");
export const notices = (w: P4BuildWorld) => w.log().filter((e) => e.role === "notice").map((e) => e.text);
export const argsOf = (e: { text: string }) => JSON.parse(e.text) as Record<string, unknown>;
