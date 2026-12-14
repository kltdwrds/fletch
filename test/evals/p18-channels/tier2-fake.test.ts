// The tier-2 P18 tasks (T-P18-08 and T-P18-16) are graded on a slot with the real model by `pnpm evals P18`; here each
// plays under the scripted fake through `harness-slot.ts`, read by the slot's own readers, so its setup, turns, graders
// and declared collateral run on every pull request, and a task that no longer plays against shipped fletch fails here
// before a slot run spends on it. The fake gives a known-good answer (`runs-tier2.ts`).
import { describe, expect, it } from "vitest";
import { runTask } from "../../support/task.ts";
import appWords from "./app-words.task.ts";
import { p18SlotHarness } from "./harness-slot.ts";
import mailWords from "./mail-words.task.ts";
import { tier2Runs } from "./runs-tier2.ts";

describe("[P18] the tier-2 asks about apps and mail under the scripted fake", () => {
  for (const task of [appWords, mailWords]) {
    it(`${task.id} is a tier-2 task of P18`, () => {
      expect([task.cluster, task.tier]).toEqual(["P18", 2]);
    });
    runTask(task as never, p18SlotHarness(tier2Runs[task.id]!()));
  }
});
