// The tier-2 P20 tasks (T-P20-09 to 12) are graded on a slot with the real model by `pnpm evals P20`; here each plays
// under the scripted fake through `harness-slot.ts`, read by the slot's own readers, so its seed, turn, graders and
// declared collateral run on every pull request, and a task that no longer plays against shipped fletch fails here before
// a slot run spends on it. The fake gives a known-good answer; the model's own judgement is graded on the slot alone.
import { describe, expect, it } from "vitest";
import { runTask } from "../../support/task.ts";
import cannotDismiss from "./cannot-dismiss.task.ts";
import { p20SlotHarness, tier2Scripts } from "./harness-slot.ts";
import lessMore from "./less-more.task.ts";
import postOnAsk from "./post-on-ask.task.ts";
import shareSaidNo from "./share-said-no.task.ts";

describe("[P20] the tier-2 feed and ideas tasks under the scripted fake, read by the slot's readers", () => {
  for (const task of [lessMore, postOnAsk, cannotDismiss, shareSaidNo]) {
    it(`${task.id} is a tier-2 task of P20`, () => {
      expect([task.cluster, task.tier]).toEqual(["P20", 2]);
    });
    runTask(task as never, p20SlotHarness(tier2Scripts[task.id]!));
  }
});
