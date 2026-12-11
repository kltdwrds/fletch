// P19's calls and the card push below the chat (G-22, D-0042, delta 6): the calls tools refuse by code on every deploy, a
// list of numbers named as bulk; a card raised for the person pushes through their delivery outbox only when no client is
// open, once per card, with the tool's label and none of the call's arguments, and only for the person themself.
import { describe, expect, it } from "vitest";
import { callsNamespace } from "../../packages/agent/src/contact/calls.ts";
import { runCall } from "../../packages/agent/src/delivery/service.ts";
import { ada, deliveryWorld } from "./support/delivery-world.ts";

const tool = (name: string) => callsNamespace().tools.find((t) => t.name === name)!;
const run = (name: string, args: Record<string, unknown>) => tool(name).execute("x", args as never, undefined as never, undefined as never);
const textOf = (r: { content: Array<{ type: string; text?: string }> }) => r.content.map((c) => c.text ?? "").join("");

async function subscribed() {
  const w = deliveryWorld();
  const chat = w.openChat(ada.email);
  await w.http(ada.email, "POST", "/push/subscribe", { subscription: (await w.push.browser()).subscription });
  const card = (id: string) => runCall(w.person(ada.email), ada.email, { op: "card", card: id, chat, label: "company talk" });
  return { w, chat, card };
}

describe("[P19] calls and the card push", () => {
  it("calls_status says HOST_CALLS_UNAVAILABLE and the calls refused everywhere; calls_place refuses, naming bulk for a list", async () => {
    expect(textOf(await run("calls_status", {}))).toMatch(/^HOST_CALLS_UNAVAILABLE: .*cold calls, outreach and calls to a list of numbers are refused everywhere/);
    await expect(run("calls_place", { business: "Brindlecove Cycles", numbers: ["+1 503 555 0100"], goal: "hours" })).rejects.toThrow(/^HOST_CALLS_UNAVAILABLE: (?!.*bulk calling)/);
    await expect(run("calls_place", { business: "Brindlecove Cycles", numbers: ["+1 503 555 0100", "+1 503 555 0101"], goal: "hours" })).rejects.toThrow(/bulk calling, refused everywhere/);
    expect(callsNamespace().tools.every((t) => t.kind === "observation" && !t.mutates)).toBe(true);
  });

  it("a card with no client open pushes once, its label alone; the same card again pushes nothing", async () => {
    const { w, card } = await subscribed();
    expect(await card("call_1")).toMatchObject({ ok: true, state: "delivered", channels: ["push"], duplicate: false });
    expect(await card("call_1")).toMatchObject({ ok: true, duplicate: true });
    expect(w.push.delivered().map((r) => r.payload)).toEqual([expect.objectContaining({ title: "approval", body: "A card waits in your chat: company talk." })]);
  });

  it("a card while a client is open pushes nothing, and only the person raises a push for themself", async () => {
    const { w, chat, card } = await subscribed();
    w.connect(chat);
    expect(await card("call_2")).toMatchObject({ ok: true, channels: [] });
    expect(await runCall(w.person(ada.email), "pat@solo-sam.example", { op: "card", card: "call_3", chat, label: "x" })).toMatchObject({ ok: false, code: "DELIVERY_NOT_OWNER" });
    expect(w.push.delivered()).toEqual([]);
  });

  it("a card id outside the item alphabet is refused, and a push that throws leaves the card free to push again", async () => {
    const { w, chat, card } = await subscribed();
    expect(await card("call 4/x")).toMatchObject({ ok: false, code: "DELIVERY_ITEM_INVALID" });
    const d = (w.person(ada.email) as unknown as { d: { authorize: (e: string) => unknown } }).d;
    const authorize = d.authorize;
    d.authorize = () => {
      throw new Error("vault down");
    };
    await expect(card("call_5")).rejects.toThrow("vault down");
    d.authorize = authorize;
    expect(await card("call_5")).toMatchObject({ ok: true, channels: ["push"], duplicate: false });
    expect(w.push.delivered().map((r) => r.payload?.items)).toEqual([[`card:${chat}:call_5`]]);
  });
});
