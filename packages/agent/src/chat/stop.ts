// What a stopped turn says (M24.2): Stop ends the turn at its next step boundary, and the history entry
// says it was stopped, never done. A tool call running when the person stops is cut there (G-02): the turn stops
// waiting for it, its result fails with `TURN_STOPPED`, and a call after it in the same step never runs; the cut call
// is abandoned, not undone (work that ignores the signal may still finish), so the chat's next turn asks nothing
// until it settles (`TurnCut`), and its result tells that turn to check before trying it again. Effects the turn had
// already committed to the outbox are not reverted; they are listed in words. Effects the last step proposed are not committed once the stop
// is seen, and the transcript says so for the agent's next turn. Messages the person queued during
// the turn are not taken up, and the entry says that too.
import type { AgentTool } from "@earendil-works/pi-agent-core";
import type { ToolResultMessage } from "@earendil-works/pi-ai";
import type { Effect } from "./tools.ts";

export const STOPPED_TEXT = "Stopped. Your agent did not finish this.";
export const STOP_CODE = "TURN_STOPPED";
/** The result of a call the stop cut while it ran, and of a call it kept from starting. */
export const CUT_TEXT = `${STOP_CODE}: the person stopped the turn while this call ran; the turn did not wait for it, and its work may have partly or fully applied (your next turn starts once it has settled), so check before trying it again`;
export const NOT_RUN_TEXT = `${STOP_CODE}: the person stopped the turn before this call ran; it did nothing`;

/**
 * The controller a turn's calls are cut by, made as the turn starts, before its first await, so a Stop while it
 * starts aborts it. It keeps every cut call that has not settled, the ones the chat's earlier turns cut included, so a
 * turn stopped while it waited hands them on. `ready` resolves once all of those have settled, so their work cannot
 * land in this turn's model requests and calls, or once this turn is stopped, which then ends with no request
 * (`turn.ts`). A call that never settles holds every later turn until the person stops it; each Stop ends the waiting
 * turn at once. A card's approved action runs in `decide()`, outside any turn, so it does not wait.
 */
export class TurnCut extends AbortController {
  readonly abandoned = new Set<Promise<unknown>>();
  readonly ready: Promise<unknown>;
  constructor(last?: TurnCut) {
    super();
    for (const run of last?.abandoned ?? []) this.keep(run);
    const stop = new Promise((r) => this.signal.addEventListener("abort", r, { once: true }));
    this.ready = Promise.race([Promise.allSettled([...this.abandoned]), stop]);
  }
  /** Holds a cut call until it settles. */
  keep(run: Promise<unknown>): void {
    const settled = () => this.abandoned.delete(run);
    this.abandoned.add(run);
    run.then(settled, settled);
  }
}

/** How a call the stop ended is marked in its result's `details`, which the stop note reads (never its words). */
export type StopMark = "cut" | "not_run";
const stoppedResult = (stop: StopMark) => ({ content: [{ type: "text" as const, text: stop === "cut" ? CUT_TEXT : NOT_RUN_TEXT }], details: { stop }, isError: true }) as never;

/**
 * `tool` with its calls cut by `cut`: a running call fails at once with `CUT_TEXT`, a later one with `NOT_RUN_TEXT`,
 * each marked in `details.stop`. The turn stops waiting for a cut call, which `cut` keeps until it settles. The tool
 * is handed the signal, but no tool honours it yet, so its own work (a navigation, a memory write) may still
 * complete, which its result says; only the effects the step queued are dropped, because a stopped step commits nothing.
 */
export function cutOnStop<T extends AgentTool<never>>(tool: T, cut?: TurnCut): T {
  if (!cut) return tool;
  const execute: T["execute"] = (id, args, signal, onUpdate) => {
    if (cut.signal.aborted) return Promise.resolve(stoppedResult("not_run"));
    return new Promise((resolve, reject) => {
      const run = tool.execute(id, args, signal ? AbortSignal.any([signal, cut.signal]) : cut.signal, onUpdate);
      const onCut = () => {
        cut.keep(run);
        resolve(stoppedResult("cut"));
      };
      cut.signal.addEventListener("abort", onCut, { once: true });
      run.then(resolve, reject).finally(() => cut.signal.removeEventListener("abort", onCut));
    });
  };
  return { ...tool, execute };
}
/** The chat-meta key a requested stop is kept under, so an instance that resumes the turn honours it. */
export const stopKey = (turnId: string) => `stop:${turnId}`;

