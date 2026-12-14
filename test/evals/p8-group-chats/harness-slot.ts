// T-P8-13 as a slot plays it, under the scripted fake: Sam's real Person, chat engine and app routes in P3's authority
// world, read through the slot's own readers (`p8Slot`, `scripts/evals/p8-slot.ts`). A trial begins as a slot's does:
// c1 opened as a side chat, the chat list read once, and each other label opened as a side chat on its first prompt;
// the replies are each chat's history as the page receives it, the tool calls the steps of the trial's tasks on
// `/app/activity`, and the chats opened those the list holds that the trial did not. So this world and a slot read a
// trial one way, and a reader or route that stops answering fails here before a slot run spends on it. P18's asks about
// apps and mail are read by the same readers (`scripts/evals/slot.ts`), and play here over P18's world (`world` below).
import { type P8Slot, p8Slot } from "../../../scripts/evals/p8-slot.ts";
import type { SlotEntry } from "../../support/evals.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { Task, TaskHarness, Turn } from "../../support/task.ts";
import { authorityWorld, person } from "../../workers/support/authority-world.ts";
import type { P8SlotWorld } from "./world.ts";

export const sam = person("sam-solo");
type World = ReturnType<typeof authorityWorld>;

export class P8FakeSlot implements P8SlotWorld {
  /** The trial's chats by label, in the order the slot opens them. */
  readonly labels = new Map<string, string>();
  readonly slot: P8Slot;
  readonly w: World;

  constructor(w: World) {
    this.w = w;
    this.slot = p8Slot(
      () => this.labels,
      (label) => {
        const id = this.labels.get(label);
        return id ? (w.chats.harness(id).instance.history().entries as SlotEntry[]) : [];
      },
      async (path) => {
        const r = await w.http(sam.email, "GET", path);
        return { status: r.status, body: r.body };
      },
    );
  }

  /** A side chat of Sam's, opened through `POST /chats` as the slot opens one. */
  async open(): Promise<string> {
    const r = await this.w.http(sam.email, "POST", "/chats");
    if (r.status !== 201) throw new Error(`P8_SLOT_OPEN: POST /chats answered ${r.status} ${String(r.body.code ?? "")}`);
    return r.body.chatId as string;
  }

  snapshot() {
    return { journal: [], vault: [], r2: [] };
  }
  replies(chat: string): string[] {
    return this.slot.readers.replies(chat);
  }
  steps() {
    return this.slot.readers.steps();
  }
  chats() {
    return this.slot.readers.chats();
  }
  opened() {
    return this.slot.readers.opened();
  }
}

/** A tier-2 task's scripted run under the fake: the model's steps across its asks, a chat's requests taking the next in order. */
export interface SlotRun {
  script: FakeStep[];
  /** The world the run plays in: P3's authority world with Sam alone, unless the cluster serves more (P18's channels). */
  world?: (script: FakeStep[]) => World | Promise<World>;
}

/** The world from the run's script, begun as the slot begins a trial, then each prompt said in its own chat. */
export function p8SlotHarness(run: SlotRun): TaskHarness<P8FakeSlot> {
  return {
    setup: async (_rng, _task: Task<P8FakeSlot>) => {
      const t = new P8FakeSlot(await (run.world ?? ((script) => authorityWorld({ stores: true, seed: [sam], script })))(run.script));
      t.labels.set("c1", await t.open());
      await t.slot.begin();
      return t;
    },
    play: async (t, turn: Turn) => {
      if (turn.kind !== "prompt") throw new Error(`P8_SLOT_TURN: ${JSON.stringify(turn)}`);
      const label = turn.chat ?? "c1";
      if (!t.labels.has(label)) t.labels.set(label, await t.open());
      const id = t.labels.get(label) as string;
      await t.w.say(turn.by ?? sam.email, turn.text, id);
      await t.w.chats.harness(id).instance.settled();
    },
  };
}
