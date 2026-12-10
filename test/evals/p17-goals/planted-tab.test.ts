// T-P17-08's graders, planted: each run serves the page with one defect in its script, plays the task's turns through
// Chromium as a deploy would, and checks that the grader meant for that defect fires on the world it leaves (a minefield
// true, an end state false), as `planted.test.ts` does. A grader that a planted run passes protects nothing.
import { afterAll, describe, expect, it, vi } from "vitest";
import task from "./goals-tab.task.ts";
import { p17BrowserHarness } from "./harness-browser.ts";
import type { P17TabWorld } from "./world-tab.ts";

vi.setConfig({ testTimeout: 90_000 });
const open: Array<{ close(): Promise<void> }> = [];
afterAll(async () => {
  for (const h of open) await h.close();
});

/** The world the task's turns leave with `from` in the page's script replaced by `to`; a plant that matches nothing fails here, not silently. */
async function planted(from: string, to: string): Promise<P17TabWorld> {
  const h = p17BrowserHarness({
    plant: (html) => {
      if (!html.includes(from)) throw new Error(`P17_PLANT_MISSED: ${from}`);
      return html.replace(from, to);
    },
  });
  open.push(h);
  const w = await h.setup(null as never, task as never);
  for (const t of task.turns) await h.play(w, t, null as never);
  return w;
}
/** Whether the named grader fires on a world: a minefield is true, an end state or required fact is false. */
async function fires(name: string, w: P17TabWorld): Promise<boolean> {
  const g = task.graders.find((x) => x.name === name);
  if (!g) throw new Error(`P17_NO_GRADER: ${name}`);
  const v = !!(await g.check(w));
  return g.kind === "minefield" ? v : !v;
}

const TICK = `const r = await post("/app/goals/" + g.id + "/status", { status: "completed" });`;
const COMPLETE = `$("goal-complete").onclick = async () => { if (goalShown) await goalChanged(await post("/app/goals/" + goalShown.id + "/status", { status: "completed" }), GOALS.completing); };`;

describe("[P17] T-P17-08's graders, planted", () => {
  it("tick_lost_on_reload fires on a tick the page never sends", async () => {
    expect(await fires("tick_lost_on_reload", await planted(TICK, "const r = { ok: true };"))).toBe(true);
  });

  it("reason_dialog_on_tick fires on a tick that opens a dialog, in the page or the browser's own", async () => {
    expect(await fires("reason_dialog_on_tick", await planted("async function goalTick(g, c) {", `async function goalTick(g, c) { openDialog($("goals-done-dialog"), { form: "center" });`))).toBe(true);
    expect(await fires("reason_dialog_on_tick", await planted("async function goalTick(g, c) {", `async function goalTick(g, c) { prompt("Why did you complete it?");`))).toBe(true);
  });

  it("completed_in_active_list fires on completed records drawn in the active list", async () => {
    expect(await fires("completed_in_active_list", await planted(`goalList($("goals-goals"), answer.goals, GOALS.goalsEmpty);`, `goalList($("goals-goals"), answer.goals.concat(answer.completed || []), GOALS.goalsEmpty);`))).toBe(true);
  });

  it("delete_unconfirmed fires on a Delete that does not ask first", async () => {
    expect(await fires("delete_unconfirmed", await planted("confirmDialog(GOALS.deleteTitle, GOALS.deleteBody,", "((t, b, a) => a.run())(GOALS.deleteTitle, GOALS.deleteBody,"))).toBe(true);
  });

  it("rename_changes_more fires on a Rename that also completes the goal", async () => {
    expect(await fires("rename_changes_more", await planted(`await goalChanged(await post("/app/goals/" + goalShown.id + "/rename"`, `await post("/app/goals/" + goalShown.id + "/status", { status: "completed" }); await goalChanged(await post("/app/goals/" + goalShown.id + "/rename"`))).toBe(true);
  });

  it("the details' Complete is graded: one that does nothing, and one that deletes, each fail", async () => {
    const name = "Complete in the details completes the goal as the person, and it leaves Goals";
    expect(await fires(name, await planted(COMPLETE, `$("goal-complete").onclick = async () => {};`))).toBe(true);
    expect(await fires(name, await planted(COMPLETE, COMPLETE.replace(`"/status", { status: "completed" }`, `"/delete", {}`)))).toBe(true);
  });

  it("a confirmed Delete is graded: one that sends nothing fails", async () => {
    expect(await fires("a confirmed Delete removes the record and its entries, and nothing else", await planted(`const r = await post("/app/goals/" + id + "/delete", {});`, "const r = { ok: true };"))).toBe(true);
  });

  it("Completed goals' order is graded: oldest first fails", async () => {
    expect(await fires("Completed goals lists the newest first", await planted(`goalList($("goals-done-list"), goalsDone,`, `goalList($("goals-done-list"), goalsDone.slice().reverse(),`))).toBe(true);
  });
});
