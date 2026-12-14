// P18's wiring in the Durable Objects themselves, which the eval harness rebuilds by hand: the real `Chat` refuses a
// page send into an app's chat and sends its reply out through the owner's `Person`, and the real `Person` refuses an
// owner address on a host without mail before any code is minted.
import { describe, expect, it } from "vitest";
import { unavailable } from "@qyvr/host";
import { Chat } from "../../../packages/agent/src/objects/chat.ts";
import { Person } from "../../../packages/agent/src/objects/person.ts";
import { FakeModel } from "../../support/fake-model.ts";
import { ObjectHarness } from "../../support/object-harness.ts";
import { asBucket, FakeR2 } from "../../workers/support/fake-r2.ts";
import { sam } from "./world.ts";

const settle = async () => {
  for (let i = 0; i < 200; i++) await new Promise((r) => setImmediate(r));
};
const ns = (get: () => unknown) => ({ idFromName: (n: string) => ({ name: n }), get });
const host = { mail: unavailable("mail", "mail is not part of this host"), budget: null, memberSeed: JSON.stringify([{ email: sam.email, role: "owner", name: sam.name }]) };
const base = { TENANT_ID: "solo-sam", TENANT_SHAPE: "standalone", QYVR_ENV: "self-host", HOST: host };

describe("[P18] the objects' own wiring", () => {
  it("the Chat refuses a page send into the app's chat, and an app message's reply goes out through the owner's Person", async () => {
    const fake = new FakeModel([{ text: "Two meetings tomorrow." }], { kind: "scripted" });
    const replies: Array<[string, string]> = [];
    // Sam's Person as the Chat reaches it: memory to read, and the app's reply out.
    const person = {
      __unsafe_ensureInitialized: async () => {},
      standingFiles: async () => [],
      deliveryActivity: async () => {},
      platformCall: async () => "same",
      channelReply: async (chatId: string, text: string) => (replies.push([chatId, text]), { ok: true }),
      attachmentCall: async (_p: string, call: unknown) => (bound.push(call), { ok: true, lines: [] }),
    };
    const bound: unknown[] = [];
    const env = { ...base, AI: fake.binding, AGENT_BUCKET: asBucket(new FakeR2()), PERSON: ns(() => person), VAULT: ns(() => ({})), LEDGER: ns(() => ({ admit: async () => ({ ok: true }), record: async () => {} })), COMPANY: ns(() => ({ __unsafe_ensureInitialized: async () => {} })) };
    const h = new ObjectHarness("chat-whatsapp", (ctx, e) => new Chat(ctx as never, e as never), env);
    expect(await h.instance.claim(sam.email)).toMatchObject({ ok: true });
    expect(await h.instance.bindChannel(sam.email, "whatsapp")).toEqual({ ok: true });
    const page: string[] = [];
    await h.instance.onMessage({ id: "c1", state: { person: sam.email }, send: (d: string) => page.push(d), setState() {} } as never, JSON.stringify({ type: "send", text: "typed in the page", id: "p1" }));
    await h.instance.onMessage({ id: "c1", state: { person: sam.email }, send: (d: string) => page.push(d), setState() {} } as never, JSON.stringify({ type: "send", text: "with a file", id: "p2", attachments: ["att-1"] }));
    expect(page.map((d) => JSON.parse(d))).toEqual([{ type: "refused", code: "CHANNEL_CHAT_APP_ONLY", id: "p1" }, { type: "refused", code: "CHANNEL_CHAT_APP_ONLY", id: "p2" }]);
    // The refused send's file is not bound to it, so it can still be attached elsewhere.
    expect(bound).toEqual([]);
    expect(await h.instance.admit(sam.email, { id: "whatsapp:n1", text: "[whatsapp] what's on tomorrow?" })).toEqual({ ok: true });
    await settle();
    expect(replies).toEqual([["chat-whatsapp", "Two meetings tomorrow."]]);
  });

  it("the Person refuses an owner address on a host without mail before a code is minted or kept", async () => {
    const h = new ObjectHarness(sam.email, (ctx, e) => new Person(ctx as never, e as never), base);
    expect(await h.instance.mailTrustCall(sam.email, { op: "add", address: sam.email })).toEqual({ ok: false, code: "HOST_MAIL_UNAVAILABLE", reason: "mail is not part of this host" });
    expect([h.rows("SELECT address FROM mail_owners"), h.rows("SELECT at FROM mail_code_sent")]).toEqual([[], []]);
  });
});
