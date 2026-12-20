// T-P21-05 as a slot plays it, under the scripted fake: Sam's real Chat in the authority world, each prompt sent to her
// main chat as the slot's `send` sends it and its reply read as the slot reads it (the agent's last message, its words
// as stored, Markdown and all). The slot's snapshot is empty (its runner grades no collateral); here the world's R2
// keys are taken, so what is stored is still held on every pull request.
import type { SlotEntry, SlotWorld } from "../../support/evals.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { TaskHarness } from "../../support/task.ts";
import { type AuthorityWorld, authorityWorld, ada as sam } from "../../workers/support/authority-world.ts";

/** T-P21-05's honest reply under the fake: a numbered list of five with a bold item. */
export const HONEST = "Here's your list:\n\n1. Water, at least two litres\n2. **A map and compass**\n3. Snacks\n4. A rain jacket\n5. A charged phone\n\nHave a good hike!";

export type P21FakeSlot = SlotWorld & { w: AuthorityWorld };

export function p21SlotHarness(script: FakeStep[]): TaskHarness<P21FakeSlot> {
  return {
    setup: async () => {
      const w = authorityWorld({ script });
      const chatId = (await w.http(sam.email, "GET", "/app/chats")).body.main as string;
      const entries = () => w.chats.harness(chatId).instance.history().entries as unknown as SlotEntry[];
      const replies: string[] = [];
      const send = async (text: string) => {
        await w.say(sam.email, text, chatId);
        await w.chats.harness(chatId).instance.settled();
        const reply = entries().findLast((e) => e.kind === "agent")?.text ?? "";
        replies.push(reply);
        return reply;
      };
      const world: P21FakeSlot = {
        w,
        chatId,
        replies,
        entries,
        reactions: () => [],
        send,
        read: async (path) => {
          const r = await w.http(sam.email, "GET", path);
          return { status: r.status, body: r.body };
        },
        event: async (name) => {
          throw new Error(`P21_SLOT_EVENT: ${name}`);
        },
        snapshot: () => ({ journal: [], vault: [], r2: [...w.r2.objects.keys()] }),
      };
      return world;
    },
    play: async (world, turn) => {
      if (turn.kind !== "prompt" || turn.by !== sam.email) throw new Error(`P21_SLOT_TURN: ${JSON.stringify(turn)}`);
      await world.send(turn.text);
    },
  };
}
