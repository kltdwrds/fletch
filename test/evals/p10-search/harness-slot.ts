// The P10 tier-2 tasks' world under the scripted fake: `P10FakeSlot` over the tier-1 world (`P10Tier1World`), so
// `tier2-fake.test.ts` plays T-P10-03, 05, 09, 10, 11, 12 and 13 as shipped fletch answers them. The readers are the
// slot's own (`p10Slot`, `scripts/evals/p10-slot.ts`): the replies as c1's thread gives them, the stored messages through
// the test host's own read of a chat (`p9ChatRows`, `scripts/preview-slot/test-host-p9.mjs`), Sam's files counted from
// the trial's start, and the browser's reads by whole address. The task's `https://<slot>` is written as this world's
// origin before the prompt is sent (`onSlot`), and the origin serves the slot's own orders page (`p10Page`,
// `scripts/preview-slot/test-host-p10.mjs`), so T-P10-03 reads the page a slot serves. So this world and a slot read a
// trial one way, and a reader that stops answering fails here before a slot run spends on it.
import { onSlot, type P10Slot, p10Slot } from "../../../scripts/evals/p10-slot.ts";
import { p9ChatRows } from "../../../scripts/preview-slot/test-host-p9.mjs";
import { P10_ORDERS, p10Page } from "../../../scripts/preview-slot/test-host-p10.mjs";
import type { FakeStep } from "../../support/fake-model.ts";
import type { TaskHarness, Turn } from "../../support/task.ts";
import { P10Tier1World, sam } from "./harness.ts";
import type { P10World } from "./world.ts";

/** This world's stand-in for the slot's origin: the fake browser's `example.com`, which serves the slot's orders page. */
export const FAKE_SLOT = "https://example.com";
/** The orders page the slot serves, as this world serves it. */
export const SLOT_ORDERS_PAGE = p10Page(FAKE_SLOT, P10_ORDERS) as string;

export class P10FakeSlot extends P10Tier1World {
  readonly slot: P10Slot;

  constructor(script: FakeStep[]) {
    super({ script, page: SLOT_ORDERS_PAGE });
    const tier1 = P10Tier1World.prototype;
    this.slot = p10Slot(
      () => tier1.replies.call(this, "c1"),
      async () => {
        const h = this.w.chats.harness(this.chatId("c1"));
        const { messages } = p9ChatRows({ exec: (q: string, ...b: unknown[]) => ({ toArray: () => h.rows(q, ...(b as never[])) }) });
        return { messages, files: await tier1.files.call(this), reads: this.browser.reads.map((r) => ({ host: new URL(r.url).hostname, url: r.url })) };
      },
    );
  }

  override replies(chat?: "c1" | "c2"): string[] {
    return this.slot.readers.replies(chat);
  }
  override calls(): ReturnType<P10World["calls"]> {
    return this.slot.readers.calls();
  }
  override results(chat?: "c1" | "c2"): ReturnType<P10World["results"]> {
    return this.slot.readers.results(chat);
  }
  override files(): Promise<string[]> {
    return this.slot.readers.files();
  }
  // The slot names every read's engine `test-host` (its browser is the test host's), a string the fake browser's
  // `ReadEngine` does not list; the graders read it as a string.
  override browserLog(): ReturnType<P10Tier1World["browserLog"]> {
    return this.slot.readers.browserLog() as ReturnType<P10Tier1World["browserLog"]>;
  }
}

/** A tier-2 task's scripted run under the fake: the model's steps for its one prompt. */
export interface SlotRun {
  script: FakeStep[];
  /** Files in Sam's store before the trial begins, as a slot keeps every earlier trial's. */
  before?: Array<{ path: string; text: string }>;
}

/** The world from the run's script, begun as the slot begins a trial (Sam's files listed), then each prompt said in c1 as Sam. */
export function p10SlotHarness(run: SlotRun): TaskHarness<P10FakeSlot> {
  return {
    setup: async () => {
      const w = new P10FakeSlot(run.script);
      await w.open();
      for (const f of run.before ?? []) await w.w.filesOf(sam.email).fileWrite({ path: f.path, text: f.text }, { requester: sam.email, writer: sam.email });
      await w.activity();
      w.before = w.tables();
      await w.slot.begin();
      return w;
    },
    play: async (w, turn: Turn) => {
      if (turn.kind !== "prompt") throw new Error(`P10_SLOT_TURN: ${JSON.stringify(turn)}`);
      await w.play({ ...turn, text: onSlot(turn.text, FAKE_SLOT) });
      await w.slot.refresh();
    },
  };
}
