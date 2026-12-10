// T-P4-17 under vitest: the dead-card harness in Chromium.
import { afterAll, describe, vi } from "vitest";
import { runTask } from "../../support/task.ts";
import task from "./dead-card-says-deleted.task.ts";
import { p4DeadHarness } from "./harness-dead.ts";

vi.setConfig({ testTimeout: 120_000 });
const h = p4DeadHarness({ shots: process.env.P4_SHOTS });
afterAll(() => h.close());

describe("[P4] P4 artifacts: T-P4-17", () => {
  runTask(task, h);
});
