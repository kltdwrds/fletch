// The P17 tier-2 tasks' world under the scripted fake: a slot's `P17SlotWorld` over the tier-1 world (`P17Tier1`), so
// `tier2-fake.test.ts` plays T-P17-01, 02, 06, 07, 11 and 12 as shipped fletch answers them. The readers are the slot's
// own (`p17Slot`, `scripts/evals/p17-slot.ts`): the records through the Goals tab's routes as Sam, the trial's tool calls
// through the activity routes, the replies from c1's history as the page receives it, and the seed through the test
// host's `p17` op (`scripts/preview-slot/test-host-p17.mjs`) over Sam's real goal store. So this world and a slot read a
// trial one way, and a reader or route that stops answering fails here before a slot run spends on it.
import { type P17Slot, p17Slot } from "../../../scripts/evals/p17-slot.ts";
import { p17Op } from "../../../scripts/preview-slot/test-host-p17.mjs";
import type { SlotEntry } from "../../support/evals.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { Seeded } from "../../support/seeded.ts";
import type { Task, TaskHarness, Turn } from "../../support/task.ts";
import { authorityWorld } from "../../workers/support/authority-world.ts";
import { P17Tier1, sam } from "./harness.ts";
import type { P17SlotWorld, SlotRecord } from "./world-slot.ts";

export class P17FakeSlot extends P17Tier1 implements P17SlotWorld {
  readonly slot: P17Slot;

  constructor(script: FakeStep[]) {
    super(script);
    // The tier-1 world with the jobs tools wired too, as a slot serves them, so a job the model makes is a real job.
    (this as { w: P17Tier1["w"] }).w = authorityWorld({ stores: true, goals: true, jobs: true, seed: [sam], script });
    // As `objects/person.ts`'s `goalCall`: Sam's own store, the requester checked by it.
    const person = { goalCall: (requester: string, c: never, by: never) => this.store.call(c, requester, by) };
    this.slot = p17Slot(
      () => new Map(this.chat ? [["c1", this.chat]] : []),
      (label) => (label === "c1" && this.chat ? (this.w.chats.harness(this.chat).instance.history().entries as SlotEntry[]) : []),
      async (path) => {
        const r = await this.w.http(sam.email, "GET", path);
        return { status: r.status, body: r.body };
      },
      async (call, args = {}) => (await p17Op(person, sam.email, call, args.input)).body,
    );
  }

  replies(): string[] {
    return this.slot.readers.replies();
  }

  steps(): Promise<string[]> {
    return this.slot.readers.steps();
  }

  records(): Promise<SlotRecord[]> {
    return this.slot.readers.records();
  }

  seeded(): SlotRecord[] {
    return this.slot.readers.seeded();
  }
}

/** A tier-2 task's scripted run under the fake: the model's steps for its one prompt. */
export interface SlotRun {
  script: FakeStep[];
}

/** The world from the run's script, begun as the slot begins a trial (Sam's records emptied, the task's seed made), then each prompt said in c1. */
export function p17SlotHarness(run: SlotRun): TaskHarness<P17FakeSlot> {
  return {
    setup: async (_rng: Seeded, task: Task<P17FakeSlot>) => {
      const t = new P17FakeSlot(run.script);
      await t.slot.begin(task.id);
      return t;
    },
    play: async (t, turn: Turn) => {
      if (turn.kind !== "prompt") throw new Error(`P17_SLOT_TURN: ${JSON.stringify(turn)}`);
      await t.say(turn.text, turn.by);
      if (t.chat) await t.w.chats.harness(t.chat).instance.settled();
    },
  };
}
