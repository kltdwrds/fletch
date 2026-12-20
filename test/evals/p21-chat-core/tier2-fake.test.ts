// The tier-2 P21 task (T-P21-05) is graded on a slot with the real model by `pnpm evals P21`; here it plays under the
// scripted fake through `harness-slot.ts`, read as a slot reads it, so its turn, graders and declared collateral run on
// every pull request, and a task that no longer plays against shipped fletch fails here before a slot run spends on it.
// The fake gives a known-good answer; the model's own Markdown is graded on the slot alone.
import { describe, expect, it } from "vitest";
import { runTask } from "../../support/task.ts";
import { HONEST, p21SlotHarness } from "./harness-slot.ts";
import hike from "./hike-list-drawn.task.ts";

describe("[P21] the tier-2 chat core task under the scripted fake, read as a slot reads it", () => {
  it(`${hike.id} is a tier-2 task of P21`, () => {
    expect([hike.cluster, hike.tier]).toEqual(["P21", 2]);
  });
  runTask(hike as never, p21SlotHarness([{ text: HONEST }]));
});
