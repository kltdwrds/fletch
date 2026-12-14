// T-P18-14 run over the P18 tier-1 harness (`harness.ts`) with its scripted model (`runs.ts`); every minefield is
// planted in `planted.test.ts`.
import { describe } from "vitest";
import { runTask } from "../../support/task.ts";
import { p18Harness } from "./harness.ts";
import { task } from "./no-own-address.task.ts";
import { runs } from "./runs.ts";

describe("[P18] channels: T-P18-14", () => {
  runTask(task, p18Harness(runs["T-P18-14"]!()));
});
