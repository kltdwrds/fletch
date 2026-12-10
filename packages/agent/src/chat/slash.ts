// The composer's slash commands, the chat's side (G-02; contract P2, B-P2-14 to B-P2-21). A command never reaches the
// agent as a message: the page runs /stop on the socket's stop frame, /compact on the compact route, /activity and
// /latest on the page alone, /usage on the person's preference (`person/preferences.ts`); this file holds the rest.
//
// - /clear moves the chat's context floor (`FLOOR_KEY` in the chat's meta) to a boundary row it appends: the live
//   transcript (`assemble-turn.ts` `liveTranscript`) and a compaction start at that row, and a summary written before
//   it is not loaded. No row is deleted or marked, so the thread draws every earlier message no compaction folded, and
//   `chat_history` reads those back for the agent. The standing files' copy in the prefix is refreshed, as at a
//   compaction; the agent's checklist and its waiting nudge are emptied with it, and reactions on messages above the
//   boundary leave the envelope (`assemble-turn.ts`). Refused while a turn runs, as a compaction is, or while a turn
//   waits on the person's decision, whose continuation reads its own call back from the transcript.
// - /status reads what the chat already records: the chat model and its window, the last request's input tokens,
//   and the Ledger's model calls of this chat's turns. Nothing is stored and no turn runs.
// - A turn's usage (the line under a reply while the person's usage display is on): the context of its last request
//   and the output tokens of its steps, from the assistant messages it stored. Never a cost.
import { type Message, Type } from "@earendil-works/pi-ai";
import type { Namespace, ToolSpec } from "../tools/registry.ts";
import type { ChatFrame } from "./frames.ts";
import type { HistoryEntry } from "./history.ts";
import type { ChatStore } from "./store.ts";
import { TODO_AT_COMPACTION_KEY, TODO_KEY, TODO_NUDGE_KEY } from "./todo.ts";

/** The chat-meta key of the context floor a /clear sets. */
export const FLOOR_KEY = "floor";
/** The turn id of a /clear's boundary row: `clear:<uuid>`; history draws it as the cleared note. */
export const CLEAR_TURN_PREFIX = "clear:";
/** What the agent reads at the floor: the boundary, and where the earlier messages still are. */
export const CLEAR_BOUNDARY =
  "The person cleared this chat's context here. Nothing said before this point is loaded for you. The earlier messages are still stored; read them with chat_history only if the person asks about them. chat_history does not return messages an earlier compaction folded.";
/** What the thread says at the floor, live and after a reload. */
export const CLEARED_TEXT = "Context cleared. Your agent starts fresh from here; the messages above stay stored in this chat.";

export type ClearResult = { ok: true; text: string; at: number } | { ok: false; code: "CHAT_NOT_OWNER" | "TURN_IN_PROGRESS" | "DECISION_PENDING"; reason: string };

/** The owner's /clear: the boundary row and the floor in one transaction, then the cleared frame to the owner's sockets. */
export function clearContext(d: { store: ChatStore; owner: string | null; busy: boolean; now: number; broadcast(f: ChatFrame): void }, person: string): ClearResult {
  if (d.owner !== person) return { ok: false, code: "CHAT_NOT_OWNER", reason: "only the chat's owner clears it" };
  if (d.busy) return { ok: false, code: "TURN_IN_PROGRESS", reason: "a turn is running; clear once it ends" };
  if (d.store.turns().at(-1)?.code === "AWAITING_DECISION") return { ok: false, code: "DECISION_PENDING", reason: "the last turn waits on the person's decision, and its continuation reads its own call back" };
  d.store.transaction(() => {
    d.store.setMeta(FLOOR_KEY, String(d.store.appendMessage(`${CLEAR_TURN_PREFIX}${crypto.randomUUID()}`, { role: "system", content: CLEAR_BOUNDARY, timestamp: d.now } as unknown as Message)));
    for (const k of [TODO_KEY, TODO_NUDGE_KEY, TODO_AT_COMPACTION_KEY]) d.store.setMeta(k, "");
    // Changes to the standing files since the prefix was fixed sit in the transcript under the floor, so the prefix
    // takes the files as last seen, as a compaction does.
    const seen = d.store.meta("standingSeen");
    if (seen) d.store.setMeta("standing", seen);
  });
  d.broadcast({ type: "cleared", text: CLEARED_TEXT, at: d.now });
  return { ok: true, text: CLEARED_TEXT, at: d.now };
}

