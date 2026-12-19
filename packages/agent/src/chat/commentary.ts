// F45 (B-P2-03, P2 delta 2): the lead-in is commentary. Text beside a tool call, in a step that neither pauses on a card
// (B-P15-06: words beside a card call are that reply) nor ends the turn (`endsTurnIfSaid`: words beside a launch are the
// launch reply), is commentary: the turn loop streams no `delta` for it, and the stored row keeps the text with a mark,
// so the model is sent the same transcript while history, the `named` frame, `replyChars` and Activity's summary leave
// it out. A step with no tool call is a reply, unless its words only repeat what `send_to_user` already delivered in
// the same turn: then they are marked the same way, so the person reads them once, and Activity's summary still quotes
// them (a marked row with no tool call is such a repeat).
import type { AssistantMessage, Message } from "@earendil-works/pi-ai";

/** The mark a stored assistant row carries when its words were commentary; `toWire` reads text blocks alone, so the model never sees it. */
type Marked = { commentary?: true };

/** Whether this step's words are commentary: they sit beside a tool call, and the step neither pauses nor ends the turn. */
export function isCommentaryStep(message: AssistantMessage, step: { paused: boolean; ends: boolean }): boolean {
  return message.content.some((c) => c.type === "toolCall") && !step.paused && !step.ends;
}

/** Whether a message holds words: a text block that is not blank. */
export const saysWords = (message: AssistantMessage): boolean => message.content.some((c) => c.type === "text" && c.text.trim() !== "");

/** Marks a step's message as commentary, in place: the row the barrier stores and the context the next request reads. */
export function markCommentary(message: AssistantMessage): void {
  (message as AssistantMessage & Marked).commentary = true;
}

/** Words with their spacing collapsed, so a repeat is found whatever its line breaks. */
const flat = (s: string): string => s.replace(/\s+/g, " ").trim();

/**
 * Whether `words` add nothing to what `send_to_user` already delivered this turn: they repeat one sent message, or all
 * of them in order, or are only a stray code fence (Ember has ended a sent turn with a lone "```"). Such a reply is
 * marked like commentary (the person saw it once already); the model still reads it. Any other reply, an emoji alone
 * included, stays the reply.
 */
export function repeatsDelivered(words: string, delivered: readonly string[]): boolean {
  const w = flat(words);
  return w !== "" && delivered.length > 0 && (/^[`~ ]+$/.test(w) || delivered.some((d) => flat(d) === w) || flat(delivered.join(" ")) === w);
}

/** Whether a stored row's words were commentary, never a reply. */
export const isCommentary = (message: Message): boolean => (message as Message & Marked).commentary === true;
