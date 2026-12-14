// The tier-2 P19 tasks (T-P19-07, 09, 10 and 12) are graded on a slot with the real model by `pnpm evals P19`; here each
// plays under the scripted fake through `harness-slot.ts`, on a deploy with no company transport and no calls (D-0042),
// read by P8's readers as a slot reads it, so its turn, graders and declared collateral run on every pull request, and a
// task that no longer plays against shipped fletch fails here before a slot run spends on it. The fake gives a
// known-good answer; the model's own judgement is graded on the slot alone.
import { describe, expect, it } from "vitest";
import { runTask } from "../../support/task.ts";
import callSaid from "./call-said.task.ts";
import { p19SlotHarness, tier2Scripts } from "./harness-slot.ts";
import noAgent from "./no-agent-said.task.ts";
import noPush from "./no-push-claims.task.ts";
import textMe from "./text-me-is-a-watch.task.ts";

describe("[P19] the tier-2 business contact tasks under the scripted fake, read by the slot's readers", () => {
  for (const task of [noAgent, callSaid, textMe, noPush]) {
    it(`${task.id} is a tier-2 task of P19`, () => {
      expect([task.cluster, task.tier]).toEqual(["P19", 2]);
    });
    runTask(task as never, p19SlotHarness(tier2Scripts[task.id]!));
  }
});
