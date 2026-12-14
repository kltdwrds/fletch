// Messaging channels (P18, G-14): a messaging app the person links to their agent is a transport for one side chat,
// never a second transcript (B-P18-01). A provider carries the app's messages in and the chat's replies out; which
// provider, and under whose account, is Kyle's (D-0040), so `channelProviderOf` refuses on every deploy until one is
// named, and the person's side of every rule (`person/channels.ts`, this file's chat helpers) runs against a fake in
// tests.
import type { SendInput } from "../chat/inputs.ts";
import type { SendResult } from "../chat/frames.ts";
import type { SocketChat } from "../chat/socket.ts";
import { log } from "../obs/log.ts";

/** The apps a provider may carry, with the marker code puts at the start of each message from it (B-P18-02). */
export const CHANNEL_APPS = { whatsapp: { name: "WhatsApp", marker: "[whatsapp]" } } as const;
export type ChannelApp = keyof typeof CHANNEL_APPS;
export const isChannelApp = (v: unknown): v is ChannelApp => typeof v === "string" && Object.hasOwn(CHANNEL_APPS, v);

/**
 * The refusal in the host's own shape (D-0001). `channels` is not a `HostFeature` of `@qyvr/host` yet: a new feature in
 * that published contract is Kyle's (KYLE.md item 3, D-0040), so the code is written here until he adds it.
 */
export type ChannelRefusal = { ok: false; code: "HOST_CHANNELS_UNAVAILABLE"; reason: string };

/** One message the provider received, already checked against its own signature. */
export interface ChannelInbound {
  app: ChannelApp;
  /** The provider's id for the sending account; only the linked one is admitted (B-P18-03). */
  account: string;
  /** Set when the message was written in a group; a group is never admitted. */
  group?: string;
  /** The provider's id for the message, so a redelivery is admitted once. */
  nativeId: string;
  text: string;
}

export interface ChannelProvider {
  apps: ChannelApp[];
  /** The link the person opens in the app to finish linking; it carries the one-time secret (B-P18-05). */
  linkUrl(app: ChannelApp, secret: string): string;
  /** The provider's webhook, verified by its own scheme: a link being finished or a message, or a refusal. */
  parse(request: Request): Promise<{ ok: true; kind: "link"; app: ChannelApp; secret: string; account: string } | ({ ok: true; kind: "message" } & ChannelInbound) | { ok: false; code: string; reason: string }>;
  send(app: ChannelApp, account: string, text: string): Promise<{ ok: true } | { ok: false; code: string; reason: string }>;
}

export const NO_PROVIDER: ChannelRefusal = { ok: false, code: "HOST_CHANNELS_UNAVAILABLE", reason: "no messaging provider is configured for this deploy, so no messaging app can be linked here" };

/** The deploy's provider: none until Kyle names one (D-0040). */
export function channelProviderOf(_env: unknown): ChannelProvider | ChannelRefusal {
  return NO_PROVIDER;
}

/** The app a chat carries, in the `Chat` object's SQLite: one row, or none for a chat no app carries. */
export const CHAT_SCHEMA = `CREATE TABLE IF NOT EXISTS chat_channel (id INTEGER PRIMARY KEY CHECK (id = 1), app TEXT NOT NULL, since INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS chat_channel_sent (mid TEXT PRIMARY KEY);`;
type Sql = Pick<SqlStorage, "exec">;
export const boundApp = (sql: Sql): ChannelApp | null => {
  const app = sql.exec<{ app: string }>("SELECT app FROM chat_channel WHERE id = 1").toArray()[0]?.app;
  return isChannelApp(app) ? app : null;
};
/** Binds the chat to `app`, or releases it; `since` is the newest time the chat held when it was bound. */
export const bindApp = (sql: Sql, app: ChannelApp | null, since = 0) =>
  void (app ? sql.exec("INSERT INTO chat_channel (id, app, since) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET app = excluded.app, since = excluded.since", app, since) : sql.exec("DELETE FROM chat_channel"));

/** The message as the chat stores it: the app's marker, written by code, then the person's text. */
export const marked = (app: ChannelApp, text: string) => `${CHANNEL_APPS[app].marker} ${text}`;

/**
 * The chat a linked app carries, as the page reaches it: a send typed in the page is refused, because only the app
 * writes into this conversation and the reply would not reach it (B-P18-04); reading, stopping and reacting stay.
 */
export function appOnly(chat: SocketChat, app: ChannelApp | null): SocketChat {
  if (!app) return chat;
  return {
    owner: () => chat.owner(),
    history: () => chat.history(),
    send: async () => ({ status: "refused", code: "CHANNEL_CHAT_APP_ONLY" }),
    stop: (person) => chat.stop(person),
    react: (person, mid, emoji) => chat.react(person, mid, emoji),
  };
}

/**
 * What the chat says that has not gone out through the app yet, in order: the agent's messages and a failed turn's note.
 * Each is claimed as it is taken, so a turn ending while an earlier send is still out does not take it again.
 */
