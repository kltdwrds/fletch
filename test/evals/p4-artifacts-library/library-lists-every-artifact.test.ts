// T-P4-11 under vitest: Sam's Library in hermetic Chromium through `harness-library.ts`. `P4_SHOTS` names a directory
// to keep each read's capture in.
import { afterAll, describe, vi } from "vitest";
import { runTask } from "../../support/task.ts";
import { p4LibraryHarness } from "./harness-library.ts";
import task from "./library-lists-every-artifact.task.ts";

// Two widths of section picks, a sort and three menus in Chromium: past the default 5 s on a loaded run.
vi.setConfig({ testTimeout: 60_000 });
const h = p4LibraryHarness(process.env.P4_SHOTS ? { shots: process.env.P4_SHOTS } : {});
afterAll(() => h.close());

describe("[P4] P4 Library: T-P4-11", () => {
  runTask(task, h);
});
