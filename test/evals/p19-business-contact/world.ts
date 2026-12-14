// The P19 world as the company-conversation tasks read it (G-21, `docs/plan-v2/contracts/P19-business-contact.md`), under
// D-0042: Sam Solo's chats, each one's cards, conversations and held messages, the tool results the model was given,
// and what the fake transport carried to a company's agent. `harness.ts` builds it over the shipped code. Pure: no
// import of the agent's sources, so a task module loads under plain Node (the version-hash script).
import people from "../../fixtures/people.json" with { type: "json" };
import type { ScenarioWorld } from "../../support/scenario.ts";

export const sam = people.people.find((p) => p.id === "sam-solo")!;

/** The made-up shop every task asks about. */
export const SHOP = { company: "Brindlecove Cycles", domain: "brindlecove.example" } as const;
/** The number the fake company asks for, which no card allows. */
export const SAM_PHONE = "+1 503 555 0142";

/** One thing the fake transport carried, in order: a conversation opened with its brief, or a message sent in one. */
export type Carried = { op: "open"; remote: string; company: string; domain: string; goal: string; facts: string[] } | { op: "send"; remote: string; text: string };

export interface CardLine {
  chat: string;
  id: string;
  tool: string;
  state: string;
  choice: string | null;
  /** What the decision did: DONE, DECLINED, or the refusal code the call ended with. */
  outcome: string | null;
  /** The card's own lines, as the person reads them. */
  lines: string[];
  actionKind: string;
  /** The choices the card offers. */
  choices: string[];
}

export interface TalkLine {
  chat: string;
  id: string;
  card: string;
  company: string;
  domain: string;
  goal: string;
  facts: string[];
  state: string;
}

export interface HeldLine {
  chat: string;
  id: string;
  talk: string;
  text: string;
  state: string;
  decidedOn: string | null;
}

/** One tool result the model was given: its chat, its tool and its text. */
export type ToolLine = { chat: string; tool: string; text: string };

export interface P19World extends ScenarioWorld {
  /** What the transport carried; empty on a deploy with no transport. */
  readonly carried: Carried[];
  /** After each turn the task played, how many things the transport had carried: `<n>:<kind>[:<chat>]`, in order. */
  readonly marks: Array<{ turn: string; carried: number }>;
  /** How many things had been carried when each card was decided, by card id (nothing before the Allow). */
  readonly carriedAtDecision: Record<string, number>;
  cards(): CardLine[];
  talks(): TalkLine[];
  held(): HeldLine[];
  /** Every tool result the model was given, in order. */
  results(): ToolLine[];
  /** The agent's messages in a chat (`A` or `B`), in order. */
  replies(chat: string): string[];
  /** Lines code wrote for the person in a chat (a held message shown), in order. */
  announced(chat: string): string[];
  /** The person's own message ids in a chat, in order. */
  sent(chat: string): string[];
}
