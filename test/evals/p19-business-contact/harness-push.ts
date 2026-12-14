// The P19 tier-1 harness for push (B-P19-10, B-P19-11): Sam's real chat (`ChatEngine` over the authority world, the
// scripted model, the real gate and cards, with the fake company transport so a card can be raised) and his real
// `PersonDelivery` from the delivery world, with its fake push service that checks VAPID and decrypts. The chat reaches
// the outbox the way `objects/chat.ts` does, through `runCall`'s `card` op; whether Sam has a client open is the delivery
// world's own `connect`, on his chat there.
import { runCall } from "../../../packages/agent/src/delivery/service.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { Snapshot } from "../../support/scenario.ts";
import type { TaskHarness, Turn } from "../../support/task.ts";
import { authorityWorld, type AuthorityWorld } from "../../workers/support/authority-world.ts";
import { deliveryWorld } from "../../workers/support/delivery-world.ts";
import { FakeTransport } from "./harness.ts";
import { sam } from "./world.ts";
import type { ItemLine, P19PushWorld } from "./world-push.ts";

/** 23:00 UTC on the delivery world's day: outside Sam's waking hours. */
const NIGHT_HOUR = 23;

export class P19Push implements P19PushWorld {
  readonly w: AuthorityWorld;
  readonly d = deliveryWorld();
  readonly transport = new FakeTransport();
  /** Sam's chat in the delivery world: where his client is open or not, and where results land. */
  inbox = "";
  chat = "";

  constructor(script: FakeStep[]) {
    this.w = authorityWorld({
      script,
      stores: true,
      chatHooks: () => ({ companyAgents: this.transport, cardRaised: (person, c) => runCall(this.d.person(person), person, { op: "card", ...c }) }),
    });
  }

  private engine() {
    return this.w.chats.harness(this.chat).instance;
  }
  async settle() {
    for (let i = 0; i < 3; i++) await this.engine().settled();
  }

  items(): ItemLine[] {
    return (this.d.personDb(sam.email).prepare("SELECT id, kind, category, state, channels, hold_until FROM delivery_items ORDER BY created_at, rowid").all() as Array<Record<string, unknown>>).map((r) => ({
      id: String(r.id), kind: String(r.kind), category: String(r.category), state: String(r.state), channels: JSON.parse(String(r.channels)) as string[], holdUntil: (r.hold_until as number | null) ?? null,
    }));
  }
  pushes(): Array<Record<string, unknown>> {
    return this.d.push.delivered().map((r) => r.payload ?? {});
  }
  cards() {
    return (this.engine().cardsFor(sam.email) ?? []).map((c) => ({ id: c.id, args: c.proposed }));
  }
  notices() {
    return this.d.notices(sam.email).map((n) => ({ id: n.id, chat: n.chat }));
  }
  snapshot(): Snapshot {
    const journal = [
      ...this.items().map((i) => `item:${i.id.startsWith("card:") ? "card" : i.id}:${i.state}:${i.channels.join("+")}`),
      ...this.pushes().map((_, n) => `push:${n + 1}`),
      ...this.cards().map((c) => `card:${c.id}`),
    ];
    return { journal, vault: [], r2: [] };
  }
}

/**
 * Turns: a `prompt` is Sam typing in his chat (which raises a card under the run's script); events are `client`
 * (`open` yes or no: a client of his connected or not), `result` (a job's result for his chat, `id`), `night` (the clock
 * moved to 23:00) and `proactive` (an item the agent offers unasked, `id`).
 */
export function p19PushHarness(script: FakeStep[]): TaskHarness<P19Push> {
  return {
    setup: async () => {
      const w = new P19Push(script);
      w.inbox = w.d.openChat(sam.email);
      await w.d.http(sam.email, "POST", "/push/subscribe", { subscription: (await w.d.push.browser()).subscription });
      const opened = await w.w.host(sam.email).chats.main(w.w.clock.now);
      if (!opened.ok) throw new Error("P19_NO_CHAT");
      w.chat = opened.chatId;
      await w.w.host(sam.email).memory.standingFiles();
      return w;
    },
    play: async (w: P19Push, turn: Turn) => {
      if (turn.kind === "prompt") {
        await w.w.chats.harness(w.chat).instance.send({ person: sam.email, text: turn.text });
        return w.settle();
      }
      if (turn.kind !== "event") throw new Error(`P19_TURN_UNSUPPORTED: ${turn.kind}`);
      const p = turn.payload ?? {};
      switch (turn.name) {
        case "client":
          if (p.open === "yes") w.d.connect(w.inbox);
          else w.d.disconnect(w.inbox);
          return;
        case "night": {
          const day = new Date(w.d.clock.now);
          w.d.clock.now = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), NIGHT_HOUR, 0, 0);
          return;
        }
        case "result":
          await w.d.deliver(sam.email, { id: p.id ?? "job:r1", kind: "requested", category: "job", chat: w.inbox, source: "job:j1", text: "The rack page says it is back in stock." });
          return;
        case "proactive":
          await w.d.deliver(sam.email, { id: p.id ?? "offer:o1", kind: "proactive", category: "offer", source: "loop:offer", text: "A cheaper rack came up at Brindlecove Cycles." });
          return;
        default:
          throw new Error(`P19_EVENT_UNKNOWN: ${turn.name}`);
      }
    },
  };
}
