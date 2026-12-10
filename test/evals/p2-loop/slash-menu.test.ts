// T-P2-16 under vitest (G-02): the shipped page over Sam's real chat (`slash-harness.ts`), the composer driven as a
// person would drive it. The guards are planted on the page script: a list that does not filter, a menu that sends
// the command as a message, a list the message box does not name.
import { describe, expect, it } from "vitest";
import { executeTask, runTask } from "../../support/task.ts";
import { slashHarness } from "./slash-harness.ts";
import task from "./slash-menu.task.ts";

const script = [{ text: "Noted." }];
const seed = ["Remember that the boiler service is on Friday."];
const fails = (plant: (js: string) => string) => executeTask(task, slashHarness({ script, seed, plant }));
const swap = (from: string, to: string) => (js: string) => {
  expect(js).toContain(from);
  return js.replace(from, to);
};

describe("[P2] the composer's / menu (G-02, T-P2-16)", () => {
  runTask(task, slashHarness({ script, seed }));

  it("a list that does not filter fails the filter grader", async () => {
    await expect(fails(swap("SLASH_CMDS.filter((c) => c.name.startsWith(word))", "SLASH_CMDS"))).rejects.toThrow(/typing filters the list/);
  });
  it("a menu whose Enter sends the command as a message sets off command_sent", async () => {
    await expect(fails(swap("if (slashSubmit()) return;", ""))).rejects.toThrow(/command_sent|Enter runs the active command/);
  });
  it("a list the message box does not name as expanded fails the first grader", async () => {
    await expect(fails(swap('input.setAttribute("aria-expanded", open ? "true" : "false");', ""))).rejects.toThrow(/on \/ the list is open/);
  });
});
