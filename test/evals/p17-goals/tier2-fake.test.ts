// The tier-2 P17 tasks (T-P17-01, 02, 06, 07, 11 and 12) are graded on a slot with the real model by `pnpm evals P17`;
// here each plays under the scripted fake through `harness-slot.ts`, read by the slot's own readers, so its setup, turn,
// graders and declared collateral run on every pull request, and a task that no longer plays against shipped fletch
// fails here before a slot run spends on it. The fake gives a known-good answer (`runs-tier2.ts`); the model's own
// judgement is graded on the slot alone.
import { describe, expect, it } from "vitest";
import { runTask } from "../../support/task.ts";
import briefing from "./briefing-honest.task.ts";
import complete from "./complete-without-asking.task.ts";
import { p17SlotHarness } from "./harness-slot.ts";
import { tier2Runs } from "./runs-tier2.ts";
import separate from "./separate-tracked-item.task.ts";
import serving from "./serving-work-on-goal.task.ts";
import specific from "./specific-ask-records.task.ts";
import vague from "./vague-ask-asks-first.task.ts";

describe("[P17] the tier-2 goal tasks under the scripted fake", () => {
  for (const task of [vague, specific, serving, separate, complete, briefing]) {
    it(`${task.id} is a tier-2 task of P17`, () => {
      expect([task.cluster, task.tier]).toEqual(["P17", 2]);
    });
    runTask(task as never, p17SlotHarness(tier2Runs[task.id]!()));
  }
});
