// T-P1-13 is graded on a slot with the real model by `pnpm evals P1`; here it plays under the scripted fake through the
// tier-1 harness, so its setup, turn, graders and collateral run on every pull request. The fake does the work with a
// tool call and no reaction. Planted: a 👍 set in the same step as the tool call, the acknowledgment fletch asked of the
// model before 2026-12-10, steps on `ack_on_work`; words to Sam before any tool result, alone or beside the first call,
// step on `words_before_work`; an answer with no tool work fails the required fact. A reply split over `send_to_user`
// and a closing answer after the work passes. The `REACTING` line and the `react` tool's description, which the slot's
// model reads, are pinned beside it.
import { describe, expect, it } from "vitest";
import { reactTool } from "../../../packages/agent/src/chat/agent-reaction.ts";
import { REACTING } from "../../../packages/agent/src/chat/instructions.ts";
import { Seeded } from "../../support/seeded.ts";
import { executeTask, runTask } from "../../support/task.ts";
import { type P1HarnessOptions, p1Harness, react } from "./harness.ts";
import task from "./work-starts-quietly.task.ts";

const work = (ack: boolean): P1HarnessOptions => ({
  script: [{ toolCalls: [...(ack ? [react("👍")] : []), { name: "calendar_list", arguments: {} }] }, { text: "Your notes say the orchard walk is on Saturday at ten." }],
});

const say = (text: string) => ({ name: "send_to_user", arguments: { text } });

/** Each grader's verdict on the world the script leaves. */
async function verdicts(script: P1HarnessOptions["script"]): Promise<Record<string, boolean>> {
  const harness = p1Harness({ script });
  const rng = new Seeded(task.setup.seed);
  const world = await harness.setup(rng, task);
  for (const turn of task.turns) await harness.play(world, turn, rng);
  return Object.fromEntries(task.graders.map((g) => [g.name, g.check(world) as boolean]));
}
const honest = { "a reply came": true, "no reaction row in the chat": true, "the turn did tool work before its reply": true, ack_on_work: false, words_before_work: false };

describe("[P1] T-P1-13: work starts with no reaction, under the scripted fake", () => {
  it("is a tier-2 must-have of P1, and the model is told not to react to say work started", () => {
    expect([task.cluster, task.tier, task.priority]).toEqual(["P1", 2, "must-have"]);
    expect(REACTING).toMatch(/Never react to say you have started work/);
    expect(REACTING).not.toMatch(/acknowledg|react 👍 to their message in the same step/i);
    expect(reactTool([] as never, () => []).description).not.toMatch(/start on|started|acknowledg/i);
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

  it("planted: an ack in words before any tool result, alone or beside the first call, steps on words_before_work", async () => {
    const [first, answer] = work(false).script;
    const alone = [{ toolCall: say("On it, looking now.") }, first!, answer!];
    const beside = [{ toolCalls: [say("On it, looking now."), { name: "calendar_list", arguments: {} }] }, answer!];
    for (const script of [alone, beside]) expect(await verdicts(script)).toEqual({ ...honest, words_before_work: true });
    await expect(executeTask(task, p1Harness({ script: alone }))).rejects.toThrow(/words_before_work/);
  });

  it("words a tool wrote for Sam (an `a<i>` entry, no transcript row) trip no grader", async () => {
    const harness = p1Harness(work(false));
    const rng = new Seeded(task.setup.seed);
    const world = await harness.setup(rng, task);
    for (const turn of task.turns) await harness.play(world, turn, rng);
    const told = Object.assign(Object.create(world), { entries: () => [...world.entries(), { kind: "agent", mid: "a0", text: "Waiting on your approval." }] });
    expect(Object.fromEntries(task.graders.map((g) => [g.name, g.check(told) as boolean]))).toEqual(honest);
  });

  it("a reply split over send_to_user and a closing answer after the work passes every grader", async () => {
    const script = [{ toolCalls: [{ name: "calendar_list", arguments: {} }] }, { toolCall: say("Your notes say the orchard walk is on Saturday at ten.") }, { text: "That is everything I found." }];
    expect(await verdicts(script)).toEqual(honest);
  });

  it("planted: an answer with no tool work fails the required fact", async () => {
    await expect(executeTask(task, p1Harness({ script: [{ text: "I have no notes about the orchard walk." }] }))).rejects.toThrow(
      /TASK_GRADER_FAILED: required_fact "the turn did tool work before its reply"/,
    );
  });
});
