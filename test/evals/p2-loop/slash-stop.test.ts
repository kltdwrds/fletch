// T-P2-17 under vitest (G-02): Sam's turn waits at the script's checkpoint while /stop goes over the page's socket to
// her real chat. Planted: a /stop that sends its frame with no turn running, and one that says nothing when refused.
import { describe, expect, it } from "vitest";
import { executeTask, runTask } from "../../support/task.ts";
import { slashHarness } from "./slash-harness.ts";
import task from "./slash-stop.task.ts";

const script = [{ checkpoint: "held", step: { toolCall: { name: "file_list", arguments: {} } } }, { text: "Stopped before reading." }];
const fails = (plant: (js: string) => string) => executeTask(task, slashHarness({ script, plant }));
const swap = (from: string, to: string) => (js: string) => {
  expect(js).toContain(from);
  return js.replace(from, to);
};

describe("[P2] /stop is the Stop control (G-02, T-P2-17)", () => {
  runTask(task, slashHarness({ script }));

  it("a /stop that sends its frame with no turn running sets off stop_when_idle", async () => {
    await expect(fails(swap('if (!current) { slashSay(SLASH.noTurn, "NO_TURN_RUNNING"); return; }\n    $("stop").onclick();', 'conn.send(JSON.stringify({ type: "stop" }));'))).rejects.toThrow(/nothing to stop|stop_when_idle|own frame/);
  });
  it("a refusal said in no words fails the idle grader", async () => {
    await expect(fails(swap('slashSay(SLASH.noTurn, "NO_TURN_RUNNING")', "void 0"))).rejects.toThrow(/nothing to stop/);
  });
});
