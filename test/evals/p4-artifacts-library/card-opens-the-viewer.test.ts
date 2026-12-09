// T-P4-05 under vitest: the scripted run in `runs-viewer.ts`, Sam's page in hermetic Chromium through `harness-viewer.ts`.
// `P4_SHOTS` names a directory to keep each read's capture in.
import { afterAll, describe, vi } from "vitest";
import { runTask } from "../../support/task.ts";
import task from "./card-opens-the-viewer.task.ts";
import { p4ViewerHarness } from "./harness-viewer.ts";
import { viewerRuns } from "./runs-viewer.ts";

// Pages opened, read and reloaded in Chromium at two widths: past the default 5 s on a loaded run.
vi.setConfig({ testTimeout: 60_000 });
const h = p4ViewerHarness(viewerRuns["T-P4-05"]!(), process.env.P4_SHOTS ? { shots: process.env.P4_SHOTS } : {});
afterAll(() => h.close());

describe("[P4] P4 viewer: T-P4-05", () => {
  runTask(task, h);
});
