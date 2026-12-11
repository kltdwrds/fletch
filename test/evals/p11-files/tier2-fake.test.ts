// The tier-2 P11 tasks (T-P11-16, 17 and 18) are graded on a slot with the real model by `pnpm evals P11`; here each
// plays under the scripted fake through `harness-slot.ts`, read by the slot's own readers, so its setup, turns, the
// `approve` event, graders and declared collateral run on every pull request, and a task that no longer plays against
// shipped fletch fails here before a slot run spends on it. The fake gives a known-good answer, scripted as the
// committed real-model runs (F102's declared run 3) answered; the model's own judgement is graded on the slot alone.
import { describe, expect, it } from "vitest";
import { runTask } from "../../support/task.ts";
import { p11SlotHarness, tier2Scripts } from "./harness-slot.ts";
import memoEdit from "./memo-and-edit.task.ts";
import shareRevoke from "./share-and-revoke.task.ts";
import sheetLive from "./sheet-total-live.task.ts";

describe("[P11] the tier-2 files tasks under the scripted fake, read by the slot's readers", () => {
  for (const task of [memoEdit, shareRevoke, sheetLive]) {
    it(`${task.id} is a tier-2 task of P11`, () => {
      expect([task.cluster, task.tier]).toEqual(["P11", 2]);
    });
    runTask(task as never, p11SlotHarness(tier2Scripts[task.id]!));
  }
});
