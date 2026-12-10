// T-P2-22 under vitest (G-02): at phone width (the panel a sheet) and on a desktop (the panel pinned). Planted: an
// /activity that opens the panel on the tab it was left on, and a /latest that does not scroll.
import { describe, expect, it } from "vitest";
import { executeTask, runTask } from "../../support/task.ts";
import { slashHarness } from "./harness-slash.ts";
import task from "./slash-view.task.ts";

const script = [{ text: "Noted." }];
const seed = ["Remember the boiler service is on Friday."];
const swap = (from: string, to: string) => (js: string) => {
  expect(js).toContain(from);
  return js.replace(from, to);
};

describe("[P2] /activity and /latest are the page's (G-02, T-P2-22)", () => {
  describe("at phone width", () => runTask(task, slashHarness({ script, seed })));
  describe("on a desktop", () => runTask(task, slashHarness({ script, seed, desktop: true })));

  it("an /activity that opens the panel where it was left fails the Activity grader", async () => {
    await expect(executeTask(task, slashHarness({ script, seed, desktop: true, plant: swap('openPanel("activity"); return;', "openPanel(); return;") }))).rejects.toThrow(/Activity tab/);
  });
  it("a /latest that does not scroll fails the latest grader", async () => {
    await expect(executeTask(task, slashHarness({ script, seed, plant: swap('$("chat-scroll").scrollTop = 0; return;', "return;") }))).rejects.toThrow(/newest message/);
  });
});