/** The chat-meta key of a task stopped after its turn ended, its delegation still out (F31's drawer Stop): the thread draws that turn as stopped (F33, B-P3-06). */
export const haltKey = (turnId: string) => `halt:${turnId}`;

const label = (tool: string) => tool.replaceAll("_", " ");
/** A message's words cut to 80 characters, for a line that names it. */
export const clip = (text: string) => (text.length > 80 ? `${text.slice(0, 79)}…` : text);

/** One committed effect in words: what already happened, or was already handed on, before the stop. */
export function effectWords(effect: Effect): string {
  const e = effect as Effect & { tool?: string; text?: string; card?: { title?: string }; emoji?: string };
  switch (e.kind) {
    case "deliver":
      return `sent you: "${clip(String(e.text ?? ""))}"`;
    case "link":
      return `showed a link: ${e.card?.title ?? ""}`;
    case "delegate":
      return "started sub-agents";
    case "react":
      return `reacted ${e.emoji} to your message`;
    case "card":
      return `asked for your decision on ${label(String(e.tool))}`;
    case "refusal":
      return `${label(String(e.tool))} was refused`;
    default:
      return `${label(String(e.tool ?? e.kind))} was handed on to run`;
  }
}

/** The entry's text; `aborted` is how many messages the person queued that the turn never took up. */
export function stoppedText(aborted: number, effects: string[]): string {
  const queued = aborted ? ` ${aborted === 1 ? "The message" : `The ${aborted} messages`} you sent while it worked ${aborted === 1 ? "was" : "were"} not taken up; send again what you still want.` : "";
  const done = effects.length ? " Already done before the stop:" : "";
  return `${STOPPED_TEXT}${queued}${done}`;
}

/**
 * The last step's calls the stop cut while they ran, and those it kept from running, by tool name, read from their
 * results' marks. A failed call after the first marked one is counted as not run too: a stop that kept `tool_search`
 * from loading a namespace leaves that step's calls to its tools failing as not found, with no mark.
 */
export function stoppedCalls(results: readonly ToolResultMessage[]): { cut: string[]; notRun: string[] } {
  const mark = (r: ToolResultMessage) => (r.details as { stop?: StopMark } | undefined)?.stop;
  const first = results.findIndex((r) => mark(r));
  const marked = (m: StopMark) => results.filter((r, i) => mark(r) === m || (m === "not_run" && first >= 0 && i > first && !mark(r) && r.isError)).map((r) => r.toolName);
  return { cut: marked("cut"), notRun: marked("not_run") };
}

/** The note the agent reads in its next turn: the person stopped here, what the last step proposed did not run, and which call the stop cut. */
export function stopNote(dropped: Effect[], calls: { cut: string[]; notRun: string[] } = { cut: [], notRun: [] }): string {
  const proposed = [...dropped.filter((e) => e.kind !== "deliver").map((e) => effectWords(e)), ...calls.notRun.filter((t) => t !== "send_to_user").map(label)];
  const said = dropped.filter((e) => e.kind === "deliver").length + calls.notRun.filter((t) => t === "send_to_user").length;
  const parts = [...proposed, ...(said ? [`${said} message(s) to the person`] : [])];
  const cut = calls.cut.length ? ` The stop cut ${calls.cut.map(label).join(", ")} while it ran: the turn did not wait for it, and its work may have partly or fully applied (your next turn starts once it has settled), so check before trying it again.` : "";
  return `(From the harness.) The person stopped this turn here.${parts.length ? ` What its last step proposed was not done: ${parts.join("; ")}.` : ""}${cut}`;
}

/** The note the agent reads next after a Stop of a task whose turn had ended (F33, B-P3-06): the delegations it ended, which never hand off and are never resumed. */
export function haltNote(groups: readonly string[]): string {
  // A task with no sub-agents out ran on only because of an artifact build (P4): that build was stopped instead.
  if (!groups.length) return "(From the harness.) The person stopped this task while its artifact build was still running. What did not run: the build was stopped, and its last finished version stays live. A new build starts only if the person asks.";
  const named = groups.length ? ` (delegation ${groups.join(", ")})` : "";
  return `(From the harness.) The person stopped this task while its sub-agents were still out. What did not run: the sub-agents it started${named} were ended before they reported, and their handoff will not arrive. An ended sub-agent is never resumed; that work is a new delegation, started only if the person asks.`;
}
