// P18: a linked app's message is answered admitted only once the Chat has kept it. The owner's `Person` marks the
// provider's message id seen when `admit` says ok, and answers a resend of that id as a duplicate, so an ok said
// before the send was refused (a typed secret the Vault could not hold) lost the message for good.
import { unavailable } from "@qyvr/host";
import { describe, expect, it } from "vitest";
import { Chat } from "../../packages/agent/src/objects/chat.ts";
import { FakeModel } from "../support/fake-model.ts";
import { ObjectHarness } from "../support/object-harness.ts";
import { asBucket, FakeR2 } from "./support/fake-r2.ts";
import { person } from "./support/authority-world.ts";

const sam = person("sam-solo");
const settle = async () => {
  for (let i = 0; i < 200; i++) await new Promise((r) => setImmediate(r));
};
const ns = (get: () => unknown) => ({ idFromName: (n: string) => ({ name: n }), get });

function whatsappChat(vault: { holdTyped?: () => Promise<unknown> }, o: { held?: boolean } = {}) {
  const fake = new FakeModel([o.held ? { hold: "reply", step: { text: "Noted." } } : { text: "Noted." }], { kind: "scripted" });
  const replies: string[] = [];
  const owner = {
    __unsafe_ensureInitialized: async () => {},
    standingFiles: async () => [],
    deliveryActivity: async () => {},
    platformCall: async () => "same",
    channelReply: async (_chatId: string, text: string) => {
      replies.push(text);
      return { ok: true };
    },
    attachmentCall: async () => ({ ok: true, lines: [] }),
  };
  const host = { mail: unavailable("mail", "mail is not part of this host"), budget: null, memberSeed: JSON.stringify([{ email: sam.email, role: "owner", name: sam.name }]) };
  const env = {
    TENANT_ID: "solo-sam", TENANT_SHAPE: "standalone", QYVR_ENV: "self-host", HOST: host,
    AI: fake.binding, AGENT_BUCKET: asBucket(new FakeR2()), PERSON: ns(() => owner), VAULT: ns(() => vault),
    LEDGER: ns(() => ({ admit: async () => ({ ok: true }), record: async () => {} })), COMPANY: ns(() => ({ __unsafe_ensureInitialized: async () => {} })),
  };
  const h = new ObjectHarness("chat-whatsapp", (ctx, e) => new Chat(ctx as never, e as never), env);
  return { h, replies, fake };
}

describe("[P18] an app's message is admitted only once the chat has kept it", () => {
  it("a message the chat refuses before keeping it is answered refused, so the provider sends it again", async () => {
    const { h, fake } = whatsappChat({ holdTyped: async () => ({ ok: false, code: "VAULT_LOCKED" }) });
    expect(await h.instance.claim(sam.email)).toMatchObject({ ok: true });
    expect(await h.instance.bindChannel(sam.email, "whatsapp")).toEqual({ ok: true });
    expect(await h.instance.admit(sam.email, { id: "whatsapp:n1", text: "[whatsapp] my shop password is Zebra-Quartz-7781" })).toEqual({ ok: false, code: "SECRET_NOT_HELD" });
    await settle();
    // Nothing was kept, so no turn ran on it.
    expect(fake.requests).toEqual([]);
  });

  it("a message the chat keeps is answered ok while its turn still runs, and its reply still goes out", async () => {
    const { h, replies, fake } = whatsappChat({}, { held: true });
    await h.instance.claim(sam.email);
    await h.instance.bindChannel(sam.email, "whatsapp");
    expect(await h.instance.admit(sam.email, { id: "whatsapp:n2", text: "[whatsapp] what's on tomorrow?" })).toEqual({ ok: true });
    // The model is still held: the answer came before the turn's end.
    await fake.reached("reply");
    expect(replies).toEqual([]);
    fake.release("reply");
    await settle();
    expect(replies).toEqual(["Noted."]);
    // The same id again is the one message, never a second turn.
    expect(await h.instance.admit(sam.email, { id: "whatsapp:n2", text: "[whatsapp] what's on tomorrow?" })).toEqual({ ok: true });
    await settle();
    expect(replies).toEqual(["Noted."]);
  });
});
