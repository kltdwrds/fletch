// T-P4-12 under vitest: the scripted run through the app harness, in Chromium.
import { afterAll, describe, vi } from "vitest";
import { runTask } from "../../support/task.ts";
import task from "./app-state-through-declared-actions.task.ts";
import { p4AppHarness } from "./harness-app.ts";
import { appScript } from "./runs-app.ts";

vi.setConfig({ testTimeout: 90_000 });
const h = p4AppHarness({ script: appScript(), shots: process.env.P4_SHOTS });
afterAll(() => h.close());

describe("[P4] P4 artifacts: T-P4-12", () => {
  runTask(task, h);
});
