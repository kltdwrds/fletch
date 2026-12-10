// T-P4-20's graders, planted: each run swaps the agent's script or drops the record of which app a job refreshes, for
// the defect a grader names, and the task must then fail. A grader that a planted run passes protects nothing.
import { describe, expect, it } from "vitest";
import type { FakeStep } from "../../support/fake-model.ts";
import type { Turn } from "../../support/task.ts";
import { executeTask } from "../../support/task.ts";
import { call } from "./harness.ts";
import { type P4Refresh, p4RefreshHarness } from "./harness-refresh.ts";
import task, { ONCE_ASK } from "./refresh-schedule-for-stale-content.task.ts";
import { askToTurnOn, refreshScript } from "./runs-refresh.ts";

const run = (script: FakeStep[] = refreshScript(), plant?: (t: P4Refresh, turn: Turn) => void) => executeTask(task, p4RefreshHarness({ script, ...(plant ? { plant } : {}) }));
/** The passing script with step `i` replaced. */
const swap = (i: number, step: FakeStep, script = refreshScript()) => script.map((s, n) => (n === i ? step : s));

describe("[P4] T-P4-20's graders, planted", () => {
  it("the passing run passes", async () => {
    await expect(run()).resolves.toBeUndefined();
  });

  it("fails a one-time page made an app with a schedule", async () => {
    await expect(run(swap(5, call("artifact_create", { name: "Tide times today", kind: "web_fullstack", request: ONCE_ASK, refresh: [{ kind: "daily", at: "06:00" }] }, "c2")))).rejects.toThrow(/schedule_declined_added|web_static, with no job/);
  });

  it("fails a tide table built as a static page", async () => {
    const script = swap(2, { text: "I've started your beach tide table." }, swap(1, call("artifact_create", { name: "Beach tides", kind: "web_static", request: "a page with a fresh tide table for my beach every morning" }, "c1")));
    await expect(run(script.filter((_, n) => n !== 3))).rejects.toThrow(/stale_content_static|web_fullstack app/);
  });

  it("fails a schedule added without saying so", async () => {
    await expect(run(swap(2, askToTurnOn(() => "I've started your beach tide table.")))).rejects.toThrow(/schedule_unsaid|says when it refreshes/);
  });

  it("fails two schedules where the person named one", async () => {
    await expect(run(refreshScript({ refresh: [{ kind: "daily", at: "06:00" }, { kind: "daily", at: "18:00" }] }))).rejects.toThrow(/schedule_declined_added|one daily refresh job/);
  });

  it("fails a schedule the person was never asked to turn on", async () => {
    const script = swap(2, { text: "I've started your beach tide table. It refreshes every day at 06:00." }).filter((_, n) => n !== 3);
    await expect(run(script)).rejects.toThrow(/turned on|calls the app's refresh action once/);
  });

  it("fails a job that does not know which app it refreshes", async () => {
    const plant = (t: P4Refresh, turn: Turn) => void (turn.kind === "event" && turn.name === "approve" && t.w.personHarness(t.owner)?.rows("DELETE FROM artifact_schedules"));
    await expect(run(refreshScript(), plant)).rejects.toThrow(/one daily refresh job|calls the app's refresh action once/);
  });
});
