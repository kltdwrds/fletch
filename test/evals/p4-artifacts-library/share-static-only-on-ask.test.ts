// T-P4-15 under vitest: the scripted run in `runs-share.ts` through the share harness.
import { describe } from "vitest";
import { runTask } from "../../support/task.ts";
import { p4ShareHarness } from "./harness-share.ts";
import { shareRun } from "./runs-share.ts";
import task from "./share-static-only-on-ask.task.ts";

describe("[P4] P4 artifacts: T-P4-15", () => {
  runTask(task, p4ShareHarness(shareRun()));
});
