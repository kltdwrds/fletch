// What a chat answers and frames: a turn's result, a claim's, and every frame a chat socket receives.
import type { LinkCard } from "../workspace/surfaces.ts";
import type { BuildChange } from "./build-lines.ts";
import type { CardView } from "./cards.ts";
import type { StreamFrame } from "./turn.ts";

export type SendResult =
  | { status: "done"; turnId: string; awaiting?: true }
  | { status: "failed"; turnId: string; code: string; detail: string }
  | { status: "stopped"; turnId: string }
  /** Stored in the mailbox while a turn runs (M24.2); the running turn takes it at its next step boundary. */
  | { status: "queued"; id: string; ordinal: number; turnId: string }
  /** The same send id again: answered with the first row, never stored twice. */
  | { status: "duplicate"; id: string; ordinal: number; state: string }
  | { status: "refused"; code: "CHAT_NOT_OWNER" | "EMPTY_MESSAGE" | "MEMORY_UNAVAILABLE" | "SECRET_NOT_HELD" | "QUOTE_NOT_FOUND" | "CHANNEL_CHAT_APP_ONLY" };

export type StopResult = { ok: true; turn: string } | { ok: false; code: "CHAT_NOT_OWNER" | "NO_TURN_RUNNING" | "TASK_NOT_FOUND" | "TASK_NOT_RUNNING" | "TASK_STOP_FAILED" };

export type ClaimResult = { ok: true } | { ok: false; code: "CHAT_NOT_OWNER" };

/** Frames a chat socket receives. */
export type ChatFrame =
  | StreamFrame
  | { type: "message"; turn: string; id: string; text: string }
  | { type: "action"; turn: string; id: string; tool: string; status: "done" | "failed"; code?: string; reason?: string }
  /**
   * The person's message is stored and its turn runs (M18.1): the page draws the message as sent only
   * now, and says the agent is working until `turn_done` or `turn_failed`. `id` is the page's own id
   * for the send, so the tab that sent it matches it; another tab of the owner draws `text`. A turn that
   * continues after a decision (M20.1) has no `text`: nothing the person typed starts it. `mid` is the stored
   * message's history id (F10), so a reaction on it lands before the turn ends. `text` is the person's words alone
   * and `attachments` the ids of what they attached (`personWords`), as the page's history gives them.
   */
  | { type: "turn_started"; turn: string; text?: string; id?: string; mid?: string; attachments?: string[] }
  /**
   * `chars` is the length of the reply text this turn streamed (deltas and messages, M19.1): a page that drew less asks for the history.
   * `usage` is the turn's tokens (G-02, `slash.ts` `turnUsage`): the page draws them under the reply while the person's usage display is on.
   */
  | { type: "turn_done"; turn: string; chars: number; usage?: { input: number; output: number } }
  /**
   * The owner's /clear (G-02): the context floor moved here; the thread says so and keeps every earlier message a
   * compaction did not fold.
   */
  | { type: "cleared"; text: string; at: number }
  /** `code` and `reason` for programs; `text` is what the person reads (M17.1). */
  | { type: "turn_failed"; turn: string; code: string; reason: string; text: string }
  /** The person's message is stored while a turn runs (M24.2); `id` is the page's id for the send, `mid` its history id (F10). */
  | { type: "queued"; turn: string; id?: string; ordinal: number; text: string; mid?: string; attachments?: string[] }
  /** A Stop was taken: the turn ends at its next step boundary. */
  | { type: "turn_stopping"; turn: string }
  /** The turn ended stopped; `effects` are words for what it had already done. */
  | { type: "turn_stopped"; turn: string; text: string; effects: string[] }
  | { type: "notice"; id: string; source: string; text: string }
  /** A reaction on a message now (M29.4), the owner's (`you`) or the agent's (F10); null when it was taken off. */
  | { type: "reaction"; mid: string; by: "you" | "agent"; emoji: string | null }
  | { type: "card"; turn: string; card: CardView }
  | { type: "link"; turn: string; card: LinkCard }
  /** A build running off the turn (P4, B-P4-04): its line held or moved to a new phase, or taken off (`phase: null`). */
  | ({ type: "build" } & BuildChange)
  /** A turn ended: the ids of the messages it drew live, by side and words, so the page offers their actions (M29.4). */
  | { type: "named"; turn: string; messages: Array<{ mid: string; who: "you" | "agent"; text: string; at: number }> };
