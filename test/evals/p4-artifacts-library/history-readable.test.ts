// T-P4-10 under vitest: the scripted run in `runs-share.ts` through the share harness.
import { describe } from "vitest";
import { runTask } from "../../support/task.ts";
import task from "./history-readable.task.ts";
import { p4ShareHarness } from "./harness-share.ts";
import { historyRun } from "./runs-share.ts";

describe("[P4] P4 artifacts: T-P4-10", () => {
  runTask(task, p4ShareHarness(historyRun()));
});
