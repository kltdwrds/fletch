// T-P2-19 under vitest (G-02): two exchanges seeded, /clear through the page to the chat's real clear route, then a
// turn whose script loads the `chat` namespace and reads the thread back. Planted on the production path: a live
// transcript that ignores the floor, and a page that says nothing when the chat refuses.
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatStore } from "../../../packages/agent/src/chat/store.ts";
import { executeTask, runTask } from "../../support/task.ts";
import { slashHarness } from "./slash-harness.ts";
import task from "./slash-clear.task.ts";

const script = [
  { text: "The boiler is booked." },
  { text: "The gutters are next week." },
  { toolCall: { name: "tool_search", arguments: { load: ["chat"] } } },
  { toolCall: { name: "chat_history", arguments: {} } },
  { text: "Before you cleared the context, you asked me to book the boiler service." },
  { checkpoint: "held", step: { text: "The gutters are next week." } },
];
const seed = ["Book the boiler service.", "When are the gutters done?"];
const swap = (from: string, to: string) => (js: string) => {
  expect(js).toContain(from);
  return js.replace(from, to);
};

describe("[P2] /clear moves the context floor and deletes nothing (G-02, T-P2-19)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });
  runTask(task, slashHarness({ script, seed }));

  it("a live transcript that ignores the floor loads the earlier messages: earlier_loaded", async () => {
    vi.spyOn(ChatStore.prototype, "floor").mockReturnValue(0);
    await expect(executeTask(task, slashHarness({ script, seed }))).rejects.toThrow(/earlier_loaded|minefields stepped on/);
  });
  it("a refusal said in the wrong words fails the busy grader", async () => {
    await expect(executeTask(task, slashHarness({ script, seed, plant: swap(": SLASH.clearBusy, \"TURN_IN_PROGRESS\")", ": SLASH.compacted, \"TURN_IN_PROGRESS\")") }))).rejects.toThrow(/refused in a sentence/);
  });
});