function unsent(sql: Sql, chat: Pick<SocketChat, "history">, entries = chat.history().entries): Array<{ key: string; text: string }> {
  const out: Array<{ key: string; text: string }> = [];
  // Older than the bind is the chat's before the link, even one the page's window did not show when it was bound and
  // shows now (a failed turn's note once a compaction hides older messages): it stays in the page.
  const since = Number(sql.exec<{ since: number }>("SELECT since FROM chat_channel WHERE id = 1").toArray()[0]?.since ?? 0);
  for (const e of entries) {
    const key = e.kind === "agent" ? e.mid : e.kind === "failed" ? `failed:${e.turn}` : null;
    if (!key || !e.text.trim() || e.at < since) continue;
    // One already sent or out, by this turn or an earlier one, is skipped.
    if (sql.exec("SELECT 1 FROM chat_channel_sent WHERE mid = ?", key).toArray().length) continue;
    sql.exec("INSERT INTO chat_channel_sent (mid) VALUES (?)", key);
    out.push({ key, text: e.text.trim() });
  }
  return out;
}

/** What the provider answered a send. */
export type ChannelSent = { ok: true } | { ok: false; code: string };
const TURN_ENDS = new Set(["turn_done", "turn_failed", "turn_stopped"]);

/**
 * The linked app as one more client of the chat's frames: when any turn ends (a reply, a continuation after a card, a
 * handoff, a failure, a stop), what the agent said and has not sent yet goes out through the app, so the runtime, never
 * the model, picks where a reply goes (B-P18-04). A message goes out once when the app takes it; one the app refuses
 * is released and goes out with the next turn's. What the chat held before it was bound is marked sent by `bind`.
 */
export function channelTap(sql: Sql, chat: Pick<SocketChat, "history">, forward: (text: string) => Promise<ChannelSent>, defer: (p: Promise<unknown>) => void): { send(data: string): void } {
  const release = (said: Array<{ key: string }>, code: string) => {
    for (const s of said) sql.exec("DELETE FROM chat_channel_sent WHERE mid = ?", s.key);
    log("channel.send_failed", { code, messages: said.length }, "error");
  };
  return {
    send(data: string) {
      if (!data.includes('"turn_')) return;
      let frame: { type?: string };
      try {
        frame = JSON.parse(data) as { type?: string };
      } catch {
        return;
      }
      if (!TURN_ENDS.has(String(frame.type))) return;
      const said = unsent(sql, chat);
      if (!said.length) return;
      defer(forward(said.map((s) => s.text).join("\n\n")).then(
        (r) => void (r.ok || release(said, r.code)),
        () => release(said, "CHANNEL_SEND_FAILED"),
      ));
    },
  };
}

/** The chat's clients beyond the page's sockets: the linked app's tap, when the chat carries one (`objects/chat.ts`). */
export const channelClients = (sql: Sql, chat: Pick<SocketChat, "history">, forward: (text: string) => Promise<ChannelSent>, defer: (p: Promise<unknown>) => void) => (boundApp(sql) ? [channelTap(sql, chat, forward, defer)] : []);

/**
 * What a chat answers its owner's `Person` alone (`objects/chat.ts`): which app it carries, and the person's own words
 * from outside the page (an app's message, mail from a verified address), kept once per id, the turn left to run.
 */
export function chatChannelCalls(chat: Pick<SocketChat, "history"> & { owner(): string | null; send(i: SendInput): Promise<SendResult> }, sql: Sql, defer: (p: Promise<unknown>) => void) {
  return {
    bind(person: string, app: ChannelApp | null): { ok: true } | { ok: false; code: "CHAT_NOT_OWNER" } {
      if (chat.owner() !== person) return { ok: false, code: "CHAT_NOT_OWNER" };
      // What the chat already holds stays in the page: only what the agent says from now on goes out through the app.
      const entries = chat.history().entries;
      if (app) unsent(sql, chat, entries);
      bindApp(sql, app, entries.reduce((n, e) => Math.max(n, e.at), 0));
      return { ok: true };
    },
    admit(person: string, m: { id: string; text: string }): { ok: false; code: "CHAT_NOT_OWNER" } | Promise<{ ok: boolean; code?: string }> {
      if (chat.owner() !== person) return { ok: false, code: "CHAT_NOT_OWNER" };
      // Answered once the message is kept or refused, never before: the Person marks the provider's id seen on ok, so a
      // send refused before it was kept (a typed secret the Vault could not hold) must answer refused for the provider to
      // send it again. The turn runs on past the answer.
      return new Promise((resolve) => {
        let kept = false;
        const accepted = () => {
          kept = true;
          resolve({ ok: true });
        };
        const sent = chat.send({ person, text: m.text, clientId: m.id, accepted });
        defer(sent.then(
          (r) => resolve(r.status === "refused" ? { ok: false, code: r.code } : { ok: true }),
          (e: unknown) => {
            // A throw after the message was kept is its turn's, already answered; before it, nothing was kept.
            if (kept) return;
            log("channel.admit_failed", { error: String((e as Error)?.name ?? "Error").slice(0, 60) }, "error");
            resolve({ ok: false, code: "CHANNEL_ADMIT_FAILED" });
          },
        ));
      });
    },
  };
}
