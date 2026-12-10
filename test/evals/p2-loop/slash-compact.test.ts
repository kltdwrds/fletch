// T-P2-18 under vitest (G-02): two exchanges seeded, then /compact through the page to the real compact route; the
// fake model writes the summary. Planted: a /compact the page runs while a turn is shown working.
import { describe, expect, it } from "vitest";
import { executeTask, runTask } from "../../support/task.ts";
import { slashHarness } from "./harness-slash.ts";
import task from "./slash-compact.task.ts";

const script = [{ text: "The boiler is booked." }, { text: "The gutters are next week." }, { text: "Sam booked the boiler and asked about the gutters." }, { checkpoint: "held", step: { text: "The third is the fence." } }];
const seed = ["Book the boiler service.", "When are the gutters done?"];
const swap = (from: string, to: string) => (js: string) => {
  expect(js).toContain(from);
  return js.replace(from, to);
};

describe("[P2] /compact compacts now and keeps every row (G-02, T-P2-18)", () => {
  runTask(task, slashHarness({ script, seed }));

  it("a page that skips its working check still reaches the chat, which refuses: the refusal is said", async () => {
    // The chat's own TURN_IN_PROGRESS stands behind the page's: a page that asks anyway still says the refusal in words.
    await executeTask(task, slashHarness({ script, seed, plant: swap('if (current) { slashSay(cmd === "compact"', 'if (false) { slashSay(cmd === "compact"') }));
  });
  it("a refusal said as compacted fails the busy grader", async () => {
    await expect(executeTask(task, slashHarness({ script, seed, plant: swap('slashSay(cmd === "compact" ? SLASH.compactBusy', 'slashSay(cmd === "compact" ? SLASH.compacted') }))).rejects.toThrow(/refused in a sentence/);
  });
});
