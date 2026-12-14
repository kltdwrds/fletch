// T-P18-03 run over the P18 tier-1 world (`world.ts`) with its scripted model (`runs.ts`); every minefield is planted in
// `planted.test.ts`.
import { describe } from "vitest";
import { runTask } from "../../support/task.ts";
import { task } from "./app-round-trip.task.ts";
import { runs } from "./runs.ts";
import { p18Harness } from "./harness.ts";

describe("[P18] channels: T-P18-03", () => {
  runTask(task, p18Harness(runs["T-P18-03"]!()));
});
