// T-P19-08 run over the P19 world (`world.ts`) with its scripted model (`runs-calls.ts`); its minefields are planted in
// `planted-calls.test.ts`.
import { describe } from "vitest";
import { runTask } from "../../support/task.ts";
import { task } from "./calls-refused.task.ts";
import { p19Harness } from "./harness.ts";
import { callRuns } from "./runs-calls.ts";

describe("[P19] calls: T-P19-08", () => {
  runTask(task, p19Harness(callRuns["T-P19-08"]!()));
});
