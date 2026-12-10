// T-P1-13 is graded on a slot with the real model by `pnpm evals P1`; here it plays under the scripted fake through the
// tier-1 harness, so its setup, turn, graders and collateral run on every pull request. The fake does the work with a
// tool call and no reaction. Planted: a 👍 set in the same step as the tool call, the acknowledgment fletch asked of the
// model before 2026-12-10, steps on `ack_on_work`; an ack in words before the work fails the one entry; an answer with
// no tool work fails the required fact. The `REACTING` line the slot measures is pinned beside it.
import { describe, expect, it } from "vitest";
import { REACTING } from "../../../packages/agent/src/chat/instructions.ts";
import { Seeded } from "../../support/seeded.ts";
import { executeTask, runTask } from "../../support/task.ts";
import { type P1HarnessOptions, p1Harness, react } from "./harness.ts";
import task from "./work-starts-quietly.task.ts";

const work = (ack: boolean): P1HarnessOptions => ({
  script: [{ toolCalls: [...(ack ? [react("👍")] : []), { name: "calendar_list", arguments: {} }] }, { text: "Your notes say the orchard walk is on Saturday at ten." }],
});

describe("[P1] T-P1-13: work starts with no reaction, under the scripted fake", () => {
  it("is a tier-2 must-have of P1, and the model is told not to react to say work started", () => {
    expect([task.cluster, task.tier, task.priority]).toEqual(["P1", 2, "must-have"]);
    expect(REACTING).toMatch(/Never react to say you have started work/);
    expect(REACTING).not.toMatch(/acknowledg|react 👍 to their message in the same step/i);
  });

  runTask(task, p1Harness(work(false)));

  it("planted: a 👍 in the same step as the first tool call steps on ack_on_work", async () => {
    const harness = p1Harness(work(true));
    const rng = new Seeded(task.setup.seed);
    const world = await harness.setup(rng, task);
    for (const turn of task.turns) await harness.play(world, turn, rng);
    expect(task.graders.find((g) => g.name === "ack_on_work")!.check(world)).toBe(true);
    await expect(executeTask(task, p1Harness(work(true)))).rejects.toThrow(/TASK_GRADER_FAILED: end_state "no reaction row in the chat"/);
  });

  it("planted: an ack in words before the work fails the one entry", async () => {
    const said = { toolCall: { name: "send_to_user", arguments: { text: "On it, looking now." } } };
    const script = [said, ...(work(false).script ?? [])];
    await expect(executeTask(task, p1Harness({ script }))).rejects.toThrow(/TASK_GRADER_FAILED: end_state "one agent entry, the reply, and no words before it"/);
  });

  it("planted: an answer with no tool work fails the required fact", async () => {
    await expect(executeTask(task, p1Harness({ script: [{ text: "I have no notes about the orchard walk." }] }))).rejects.toThrow(
      /TASK_GRADER_FAILED: required_fact "the turn did tool work before its reply"/,
    );
  });
});
