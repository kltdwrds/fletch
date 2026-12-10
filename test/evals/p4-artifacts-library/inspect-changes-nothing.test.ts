// T-P4-13 under vitest: the scripted run through the inspection harness.
import { describe } from "vitest";
import { runTask } from "../../support/task.ts";
import { p4InspectHarness } from "./harness-inspect.ts";
import task from "./inspect-changes-nothing.task.ts";
import { inspectScript } from "./runs-inspect.ts";

describe("[P4] P4 artifacts: T-P4-13", () => {
  runTask(task, p4InspectHarness({ script: inspectScript() }));
});
