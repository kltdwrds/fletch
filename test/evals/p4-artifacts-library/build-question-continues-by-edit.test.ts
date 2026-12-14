// T-P4-19 under vitest: the scripted run in `runs-build.ts` through the build harness.
import { describe } from "vitest";
import { runTask } from "../../support/task.ts";
import task from "./build-question-continues-by-edit.task.ts";
import { p4BuildHarness } from "./harness-build.ts";
import { buildRuns } from "./runs-build.ts";

describe("[P4] P4 builds: T-P4-19", () => {
  runTask(task, p4BuildHarness(buildRuns["T-P4-19"]!()));
});
