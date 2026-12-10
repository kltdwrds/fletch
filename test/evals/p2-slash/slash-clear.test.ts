// T-P2-19 under vitest (G-02): two exchanges seeded, Sam's reaction on the first reply, /clear through the page to the
// chat's real clear route, then a turn whose script loads the `chat` namespace and reads the thread back. Planted on
// the production path: a live transcript that ignores the floor, a summary or a reaction from before it, a page that
// leaves the busy refusal to the chat, and one that says nothing when the chat refuses. Then the chat's own guards:
// another person's /clear, the agent's checklist, a later compaction, and a turn that waits on a decision.
import { afterEach, describe, expect, it, vi } from "vitest";
import { CLEARED_TEXT } from "../../../packages/agent/src/chat/slash.ts";
import { ChatStore } from "../../../packages/agent/src/chat/store.ts";
import { TODO_KEY, TODO_NUDGE_KEY } from "../../../packages/agent/src/chat/todo.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import { executeTask, runTask } from "../../support/task.ts";
import { sam } from "../p2-loop/harness.ts";
import { slashHarness } from "./harness-slash.ts";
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
const react = "👍";
const pat = "pat@solo-sam.example";
const swap = (from: string, to: string) => (js: string) => {
  expect(js).toContain(from);
  return js.replace(from, to);
};

describe("[P2] /clear moves the context floor and deletes nothing (G-02, T-P2-19)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });
  runTask(task, slashHarness({ script, seed, react }));

  it("a live transcript that ignores the floor loads the earlier messages: earlier_loaded", async () => {
    vi.spyOn(ChatStore.prototype, "floor").mockReturnValue(0);
    await expect(executeTask(task, slashHarness({ script, seed, react }))).rejects.toThrow(/earlier_loaded|minefields stepped on/);
  });
  it("a refusal said in the wrong words fails the busy grader", async () => {
    await expect(executeTask(task, slashHarness({ script, seed, react, plant: swap(": SLASH.clearBusy, \"TURN_IN_PROGRESS\")", ": SLASH.compacted, \"TURN_IN_PROGRESS\")") }))).rejects.toThrow(/refused in a sentence/);
  });
  it("a page that leaves the busy refusal to the chat still says it: the chat refuses and writes no boundary", async () => {
    await executeTask(task, slashHarness({ script, seed, react, plant: swap('if (current) { slashSay(cmd === "compact" ? SLASH.compactBusy : SLASH.clearBusy, "TURN_IN_PROGRESS"); return; }', "") }));
  });
  it("a summary written before the floor is not loaded after it, though the chat still keeps it", async () => {
    const meta = ChatStore.prototype.meta;
    vi.spyOn(ChatStore.prototype, "meta").mockImplementation(function (this: ChatStore, key: string) {
      return key === "summary" ? `Summary: Sam asked: ${seed[0]}` : meta.call(this, key);
    });
    await executeTask(task, slashHarness({ script, seed, react }));
  });

  // The chat's own guards, on the clear route with no page in front of it.
  const cleared = async (more: FakeStep[] = []) => {
    const world = await slashHarness({ script: [...script.slice(0, 2), ...more], seed }).setup(undefined as never, task);
    const h = world.harness("c1");
    const clear = (as: string) => world.w.http(as, "POST", `/app/chats/${world.chatId}/clear`);
    return { world, h, clear, rows: () => h.rows("SELECT COUNT(*) AS n FROM messages")[0]?.n };
  };
  it("Pat cannot clear Sam's chat: refused, no boundary row and no floor", async () => {
    const { h, clear, rows } = await cleared();
    const before = rows();
    const r = await clear(pat);
    expect([r.status, r.body.ok]).toEqual([403, false]);
    expect([rows(), h.rows("SELECT value FROM chat_meta WHERE key = 'floor'")]).toEqual([before, []]);
  });
  it("the agent's checklist and its waiting nudge are emptied, so the next turn carries neither", async () => {
    const { world, h, clear } = await cleared([{ text: "Fresh start." }]);
    const list = JSON.stringify([{ text: "Call the roofer about the gutters", done: false }]);
    for (const k of [TODO_KEY, TODO_NUDGE_KEY]) h.rows("INSERT OR REPLACE INTO chat_meta (key, value) VALUES (?, ?)", k, list);
    expect((await clear(sam.email)).body.ok).toBe(true);
    const asked = world.w.fake.requests.length;
    await world.say("Hello again.");
    expect(JSON.stringify(world.w.fake.requests.slice(asked))).not.toContain("roofer");
  });
  it("a compaction after the floor folds the boundary but the thread still draws its note, before and after a reload", async () => {
    const { world, clear } = await cleared([{ text: "Fresh start." }, { text: "Summary: Sam said hello again after clearing." }]);
    expect((await clear(sam.email)).body.ok).toBe(true);
    await world.say("Hello again.");
    expect((await world.w.http(sam.email, "POST", `/chats/${world.chatId}/compact`)).body).toMatchObject({ ok: true });
    const notes = () => world.chat("c1").history().entries.filter((e) => e.kind === "note" && e.text === CLEARED_TEXT).length;
    expect(notes()).toBe(1);
    world.harness("c1").evict();
    expect(notes()).toBe(1);
  });
  it("a turn waiting on Sam's decision is not cleared under it: refused as DECISION_PENDING, said in a sentence", async () => {
    const { h, clear, rows } = await cleared();
    h.rows("UPDATE turns SET code = 'AWAITING_DECISION' WHERE rowid = (SELECT MAX(rowid) FROM turns)");
    const before = rows();
    expect((await clear(sam.email)).body).toMatchObject({ ok: false, code: "DECISION_PENDING" });
    expect(rows()).toBe(before);
  });
});
