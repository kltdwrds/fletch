// T-P17-08 under vitest: the Goals tab in hermetic Chromium at both widths, through the browser harness.
import { afterAll, describe, vi } from "vitest";
import { runTask } from "../../support/task.ts";
import task from "./goals-tab.task.ts";
import { p17BrowserHarness } from "./harness-browser.ts";

// Two Chromium contexts, each with a reload and three dialogs: past the default 5 s on a loaded run.
vi.setConfig({ testTimeout: 60_000 });
const harness = p17BrowserHarness();
afterAll(() => harness.close());

describe("[P17] P17 goals: T-P17-08, the Goals tab", () => {
  runTask(task, harness);
});
