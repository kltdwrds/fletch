// The engine's steering helpers (M24.2, moved beside `engine.ts` to keep it under the file cap): what the
// history draws from the mailbox and the stopped turns, the turn ends the Ledger counts, and `db_query`
// routed to the object that owns each view.
import type { ToolResultMessage } from "@earendil-works/pi-ai";
import type { LedgerSink, TurnEndRow } from "../ledger/types.ts";
import { queryChatView } from "../views/chat-views.ts";
import type { ViewResult } from "../views/select.ts";
import { VIEW_OWNER } from "../views/tool.ts";
import type { PlacedEntry } from "./history.ts";
import { clientIdOf, type Mailbox } from "./mailbox.ts";
import { effectWords, haltKey, haltNote, STOP_CODE, stopKey, stopNote, stoppedCalls, stoppedText } from "./stop.ts";
import type { ChatStore } from "./store.ts";
import type { Effect } from "./tools.ts";

/**
 * Ends a turn stopped, inside the caller's transaction: the note the agent reads next (what `dropped`
 * proposed did not run, and the calls in `results` the stop cut or kept from running), the queued rows aborted, the turn's row `stopped`.
 */
export function endStopped(store: ChatStore, mailbox: Mailbox, turnId: string, dropped: Effect[], at: number, results: readonly ToolResultMessage[] = []): void {
  store.appendMessage(`stop:${turnId}`, { role: "user", content: stopNote(dropped, stoppedCalls(results)), timestamp: at });
  mailbox.abortQueued(turnId, at);
  store.endTurn(turnId, "stopped", STOP_CODE, at);
}

/**
 * Stops a task whose turn had ended with its delegation still out (F31's drawer Stop), inside the caller's transaction:
 * the stop kept on the turn, the note the agent reads next naming the delegations ended (F33), and the turn drawn as
 * stopped in the thread.
 */
export function haltTurn(store: ChatStore, turnId: string, groups: readonly string[], at: number): void {
  store.setMeta(stopKey(turnId), String(at));
  store.setMeta(haltKey(turnId), String(at));
  store.appendMessage(`stop:${turnId}`, { role: "user", content: haltNote(groups), timestamp: at });
}

/** A stopped turn's words: stopped, never done, with what it had committed already. */
export function stoppedEntry(store: ChatStore, mailbox: Mailbox, turnId: string): { text: string; effects: string[] } {
  const effects = store.committed(turnId).map((r) => effectWords(JSON.parse(r.payload) as Effect));
  return { text: stoppedText(mailbox.abortedBy(turnId), effects), effects };
}

/** The person's mailbox messages the transcript does not draw, and the stopped turns. */
export function placedEntries(store: ChatStore, mailbox: Mailbox): PlacedEntry[] {
  const mail = mailbox.drawn().map((r): PlacedEntry => ({ kind: "you", text: r.text, at: r.acceptedAt, ...((id) => (id ? { id } : {}))(clientIdOf(r)), mid: `q${r.ordinal}`, seq: r.seq }));
  // A turn stopped while it ran, and one whose task was stopped after it ended with its delegation out (F33).
  const halted = (id: string) => Number(store.meta(haltKey(id)) || 0) || null;
  const stopped = store.turns().filter((t) => t.status === "stopped" || halted(t.id)).map((t): PlacedEntry => ({ kind: "stopped", ...stoppedEntry(store, mailbox, t.id), at: halted(t.id) ?? t.ended_at ?? t.started_at, turn: t.id, seq: null }));
  return [...mail, ...stopped];
}

/**
 * A turn's end the dashboard counts: a stop, or the step cap. A row the Ledger could not take is owed
 * and sent again at the next turn end, so the count is late rather than short.
 */
export async function recordTurnEnd(store: ChatStore, sink: LedgerSink, row: TurnEndRow): Promise<void> {
  if (!sink.turnEnded) return;
  const owed = [...(JSON.parse(store.meta("ledgerOwed") || "[]") as TurnEndRow[]), row];
  const left: TurnEndRow[] = [];
  for (const r of owed) await sink.turnEnded(r).catch(() => left.push(r));
  store.transaction(() => store.setMeta("ledgerOwed", JSON.stringify(left)));
}

/** `db_query`: each view answered by the object that owns its rows, for the chat's owner alone. */
export async function queryOwnedView(d: { owner: string | null; sql: SqlStorage; ledger: () => LedgerSink }, person: string, input: { view: string; sql: string }): Promise<ViewResult> {
  const owned = VIEW_OWNER[input.view];
  if (!owned) return { ok: false, code: "DB_QUERY_UNKNOWN_VIEW", reason: `there is no view named ${JSON.stringify(input.view)}` };
  if (d.owner !== person) return { ok: false, code: "DB_QUERY_UNKNOWN_VIEW", reason: "this chat's views answer its owner alone" };
  const call = { ...input, version: owned.version };
  if (owned.owner === "chat") return queryChatView(d.sql, call);
  return (d.ledger() as LedgerSink & { queryView(p: string, i: typeof call): Promise<ViewResult> }).queryView(person, call);
}
