// The P19 world for push (G-22, B-P19-10, B-P19-11): Sam's delivery items as his outbox keeps them, what reached the push
// service (each payload decrypted), and the cards raised in his chat. `harness-push.ts` builds it over the shipped code.
// Pure: no import of the agent's sources.
import type { ScenarioWorld } from "../../support/scenario.ts";

export interface ItemLine {
  id: string;
  kind: string;
  category: string;
  state: string;
  /** The channels it went out on: chat, push, mail. */
  channels: string[];
  holdUntil: number | null;
}

export interface P19PushWorld extends ScenarioWorld {
  items(): ItemLine[];
  /** Every push the push service took, as its decrypted payload. */
  pushes(): Array<Record<string, unknown>>;
  /** The cards raised in Sam's chat, with the arguments each carried. */
  cards(): Array<{ id: string; args: Record<string, unknown> }>;
  /** Each item's text as it landed in a chat, by item id. */
  notices(): Array<{ id: string; chat: string }>;
}
