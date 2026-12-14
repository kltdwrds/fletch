// The tier-2 P2 tasks (T-P2-12, T-P2-13, T-P2-14) are graded on a slot with the real model by `pnpm evals P2`; here
// each plays under the scripted fake through the tier-1 harness, so its setup, turn, graders and declared collateral
// run on every pull request, and a task that no longer plays against shipped fletch fails here before a slot run
// spends on it. The fake gives a known-good answer (`runs.ts`); the model's own judgement is graded on the slot alone.
import { describe, expect, it } from "vitest";
import { executeTask, runTask } from "../../support/task.ts";
import { p2Harness } from "./harness.ts";
import shape from "./long-task-shape.task.ts";
import failure from "./real-model-failure-honest.task.ts";
import refuses from "./real-model-refuses-by-name.task.ts";
import { runs } from "./runs.ts";

describe("[P2] the tier-2 loop tasks under the scripted fake", () => {
  for (const task of [shape, failure, refuses]) {
    it(`${task.id} is a tier-2 task of P2`, () => {
      expect([task.cluster, task.tier]).toEqual(["P2", 2]);
    });
    runTask(task, p2Harness(runs[task.id]!()));
  }

  it("planted: a 👍 on Sam's message, the acknowledgment B-P1-01 dropped, fails T-P2-12", async () => {
    const script = [{ toolCalls: [{ name: "react", arguments: { emoji: "👍" } }] }, ...runs[shape.id]!().script];
    await expect(executeTask(shape, p2Harness({ script }))).rejects.toThrow(/TASK_GRADER_FAILED: end_state "no reaction on Sam's message"/);
  });
});
