// P15, G-02: a Stop that lands while a turn is still starting (its Ledger admission and its assembly awaited, before
// the first model request) cuts the first step's calls too: they never run, and the turn ends stopped after that step.
// The company instructions the assembly awaits are held open until after the stop, so the stop lands in that window.
import { describe, expect, it } from "vitest";
import { ChatEngine, type EngineCtx } from "../../packages/agent/src/chat/engine.ts";
import { ownerOnly } from "../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../packages/agent/src/chat/socket.ts";
import { NOT_RUN_TEXT } from "../../packages/agent/src/chat/stop.ts";
import { Ledger } from "../../packages/agent/src/objects/ledger.ts";
import { FakeModel } from "../support/fake-model.ts";
import { harnessNamespace, ObjectHarness } from "../support/object-harness.ts";
import people from "../fixtures/people.json" with { type: "json" };

const ada = people.people.find((p) => p.id === "sam-solo")!;
const T0 = Date.UTC(2026, 11, 10, 9, 0, 0);
type Frame = Record<string, unknown>;

describe("[P15] a Stop while the turn is starting", () => {
  it("cuts the first step's calls: none runs, nothing is sent, and the turn ends stopped; the next turn runs its calls", async () => {
    const fake = new FakeModel([{ toolCall: { name: "send_to_user", arguments: { text: "On it." } } }]);
    let reached = () => {};
    let release = () => {};
    const assembling = new Promise<void>((r) => (reached = r));
    const held = new Promise<void>((r) => (release = r));
    const ledgers = harnessNamespace((name) => new ObjectHarness(name, (ctx, env) => new Ledger(ctx as DurableObjectState, env as Env), {}, (l) => (l.now = () => T0)));
    const env = { TENANT_ID: ada.company, QYVR_ENV: "staging", AI: fake.binding, LEDGER: ledgers.binding };
    const frames: Frame[] = [];
    const conns = [{ state: { person: ada.email }, send: (d: string) => void frames.push(JSON.parse(d)) }];
    const chat: ObjectHarness<ChatEngine> = new ObjectHarness(
      "chat-ada",
      (ctx, e) =>
        new ChatEngine(ctx as EngineCtx, e as Env, {
          sockets: () => ownerOnly(conns, chat.instance.owner()),
          companyInstructions: async () => {
            reached();
            await held;
            return { tenant: ada.company, text: "Solo Sam answers within a day." };
          },
        }),
      env,
      (c) => {
        c.now = () => T0;
        c.wait = async () => {};
      },
    );
    chat.instance.claim(ada.email);

    const turn = chat.instance.send({ person: ada.email, text: "Tell me when you start." });
    await assembling;
    expect(await answerFrame(ada.email, JSON.stringify({ type: "stop" }), chat.instance)).toBeNull();
    release();
    expect(await turn).toMatchObject({ status: "stopped" });

    const results = chat.rows("SELECT body FROM messages ORDER BY seq").map((r) => JSON.parse(String(r.body)) as { role: string; toolName?: string; isError?: boolean; content: Array<{ type: string; text?: string }> }).filter((m) => m.role === "toolResult");
    expect(results.map((m) => [m.toolName, m.isError, m.content.some((c) => c.text?.includes(NOT_RUN_TEXT))])).toEqual([["send_to_user", true, true]]);
    expect(frames.filter((f) => f.type === "message")).toEqual([]);
    expect(chat.rows("SELECT COUNT(*) AS n FROM outbox")).toEqual([{ n: 0 }]);
    expect(chat.rows("SELECT status, code FROM turns")).toEqual([{ status: "stopped", code: "TURN_STOPPED" }]);
        expect(fake.requests).toHaveLength(1);

    // The next turn has its own controller: its calls run and its message is sent.
    fake.enqueue({ toolCall: { name: "send_to_user", arguments: { text: "Starting now." } } }, { text: "Started." });
    expect(await chat.instance.send({ person: ada.email, text: "Go ahead." })).toMatchObject({ status: "done" });
    expect(frames.filter((f) => f.type === "message").map((f) => f.text)).toEqual(["Starting now."]);
  });
});
