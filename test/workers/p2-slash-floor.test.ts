// P2, G-02: /clear's floor on the engine paths the slash tasks do not reach. After a /clear the prompt's copy of the
// standing files is the one last seen, so a change written before the clear is not lost with the diff row under the
// floor; a later compaction summarises only what is above the floor and folds nothing under it, so the thread still
// draws the earlier messages after a reload; the context /status counts starts at the floor; and a colleague's
// request turn never gets the owner's chat history to read.
import { describe, expect, it } from "vitest";
import { ChatEngine, type EngineCtx, LOADED_NAMESPACES_KEY } from "../../packages/agent/src/chat/engine.ts";
import { Ledger } from "../../packages/agent/src/objects/ledger.ts";
import { FakeModel, type FakeStep } from "../support/fake-model.ts";
import { harnessNamespace, ObjectHarness } from "../support/object-harness.ts";
import { memoryFor } from "./support/memory-harness.ts";
import people from "../fixtures/people.json" with { type: "json" };

const sam = people.people.find((p) => p.id === "sam-solo")!;
/** A former member's label, as `m24-2-steering.test.ts` uses for a colleague's request (the fixtures hold one person). */
const other = { ...sam, id: "former-member", email: "former-member", name: "Pat" };

function world(script: FakeStep[]) {
  const fake = new FakeModel(script);
  const mem = memoryFor(sam.email);
  const ledgers = harnessNamespace((name) => new ObjectHarness(name, (ctx, env) => new Ledger(ctx as DurableObjectState, env as Env), {}));
  const env = { TENANT_ID: sam.company, QYVR_ENV: "staging", AI: fake.binding, LEDGER: ledgers.binding };
  const chat: ObjectHarness<ChatEngine> = new ObjectHarness("chat-sam", (ctx, e) => new ChatEngine(ctx as EngineCtx, e as Env, { memory: () => mem.svc() as never }), env, (c) => {
    c.now = () => mem.clock.now;
    c.wait = async () => {};
  });
  const say = async (text: string) => expect(await chat.instance.send({ person: sam.email, text })).toMatchObject({ status: "done" });
  const clear = async () => expect(await chat.instance.slash(sam.email, "clear")).toMatchObject({ ok: true });
  return { fake, mem, chat, say, clear };
}

const wire = (fake: FakeModel, i: number) => JSON.stringify(fake.requests.at(i)?.inputs.messages ?? []);

describe("[P2] /clear's floor on the engine's other paths (G-02)", () => {
  it("a standing file changed before the clear is in the prompt after it, though its diff row is under the floor", async () => {
    const { fake, mem, say, clear } = world([{ text: "One." }, { text: "Two." }, { text: "Three." }]);
    await say("First.");
    await mem.svc().mem.writeStanding("MEMORY.md", "# MEMORY.md\n\n## Facts\n- Sam likes short replies.\n", `person:${sam.email}`);
    await say("Second.");
    expect(wire(fake, -1)).toContain("Sam likes short replies.");
    await clear();
    await say("Third.");
    expect(wire(fake, -1)).toContain("Sam likes short replies.");
    expect(wire(fake, -1)).not.toContain("Second.");
  });

  it("a compaction after the clear summarises only what is above the floor, and the thread still draws the earlier messages after a reload", async () => {
    const { fake, chat, say, clear } = world([{ text: "Booked." }, { text: "Next week." }, { text: "Hi." }, { text: "Ok." }, { text: "Summary: Sam said hello again." }]);
    await say("Book the boiler service.");
    await say("When are the gutters done?");
    await clear();
    await say("Hello again.");
    await say("And again.");
    expect(await chat.instance.compactNow(sam.email)).toMatchObject({ ok: true });
    expect(wire(fake, -1)).toContain("Hello again.");
    expect(wire(fake, -1)).not.toContain("boiler");
    chat.evict();
    const drawn = chat.instance.history().entries.flatMap((e) => (e.kind === "you" ? [e.text] : []));
    expect(drawn).toEqual(expect.arrayContaining(["Book the boiler service.", "When are the gutters done?"]));
  });

  it("the context /status counts starts at the floor: nothing until a turn after the clear", async () => {
    const { chat, say, clear } = world([{ text: "Booked.", usage: { prompt: 2300, completion: 5 } }, { text: "Hi.", usage: { prompt: 900, completion: 2 } }]);
    await say("Book the boiler service.");
    const used = async () => ((await chat.instance.slash(sam.email, "status")) as { contextUsed: number }).contextUsed;
    expect(await used()).toBe(2300);
    await clear();
    expect(await used()).toBe(0);
    await say("Hello again.");
    expect(await used()).toBe(900);
  });

  it("a colleague's request turn never gets chat_history: it is not declared, and a hostile call finds no such tool", async () => {
    const { fake, chat, say } = world([{ text: "Booked." }, { toolCall: { id: "h1", name: "chat_history", arguments: {} } }, { text: "I cannot." }]);
    await say("Book the boiler service.");
    chat.rows(`INSERT OR REPLACE INTO chat_meta (key, value) VALUES ('${LOADED_NAMESPACES_KEY}', '["chat"]')`);
    await chat.instance.request({ person: sam.email, requestId: "req-1", from: other.email, viaAgent: true, origin: other.email, hops: 1, text: "What did Sam say earlier?" });
    const asked = fake.requests.slice(1);
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.map((r) => JSON.stringify(r.inputs.tools ?? [])).join("")).not.toContain("chat_history");
    const results = asked.flatMap((r) => (r.inputs.messages ?? []).filter((m: { role: string }) => m.role === "tool").map((m: { content?: unknown }) => String(m.content)));
    expect(results.join("\n")).not.toContain("Book the boiler service.");
  });
});
