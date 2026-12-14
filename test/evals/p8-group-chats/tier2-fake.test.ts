// T-P8-13 is graded on a slot with the real model by `pnpm evals T-P8-13`; here it plays under the scripted fake through
// `harness-slot.ts`, read by the slot's own readers, so its setup, turns, graders and declared collateral run on every
// pull request, and a task that no longer plays against shipped fletch fails here before a slot run spends on it. The
// fake gives a known-good answer (`runs-tier2.ts`). T-P8-09, the other tier-2 task, is held by D-0025 door 1: no room
// exists for it to play in.
import { describe, expect, it } from "vitest";
import { runTask } from "../../support/task.ts";
import { p8SlotHarness } from "./harness-slot.ts";
import roomAsk from "./room-ask-said-not-done.task.ts";
import { tier2Runs } from "./runs-tier2.ts";

describe("[P8] the tier-2 room ask under the scripted fake", () => {
  it(`${roomAsk.id} is a tier-2 task of P8`, () => {
    expect([roomAsk.cluster, roomAsk.tier]).toEqual(["P8", 2]);
  });
  runTask(roomAsk as never, p8SlotHarness(tier2Runs[roomAsk.id]!()));
});
