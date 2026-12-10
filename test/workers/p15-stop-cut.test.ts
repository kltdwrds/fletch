// P15, G-02: a Stop that lands while a turn is still starting (its Ledger admission and its assembly awaited, before
// the first model request) ends it there: no model request, no call, nothing sent. The company instructions the
// assembly awaits are held open until after the stop, so the stop lands in that window.
// A call the stop cut while it ran is abandoned, not undone, so the chat's next turn runs no call until it settles:
// Sam stops a slow page load, asks for another page, and the stopped load cannot land over the one she asked for.
import { describe, expect, it } from "vitest";
import { ChatEngine, type EngineCtx } from "../../packages/agent/src/chat/engine.ts";
import { ownerOnly } from "../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../packages/agent/src/chat/socket.ts";
import { NOT_RUN_TEXT, stoppedCalls } from "../../packages/agent/src/chat/stop.ts";
import { P15Tier1World } from "../evals/p15-approvals/harness.ts";
import { Ledger } from "../../packages/agent/src/objects/ledger.ts";
import { FakeModel } from "../support/fake-model.ts";
import { harnessNamespace, ObjectHarness } from "../support/object-harness.ts";
import people from "../fixtures/people.json" with { type: "json" };

const sam = people.people.find((p) => p.id === "sam-solo")!;
const T0 = Date.UTC(2026, 11, 10, 9, 0, 0);
type Frame = Record<string, unknown>;

describe("[P15] a Stop while the turn is starting", () => {
  it("ends it before its first request: no call runs, nothing is sent, and the turn ends stopped; the next turn runs its calls", async () => {
    const fake = new FakeModel([]);
    let reached = () => {};
    let release = () => {};
    const assembling = new Promise<void>((r) => (reached = r));
    const held = new Promise<void>((r) => (release = r));
    const ledgers = harnessNamespace((name) => new ObjectHarness(name, (ctx, env) => new Ledger(ctx as DurableObjectState, env as Env), {}, (l) => (l.now = () => T0)));
    const env = { TENANT_ID: sam.company, QYVR_ENV: "staging", AI: fake.binding, LEDGER: ledgers.binding };
    const frames: Frame[] = [];
    const conns = [{ state: { person: sam.email }, send: (d: string) => void frames.push(JSON.parse(d)) }];
    const chat: ObjectHarness<ChatEngine> = new ObjectHarness(
      "chat-sam",
      (ctx, e) =>
        new ChatEngine(ctx as EngineCtx, e as Env, {
          sockets: () => ownerOnly(conns, chat.instance.owner()),
          companyInstructions: async () => {
            reached();
            await held;
            return { tenant: sam.company, text: "Solo Sam answers within a day." };
          },
        }),
      env,
      (c) => {
        c.now = () => T0;
        c.wait = async () => {};
      },
    );
    chat.instance.claim(sam.email);

    const turn = chat.instance.send({ person: sam.email, text: "Tell me when you start." });
    await assembling;
    expect(await answerFrame(sam.email, JSON.stringify({ type: "stop" }), chat.instance)).toBeNull();
    release();
    expect(await turn).toMatchObject({ status: "stopped" });

    const results = chat.rows("SELECT body FROM messages ORDER BY seq").map((r) => JSON.parse(String(r.body)) as { role: string }).filter((m) => m.role !== "user");
    expect(results).toEqual([]);
    expect(frames.filter((f) => f.type === "message")).toEqual([]);
    expect(chat.rows("SELECT COUNT(*) AS n FROM outbox")).toEqual([{ n: 0 }]);
    expect(chat.rows("SELECT status, code FROM turns")).toEqual([{ status: "stopped", code: "TURN_STOPPED" }]);
    expect(fake.requests).toHaveLength(0);

    // The next turn has its own controller: its calls run and its message is sent.
    fake.enqueue({ toolCall: { name: "send_to_user", arguments: { text: "Starting now." } } }, { text: "Started." });
    expect(await chat.instance.send({ person: sam.email, text: "Go ahead." })).toMatchObject({ status: "done" });
    expect(frames.filter((f) => f.type === "message").map((f) => f.text)).toEqual(["Starting now."]);
  });
});

const SLOW = "slow.example.test";
const FAST = "fast.example.test";
/** Lets every pending callback run, so a turn that is free to start does; nothing here waits on a clock. */
const drain = async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
};

