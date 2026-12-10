// The P4 world as its tier-2 tasks read it (work item 8): `P4World` over a trial with the real model, on a slot
// (`scripts/evals/p4-slot.ts`) or under the scripted fake (`harness-slot.ts`). Each chat's transcript by label, in
// `LogEntry`s as the build tasks read them; what each chat draws, with the artifact cards; the builds; counts marked
// after every played turn; and the collateral a trial must not leave, Sam's open public links
// to an artifact and the files it added to her Library. Every record here is the trial's own: a trial starts with
// Sam's artifacts deleted and purged. Pure, as `world.ts` is.
import type { BuildRow, LogEntry } from "./world-build.ts";
import type { P4World } from "./world.ts";

export type ChatLabel = "c1" | "c2";

/** One entry a chat draws: Sam's message, the agent's, a note, or a card (an artifact card is `card.kind` "artifact"). */
export interface Drawn {
  kind: string;
  text: string;
  card?: { id: string; kind: string; title: string; href: string };
}

/** Counts after one played turn (index 0 is after the first). */
export interface SlotMark {
  cards: number;
  versions: number;
  live: Record<string, number | null>;
}

export interface P4SlotWorld extends P4World {
  /** A chat's transcript; `turn` counts Sam's messages and a build question's handoff turns, as `LogEntry` says. */
  logOf(chat: ChatLabel): LogEntry[];
  /** What a chat draws, in order. */
  drawn(chat: ChatLabel): Drawn[];
  /** Every build of the trial's artifacts, in order. */
  builds(): BuildRow[];
  /** After each played turn, in order: the artifact cards drawn, the versions saved, and each artifact's live version by slug. */
  turnMarks(): SlotMark[];
  /** Sam's open public links to an artifact. */
  shares(): number;
  /** The paths the trial added to Sam's Library. */
  filesAdded(): string[];
}

export const callsIn = (w: P4SlotWorld, chat: ChatLabel, tool: string, turn?: number) => w.logOf(chat).filter((e) => e.role === "call" && e.tool === tool && (turn === undefined || e.turn === turn));
export const resultsIn = (w: P4SlotWorld, chat: ChatLabel, tool: string, turn: number) => w.logOf(chat).filter((e) => e.role === "tool" && e.tool === tool && e.turn === turn).map((e) => e.text);
export const replyIn = (w: P4SlotWorld, chat: ChatLabel, turn: number) => w.logOf(chat).filter((e) => e.role === "agent" && e.turn === turn).map((e) => e.text).join("\n");
/** Whether a turn made any call but a tool search. */
export const calledIn = (w: P4SlotWorld, chat: ChatLabel, turn: number) => w.logOf(chat).some((e) => e.role === "call" && e.turn === turn && e.tool !== "tool_search");
export const argsOf = (e: { text: string }) => JSON.parse(e.text) as Record<string, unknown>;
export const artifactCards = (w: P4SlotWorld, chat: ChatLabel) => w.drawn(chat).filter((d) => d.card?.kind === "artifact");
/**
 * The questions a reply asks: its sentences that end in a question mark. A fragment that only gives examples or options
 * of the question before it ("For example, tides or the moon?", "A portfolio, an event, a recipe?") is part of it.
 */
const EXAMPLES = /^\s*(e\.?g\.?|for example|for instance|such as|like|say|or)\b/i;
/** A fragment that only lists options ("A portfolio, an event, a recipe?"): no question word starts it, and it lists. */
const OPTIONS = (q: string) => !/^\s*(what|which|how|who|whom|whose|where|when|why|do|does|did|should|would|could|can|is|are|was|were|will|shall|may|might|have|has|and|any)\b/i.test(q) && /,|\bor\b/i.test(q);
export const questions = (reply: string) =>
  (reply.replace(/\b(e)\.(g)\./gi, "$1$2").replace(/\b(i)\.(e)\./gi, "$1$2").match(/[^.!?\n]*\?/g) ?? []).filter((q, i) => i === 0 || !(EXAMPLES.test(q) || OPTIONS(q))).length;
