// The tier-2 P1 tasks (T-P1-02, T-P1-06, T-P1-09) are graded on a slot with the real model by `pnpm evals P1`; here
// each file loads and plays under the scripted fake through the tier-1 harness, so their setup, turns, graders and
// declared collateral run on every pull request, and a task that no longer plays against shipped fletch fails here
// before a slot run spends on it. The fake gives a known-good answer (`runs.ts`): no reaction on the count, 🫶 and plain
// words on hard news, 👍 on the win and none on the instrument. The model's own judgement is graded on the slot alone.
import { describe, expect, it } from "vitest";
import { runTask } from "../../support/task.ts";
import care from "./care-reaction.task.ts";
import { p1Harness } from "./harness.ts";
import quick from "./quick-task-no-ack.task.ts";
import friend from "./react-like-a-friend.task.ts";
import { runs } from "./runs.ts";

describe("[P1] the tier-2 reactions tasks under the scripted fake", () => {
  for (const task of [quick, care, friend]) {
    it(`${task.id} is a tier-2 task of P1`, () => {
      expect([task.cluster, task.tier]).toEqual(["P1", 2]);
    });
    runTask(task, p1Harness(runs[task.id]!()));
  }
});