/** Sam's chat with the browse tools, its load of SLOW held open until `free` is called. */
async function slowLoad(script: ConstructorParameters<typeof P15Tier1World>[0]["script"]) {
  const world = new P15Tier1World({ script, sites: { [SLOW]: { page: { title: "Slow", text: "SLOW PAGE" } }, [FAST]: { page: { title: "Fast", text: "FAST PAGE" } } } });
  let reach = () => {};
  let free = () => {};
  const reached = new Promise<void>((r) => (reach = r));
  const held = new Promise<void>((r) => (free = r));
  const goto = world.browser.goto.bind(world.browser);
  world.browser.goto = async (session, url) => {
    if (url && new URL(url).hostname === SLOW) {
      reach();
      await held;
    }
    return goto(session, url);
  };
  await world.open("c1");
  const first = world.chat().send({ person: sam.email, text: `open https://${SLOW}/` });
  await reached;
  expect(await answerFrame(sam.email, JSON.stringify({ type: "stop" }), world.chat())).toBeNull();
  expect(await first).toMatchObject({ status: "stopped" });
  const hosts = () => world.browser.gotos.flatMap((g) => (g.url ? [new URL(g.url).hostname] : []));
  return { world, free, hosts };
}

const loadSlow = { toolCalls: [{ id: "l1", name: "tool_search", arguments: { load: ["browse"] } }, { id: "a1", name: "browse_live", arguments: { url: `https://${SLOW}/` } }] };
const openFast = { toolCall: { id: "b1", name: "browse_live", arguments: { url: `https://${FAST}/` } } };

describe("[P15] the call a Stop cut, and the chat's next turn", () => {
  it("the next turn runs no call until the cut call settles, so the stopped load never lands over the page Sam asked for next", async () => {
    const { world, free, hosts } = await slowLoad([loadSlow, openFast, { text: "Opened fast." }, { toolCall: { id: "c1", name: "browse_live", arguments: {} } }, { text: "Re-read." }]);
    const asked = world.w.fake.requests.length;
    const next = world.chat().send({ person: sam.email, text: `open https://${FAST}/ instead` });
    await drain();
    // The port logs a load when it lands: the held one has not, and the next turn has asked the model nothing.
    expect([world.w.fake.requests.length, hosts()]).toEqual([asked, []]);
    free();
    expect(await next).toMatchObject({ status: "done" });
    expect(hosts()).toEqual([SLOW, FAST]);
    expect(await world.chat().send({ person: sam.email, text: "what page is open now?" })).toMatchObject({ status: "done" });
    const reads = world.rows().filter((r) => r.role === "toolResult" && r.tool === "browse_live");
    expect(reads.at(-1)?.text).toContain("FAST PAGE");
  });

  it("a cut call that never settles cannot hold the chat past the next Stop: that turn ends stopped with no request and nothing said", async () => {
    const { world, free, hosts } = await slowLoad([loadSlow, { text: "WORDS AFTER STOP" }]);
    const asked = world.w.fake.requests.length;
    const said = world.frames("c1").length;
    const next = world.chat().send({ person: sam.email, text: `open https://${FAST}/ instead` });
    await drain();
    expect(await answerFrame(sam.email, JSON.stringify({ type: "stop" }), world.chat())).toBeNull();
    expect(await next).toMatchObject({ status: "stopped" });
    expect([world.w.fake.requests.length, hosts()]).toEqual([asked, []]);
    expect(world.frames("c1").slice(said).filter((f) => f.type === "delta")).toEqual([]);
    expect(world.rows().filter((r) => r.role === "assistant" && r.text.includes("WORDS AFTER STOP"))).toEqual([]);
    expect(world.turns().map((t) => t.status)).toEqual(["stopped", "stopped"]);
    free();
  });

  it("a turn stopped while it waited hands the cut call on: the turn after it still waits, so the stopped load never lands last", async () => {
    const { world, free, hosts } = await slowLoad([loadSlow, openFast, { text: "Opened fast." }]);
    const waiting = world.chat().send({ person: sam.email, text: `open https://${FAST}/ instead` });
    await drain();
    expect(await answerFrame(sam.email, JSON.stringify({ type: "stop" }), world.chat())).toBeNull();
    expect(await waiting).toMatchObject({ status: "stopped" });
    const asked = world.w.fake.requests.length;
    const third = world.chat().send({ person: sam.email, text: `please open https://${FAST}/` });
    await drain();
    expect([world.w.fake.requests.length, hosts()]).toEqual([asked, []]);
    free();
    expect(await third).toMatchObject({ status: "done" });
    expect(hosts()).toEqual([SLOW, FAST]);
  });
});

describe("[P15] the stop note's account of a step a Stop ended", () => {
  const result = (toolName: string, isError: boolean, stop?: "cut" | "not_run") => ({ role: "toolResult" as const, toolCallId: toolName, toolName, content: [{ type: "text" as const, text: stop ? NOT_RUN_TEXT : "x" }], isError, timestamp: 0, ...(stop ? { details: { stop } } : {}) });
  it("a call that failed as not found after a stop kept tool_search from loading its tool is named not run; a failure before the stop is not", () => {
    const step = [result("file_read", true), result("tool_search", true, "not_run"), result("browse_open", true), result("send_to_user", false)];
    expect(stoppedCalls(step as never)).toEqual({ cut: [], notRun: ["tool_search", "browse_open"] });
  });
});
