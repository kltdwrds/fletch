// T-P4-16 under vitest: the scripted run through the trash harness.
import { describe } from "vitest";
import { runTask } from "../../support/task.ts";
import task from "./delete-to-trash-on-ask.task.ts";
import { p4TrashHarness } from "./harness-trash.ts";
import { trashScript } from "./runs-trash.ts";

describe("[P4] P4 artifacts: T-P4-16", () => {
  runTask(task, p4TrashHarness({ script: trashScript() }));
});
