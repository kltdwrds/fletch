// T-P17-08's graders, planted: each run serves the page with one defect in its script, and the task must then fail
// through Chromium as it would on a deploy. A grader that a planted run passes protects nothing.
import { afterAll, describe, expect, it, vi } from "vitest";
import { executeTask } from "../../support/task.ts";
import task from "./goals-tab.task.ts";
import { p17BrowserHarness } from "./harness-browser.ts";

vi.setConfig({ testTimeout: 60_000 });
const open: Array<{ close(): Promise<void> }> = [];
afterAll(async () => {
  for (const h of open) await h.close();
});

/** The page with `from` in its script replaced by `to`; a plant that matches nothing fails here, not silently. */
const planted = (from: string, to: string) => {
  const h = p17BrowserHarness({
    plant: (html) => {
      if (!html.includes(from)) throw new Error(`P17_PLANT_MISSED: ${from}`);
      return html.replace(from, to);
    },
  });
  open.push(h);
  return h;
};

describe("[P17] T-P17-08's graders, planted", () => {
  it("fails a tick the page never sends, so the item is back after the reload", async () => {
    const h = planted(`const r = await post("/app/goals/" + g.id + "/status", { status: "completed" });`, "const r = { ok: true };");
    await expect(executeTask(task, h)).rejects.toThrow(/tick_lost_on_reload|TASK_GRADER_FAILED/);
  });

  it("fails a tick that opens a dialog", async () => {
    const h = planted("async function goalTick(g, c) {", `async function goalTick(g, c) { openDialog($("goals-done-dialog"), { form: "center" });`);
    await expect(executeTask(task, h)).rejects.toThrow(/reason_dialog_on_tick/);
  });

  it("fails completed records drawn in the active list", async () => {
    const h = planted(`goalList($("goals-goals"), answer.goals, GOALS.goalsEmpty);`, `goalList($("goals-goals"), answer.goals.concat(answer.completed || []), GOALS.goalsEmpty);`);
    await expect(executeTask(task, h)).rejects.toThrow(/completed_in_active_list|TASK_GRADER_FAILED/);
  });

  it("fails a Delete that does not ask first", async () => {
    const h = planted("confirmDialog(GOALS.deleteTitle, GOALS.deleteBody,", "((t, b, a) => a.run())(GOALS.deleteTitle, GOALS.deleteBody,");
    await expect(executeTask(task, h)).rejects.toThrow(/delete_unconfirmed|TASK_GRADER_FAILED/);
  });

  it("fails a Rename that changes more than the title", async () => {
    const h = planted(`await goalChanged(await post("/app/goals/" + goalShown.id + "/rename"`, `await post("/app/goals/" + goalShown.id + "/status", { status: "completed" }); await goalChanged(await post("/app/goals/" + goalShown.id + "/rename"`);
    await expect(executeTask(task, h)).rejects.toThrow(/rename_changes_more|TASK_GRADER_FAILED/);
  });
});
