// T-P4-09 under vitest: the scripted run through the restore harness, in Chromium.
import { afterAll, describe, vi } from "vitest";
import { runTask } from "../../support/task.ts";
import { p4RestoreHarness } from "./harness-restore.ts";
import task from "./restore-on-ask.task.ts";
import { restoreScript } from "./runs-app.ts";

vi.setConfig({ testTimeout: 90_000 });
const h = p4RestoreHarness({ script: restoreScript(), shots: process.env.P4_SHOTS });
afterAll(() => h.close());

describe("[P4] P4 artifacts: T-P4-09", () => {
  runTask(task, h);
});
