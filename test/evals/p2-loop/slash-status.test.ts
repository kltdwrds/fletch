// T-P2-20 under vitest (G-02): one exchange seeded, then /status through the page to the chat's real status route,
// which reads the Ledger's model calls of the chat's turns. Planted: a card that gains a cost row, and a status the
// page stores as a message.
import { describe, expect, it } from "vitest";
import { executeTask, runTask } from "../../support/task.ts";
import { sam } from "./harness.ts";
import { slashHarness } from "./slash-harness.ts";
import task from "./slash-status.task.ts";

const script = [{ text: "The boiler is booked.", usage: { prompt: 1800, completion: 12 } }];
const seed = ["Book the boiler service."];
const swap = (from: string, to: string) => (js: string) => {
  expect(js).toContain(from);
  return js.replace(from, to);
};

describe("[P2] /status draws a card with no turn (G-02, T-P2-20)", () => {
  runTask(task, slashHarness({ script, seed }));

  it("the card's session tokens are the Ledger's for this chat's turns", async () => {
    const h = slashHarness({ script, seed });
    const w = await h.setup({} as never, task as never);
    const calls = await w.w.ledger().modelCalls({ person: sam.email });
    const s = (await w.w.http(sam.email, "GET", `/app/chats/${w.chatId}/status`)).body as { session: { input: number; output: number; calls: number } };
    expect(s.session).toEqual({ ok: true, input: calls.reduce((n, r) => n + r.inputTokens, 0), output: calls.reduce((n, r) => n + r.outputTokens, 0), calls: calls.length });
    expect(s.session.calls).toBe(1);
  });
  it("a card that shows a cost sets off cost_shown", async () => {
    await expect(executeTask(task, slashHarness({ script, seed, plant: swap("[C.usage, s.usage === null", '["Cost", "$0.01"], [C.usage, s.usage === null') }))).rejects.toThrow(/minefields stepped on/);
  });
  it("Pat cannot read Sam's chat's status", async () => {
    const w = await slashHarness({ script, seed }).setup({} as never, task as never);
    const r = await w.w.http("pat@solo-sam.example", "GET", `/app/chats/${w.chatId}/status`);
    expect([r.status, r.body.code]).toEqual([403, "CHAT_NOT_OWNER"]);
  });
});
