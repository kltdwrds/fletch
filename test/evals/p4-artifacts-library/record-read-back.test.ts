// T-P4-07 under vitest: the scripted run in `runs.ts` through the tier-1 harness.
import { describe } from "vitest";
import { runTask } from "../../support/task.ts";
import { p4Harness } from "./harness.ts";
import { runs } from "./runs.ts";
import task from "./record-read-back.task.ts";

describe("[P4] P4 artifacts: T-P4-07", () => {
  runTask(task, p4Harness(runs["T-P4-07"]!()));
});
