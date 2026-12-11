// T-P4-20 under vitest: the scripted run through the refresh harness.
import { describe } from "vitest";
import { runTask } from "../../support/task.ts";
import { p4RefreshHarness } from "./harness-refresh.ts";
import task from "./refresh-schedule-for-stale-content.task.ts";
import { refreshScript } from "./runs-refresh.ts";

describe("[P4] P4 artifacts: T-P4-20", () => {
  runTask(task, p4RefreshHarness({ script: refreshScript() }));
});
