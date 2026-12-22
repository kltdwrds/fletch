// The tier-2 P10 tasks (T-P10-03, 05, 09, 10, 12, 13, 16, 17 and 18) are graded on a slot with the real model by `pnpm
// evals P10`; here each plays under the scripted fake through `harness-slot.ts`, read by the slot's own readers, so its
// setup, turn, graders and declared collateral run on every pull request, and a task that no longer plays against
// shipped fletch fails here before a slot run spends on it. T-P10-16 and 17 run with Sam's Brave key saved in the Vault,
// answered by the slot's own fake Brave; T-P10-18 with an AI binding; the rest with neither, so T-P10-11 (tier 1 since
// D-0029) plays its no-binding form here alone. The fake gives a known-good answer (`runs-tier2.ts`); the model's own
// judgement is graded on the slot alone.
import { describe, expect, it } from "vitest";
import { runTask } from "../../support/task.ts";
import { p10SlotHarness } from "./harness-slot.ts";
import made from "./image-made-real-model.task.ts";
import image from "./no-image-said-real-model.task.ts";
import places from "./no-places-said-real-model.task.ts";
import search from "./no-search-said-real-model.task.ts";
import social from "./no-social-said-real-model.task.ts";
import video from "./no-video-search-said-real-model.task.ts";
import orders from "./page-orders-real-model.task.ts";
import open from "./places-open-real-model.task.ts";
import { tier2Runs } from "./runs-tier2.ts";
import found from "./search-found-real-model.task.ts";
import wall from "./wall-said-plainly-real-model.task.ts";

describe("[P10] the tier-2 search, browser and media tasks under the scripted fake", () => {
  for (const task of [orders, wall, search, places, image, video, social, found, open, made]) {
    it(`${task.id} is a P10 task of tier ${task === image ? 1 : 2}`, () => {
      expect([task.cluster, task.tier]).toEqual(["P10", task === image ? 1 : 2]);
    });
    runTask(task as never, p10SlotHarness(tier2Runs[task.id]!()));
  }
});
