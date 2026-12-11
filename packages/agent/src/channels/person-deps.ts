// How a `Person` reaches its chats for its messaging app links (P18): the app's side chat is opened as a side chat
// titled after the app, told which app it carries, and handed each admitted message as the person's own; a reply the
// chat forwards goes out through the deploy's provider to the linked account, or nowhere when there is none.
import { getAgentByName } from "agents";
import type { PersonChannelsDeps } from "../person/channels.ts";
import type { PersonChats } from "../person/chats.ts";
import type { ChannelApp, ChannelProvider, ChannelRefusal } from "./apps.ts";

type ChatStub = {
  bindChannel(person: string, app: ChannelApp | null): Promise<unknown>;
  admit(person: string, m: { id: string; text: string }): Promise<{ ok: boolean; code?: string }>;
};

export function personChannelDeps(env: Env, person: string, chats: () => PersonChats): PersonChannelsDeps {
  const chat = async (chatId: string) => (await getAgentByName(env.CHAT, chatId)) as unknown as ChatStub;
  return {
    person,
    now: () => Date.now(),
    openChat: (title) => chats().open(Date.now(), "side", title),
    ownsChat: (chatId) => chats().owns(chatId),
    bindChat: async (chatId, app) => (await chat(chatId)).bindChannel(person, app),
    admit: async (chatId, m) => (await chat(chatId)).admit(person, { id: `${m.app}:${m.nativeId}`, text: m.text }),
  };
}

/** Sends a reply out through the app the chat carries; with no provider it is refused, and the chat still holds it. */
export async function sendReply(provider: ChannelProvider | ChannelRefusal, target: { app: ChannelApp; account: string } | null, text: string) {
  if (!target) return { ok: false as const, code: "CHANNEL_NOT_LINKED", reason: "this chat carries no linked app" };
  return "send" in provider ? provider.send(target.app, target.account, text) : provider;
}
