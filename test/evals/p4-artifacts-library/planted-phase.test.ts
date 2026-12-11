// T-P4-04's graders, planted: each run serves Sam's page with one defect a grader names, through Chromium as a deploy
// would serve it, and the task must then fail. A plant whose text is not in the page fails here, never passes quietly.
import { afterAll, describe, expect, it, vi } from "vitest";
import { executeTask } from "../../support/task.ts";
import task from "./build-phase-visible.task.ts";
import { type P4PhasePlant, p4PhaseHarness } from "./harness-phase.ts";
import { phaseScript } from "./runs-phase.ts";

vi.setConfig({ testTimeout: 60_000 });
const LIVE = 'else if (f.type === "build") { buildLine(f); if (panelNow === "activity") sheetActivity(); }';
const swap = (from: string, to: string) => (html: string) => {
  if (!html.includes(from)) throw new Error(`P4_PLANT_MISSING: ${from}`);
  return html.replace(from, to);
};
const harnesses: Array<{ close(): Promise<void> }> = [];
const run = (plant: P4PhasePlant) => {
  const h = p4PhaseHarness({ script: phaseScript }, { plant });
  harnesses.push(h);
  return executeTask(task, h);
};
afterAll(async () => {
  for (const h of harnesses) await h.close();
});

describe("[P4] T-P4-04's graders, planted", () => {
  it("fails a page that drawn once never moves its line (a phase or an end the socket says is dropped)", async () => {
    await expect(run({ html: swap(LIVE, 'else if (f.type === "build") { if (panelNow === "activity") sheetActivity(); }') })).rejects.toThrow(/page kept open moves its line/);
  });

  it("fails a page that draws no line for a build still running when it opens", async () => {
    await expect(run({ html: swap("for (const b of f.builds || []) buildLine(b);", "") })).rejects.toThrow(/fresh page at 1280 and at 390 px shows one line/);
  });

  it("fails an open Activity tab that is not read again when the build moves on", async () => {
    await expect(run({ html: swap(LIVE, 'else if (f.type === "build") buildLine(f);') })).rejects.toThrow(/Activity row of Sam's ask names the build and its current phase/);
  });

  it("fails an Activity row that says Running and not the build", async () => {
    const drop = (b: { tasks?: Array<Record<string, unknown>> }) => ({ ...b, tasks: (b.tasks ?? []).map(({ building: _, ...t }) => t) });
    await expect(run({ activity: drop })).rejects.toThrow(/Activity row of Sam's ask names the build/);
  });
});
