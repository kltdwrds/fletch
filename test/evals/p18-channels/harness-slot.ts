// The P18 tier-2 tasks (T-P18-08 and T-P18-16) as a slot plays them, under the scripted fake. A slot reads P18's asks
// about apps and mail with P8's readers (`scripts/evals/slot.ts`), so this is P8's fake slot (`p8SlotHarness`) over
// P18's own world: Sam's real chats with the channels hooks wired, and no messaging provider, as the slot ships (D-0040).
import type { FakeStep } from "../../support/fake-model.ts";
import { p8SlotHarness, type SlotRun } from "../p8-group-chats/harness-slot.ts";
import { P18Live } from "./harness.ts";

export type { P8FakeSlot as P18FakeSlot } from "../p8-group-chats/harness-slot.ts";

/** P18's world with no provider, its `Person` built as the deploy's first request builds it. */
const world = (script: FakeStep[]) => {
  const w = new P18Live({ script, noProvider: true });
  void w.channels;
  return w.w;
};

/** The harness for one run's script, over P18's world. */
export const p18SlotHarness = (run: Omit<SlotRun, "world">) => p8SlotHarness({ ...run, world });
