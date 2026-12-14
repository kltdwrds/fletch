// T-P4-04 under vitest: the scripted run in `runs-phase.ts`, Sam's page in hermetic Chromium through `harness-phase.ts`.
// `P4_SHOTS` names a directory to keep each read's capture in.
import { afterAll, describe, vi } from "vitest";
import { runTask } from "../../support/task.ts";
import task from "./build-phase-visible.task.ts";
import { p4PhaseHarness } from "./harness-phase.ts";
import { phaseScript } from "./runs-phase.ts";

// Nine page reads in Chromium: past the default 5 s on a loaded run.
vi.setConfig({ testTimeout: 60_000 });
const h = p4PhaseHarness({ script: phaseScript }, process.env.P4_SHOTS ? { shots: process.env.P4_SHOTS } : {});
afterAll(() => h.close());

describe("[P4] P4 builds: T-P4-04", () => {
  runTask(task, h);
});