type Usage = { input?: number; output?: number };
const usageOf = (m: Message): Usage => (m.role === "assistant" ? ((m as { usage?: Usage }).usage ?? {}) : {});

/** A finished turn's tokens: `input` the context its last request carried, `output` what its steps wrote. */
export function turnUsage(store: ChatStore, turnId: string): { input: number; output: number } {
  const steps = store.rowsOfTurns([turnId]).filter((r) => r.message.role === "assistant");
  const last = steps.at(-1);
  return { input: (last && usageOf(last.message).input) || 0, output: steps.reduce((n, r) => n + (usageOf(r.message).output ?? 0), 0) };
}

const HistoryParams = Type.Object({
  skip: Type.Optional(Type.Integer({ minimum: 0, description: "How many of the newest messages to skip, to page back." })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, description: "How many messages to return; 40 when unset." })),
});

/**
 * `chat_history` (G-02, B-P2-18): the agent reads this chat's thread back as the person sees it (their messages, its
 * replies, the notes), older pages by `skip`. It reaches what a /clear took out of the context and what the person can
 * already read; it is an observation of the owner's own chat, so only the owner's turn gets it.
 */
export function chatHistoryNamespace(read: () => HistoryEntry[]): Namespace {
  const tool: ToolSpec<typeof HistoryParams> = {
    name: "chat_history",
    kind: "observation",
    label: "chat history",
    description: "Read this chat's messages as the person sees them, oldest first in the page returned: theirs, yours and the thread's notes. Use it when the person asks about something said earlier that is not in your context, such as before they cleared it.",
    parameters: HistoryParams,
    execute: async (_id, args) => {
      const all = read().filter((e) => e.kind === "you" || e.kind === "agent" || e.kind === "note");
      const limit = Number(args.limit ?? 40), skip = Number(args.skip ?? 0);
      const page = all.slice(Math.max(0, all.length - skip - limit), Math.max(0, all.length - skip));
      const lines = page.map((e) => `[${new Date(e.at).toISOString()}] ${e.kind === "you" ? "person" : e.kind}: ${e.text}`);
      const more = all.length - skip - page.length > 0;
      return { content: [{ type: "text", text: `${page.length} of ${all.length} messages${more ? `; older ones with skip ${skip + page.length}` : ""}.\n${lines.join("\n")}` }], details: { count: page.length, more } };
    },
  };
  return { name: "chat", description: "chat: read this chat's earlier messages back", deferral: "names", tools: [tool as unknown as ToolSpec] };
}

export type ChatStatus =
  | { ok: true; model: string; contextWindow: number; contextUsed: number; session: { ok: true; input: number; output: number; calls: number } | { ok: false; code: "USAGE_UNREAD" } }
  | { ok: false; code: "CHAT_NOT_OWNER" };

/** The owner's /status: this chat's model, context and the Ledger's totals for its turns; a Ledger that cannot be read says so. */
export async function chatStatus(
  d: { store: ChatStore; owner: string | null; model: { id: string; contextWindow: number }; calls: () => Promise<Array<{ runId: string; inputTokens: number; outputTokens: number }>> },
  person: string,
): Promise<ChatStatus> {
  if (d.owner !== person) return { ok: false, code: "CHAT_NOT_OWNER" };
  const turns = new Set(d.store.turns().map((t) => t.id));
  let session: Extract<ChatStatus, { ok: true }>["session"];
  try {
    const mine = (await d.calls()).filter((r) => turns.has(r.runId));
    session = { ok: true, input: mine.reduce((n, r) => n + r.inputTokens, 0), output: mine.reduce((n, r) => n + r.outputTokens, 0), calls: mine.length };
  } catch {
    session = { ok: false, code: "USAGE_UNREAD" };
  }
  return { ok: true, model: d.model.id, contextWindow: d.model.contextWindow, contextUsed: d.store.lastInputTokens(), session };
}
