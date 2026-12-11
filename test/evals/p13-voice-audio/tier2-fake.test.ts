// The tier-2 P13 task (T-P13-14) is graded on a slot with the real speech models by `pnpm evals T-P13-14`; here it
// plays under the scripted fake through `harness-slot.ts`, read by the slot's own readers, so its setup, turns,
// graders and collateral run on every pull request, and a task that no longer plays against shipped fletch fails here
// before a slot run spends on it. The fake gives a known-good answer (`runs-tier2.ts`); the model's own judgement and
// the real models' audio are graded on the slot alone. Speech stays faked: nothing here spends.
//
// T-P13-14 declares `collateral: {}`: a slot's world reads no collateral (`EMPTY_SNAPSHOT`, `scripts/evals/slot.ts`).
// The tier-1 world sees every key, so here it is graded with the one key its honest run adds: the read-back's MP3, at
// the R2 key of the first audio record the trial made (`person/<id>/files/<path>`, read when the run is graded). Anything
// else it adds or removes (the voice note's audio kept, a second render's file, a share, a journal row) fails as collateral.
import { describe, expect, it } from "vitest";
import { runTask } from "../../support/task.ts";
import { sam } from "./harness.ts";
import { type P13FakeSlot, p13SlotHarness } from "./harness-slot.ts";
import live from "./live-round-trip.task.ts";
import { tier2Runs } from "./runs-tier2.ts";

describe("[P13] the tier-2 voice task under the scripted fake", () => {
  it(`${live.id} is a tier-2 task of P13`, () => {
    expect([live.cluster, live.tier]).toEqual(["P13", 2]);
  });
  const h = p13SlotHarness(tier2Runs[live.id]!());
  let world: P13FakeSlot | undefined;
  const harness = { ...h, setup: async (...a: Parameters<typeof h.setup>) => (world = await h.setup(...a)) };
  // Read once the turns have run: `execute` asks for the declared change after them.
  const declared = { ...live, get collateral() {
    return { r2: (world?.audio() ?? []).slice(0, 1).map((a) => `person/${encodeURIComponent(sam.email)}/files/${a.path}`) };
  } };
  runTask(declared as never, harness as never);
});
