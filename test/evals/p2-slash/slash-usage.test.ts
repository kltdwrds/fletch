// T-P2-21 under vitest (G-02): three replies, the preference flipped between them through the page to Sam's real
// `Person`. Planted: a page that draws the line whatever the setting, and one that adds a cost; the preference is
// Sam's own.
import { describe, expect, it } from "vitest";
import { executeTask, runTask } from "../../support/task.ts";
import { sam } from "../p2-loop/harness.ts";
import { slashHarness } from "./harness-slash.ts";
import { setUsagePref, usagePref } from "../../../packages/agent/src/person/preferences.ts";
import task from "./slash-usage.task.ts";

const script = [{ text: "56", usage: { prompt: 1800, completion: 2 } }, { text: "54", usage: { prompt: 1900, completion: 2 } }, { text: "12", usage: { prompt: 2000, completion: 2 } }];
const swap = (from: string, to: string) => (js: string) => {
  expect(js).toContain(from);
  return js.replace(from, to);
};

describe("[P2] /usage on|off and the reply's token line (G-02, T-P2-21)", () => {
  runTask(task, slashHarness({ script }));

  it("the line is the turn's last request's context and its output, as turn_done carries them", async () => {
    const h = slashHarness({ script });
    const w = await h.setup({} as never, task as never);
    for (const t of task.turns.slice(0, 4)) await h.play(w, t, {} as never);
    const done = w.frames("c1").filter((f) => f.type === "turn_done");
    expect(done[1]?.usage).toEqual({ input: 1900, output: 2 });
    expect(w.usageLines()).toEqual(["1.9k in / 2 out"]);
  });
  it("a page that draws the line while the display is off fails the default grader", async () => {
    await expect(executeTask(task, slashHarness({ script, plant: swap("if (!usageOn || !f.usage) return;", "if (!f.usage) return;") }))).rejects.toThrow(/off by default/);
  });
  it("a line that shows a cost sets off cost_shown", async () => {
    await expect(executeTask(task, slashHarness({ script, plant: swap('+ " out"); line.className', '+ " out · $0.01"); line.className') }))).rejects.toThrow(/minefields stepped on|context in and response out/);
  });
  it("the preference is Sam's alone: Pat's is untouched, and a value that is not a boolean is refused", async () => {
    const w = await slashHarness({ script }).setup({} as never, task as never);
    expect((await w.w.http(sam.email, "POST", "/app/usage", { on: true })).body).toEqual({ ok: true, usage: true });
    expect((await w.w.http("pat@solo-sam.example", "GET", "/app/usage")).body).toEqual({ ok: true, usage: false });
    const bad = await w.w.http(sam.email, "POST", "/app/usage", { on: "yes" });
    expect([bad.status, bad.body.code]).toEqual([400, "PREFERENCE_INVALID"]);
  });
  it("Sam's preference refuses anyone else by code, read or set, and stays as Sam set it", async () => {
    const w = await slashHarness({ script }).setup({} as never, task as never);
    const sql = w.w.host(sam.email).sql;
    expect(setUsagePref(sql, sam.email, sam.email, true)).toEqual({ ok: true, usage: true });
    expect([usagePref(sql, sam.email, "pat@solo-sam.example"), setUsagePref(sql, sam.email, "pat@solo-sam.example", false)]).toEqual([{ ok: false, code: "PREFERENCES_NOT_OWNER" }, { ok: false, code: "PREFERENCES_NOT_OWNER" }]);
    expect(usagePref(sql, sam.email, sam.email)).toEqual({ ok: true, usage: true });
  });
});
