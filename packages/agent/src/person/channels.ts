// A person's linked messaging apps (P18, G-14), in their `Person` object's SQLite: per app, its link (pending with a
// hashed one-time secret, or linked to one account), the one side chat it carries, and the provider message ids already
// admitted. The secret goes back once, to the settings route that minted it, and is kept only as its hash (B-P18-05);
// an admitted message is the linked account's own, never a group's or anyone else's (B-P18-03); disconnecting ends
// the link and keeps the chat (B-P18-06).
import { CHANNEL_APPS, type ChannelApp, type ChannelInbound, type ChannelProvider, type ChannelRefusal, isChannelApp, marked } from "../channels/apps.ts";

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS channel_links (app TEXT PRIMARY KEY, state TEXT NOT NULL, secret_hash TEXT, expires_at INTEGER, account TEXT, chat TEXT, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS channel_in (app TEXT NOT NULL, native_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (app, native_id));`;

/** How long a link's secret works. */
export const LINK_TTL_MS = 10 * 60_000;

export type ChannelStatus = "not_linked" | "link_pending" | "linked";
export interface ChannelView {
  app: ChannelApp;
  name: string;
  status: ChannelStatus;
  /** The side chat the app carries, once it has one. */
  chatId: string | null;
  /** No app has preferences a person can edit (B-P18-06). */
  preferences: Record<string, never>;
}

export type ChannelRefused = { ok: false; code: string; reason: string };

export interface PersonChannelsDeps {
  person: string;
  now(): number;
  /** Opens the app's side chat, titled after it. */
  openChat(title: string): Promise<{ ok: true; chatId: string } | { ok: false; code: string }>;
  ownsChat(chatId: string): boolean;
  /** Tells the chat which app it carries (or none), so a page send is refused there and its replies go out. */
  bindChat(chatId: string, app: ChannelApp | null): Promise<unknown>;
  /** Hands the admitted message to the chat as the person's own; the chat starts its turn. */
  admit(chatId: string, m: { app: ChannelApp; nativeId: string; text: string }): Promise<{ ok: boolean; code?: string }>;
}

type Row = { app: string; state: string; secret_hash: string | null; expires_at: number | null; account: string | null; chat: string | null };

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const refused = (code: string, reason: string): ChannelRefused => ({ ok: false, code, reason });

export class PersonChannels {
  private readonly storage: Pick<DurableObjectStorage, "sql">;
  private readonly deps: PersonChannelsDeps;

  constructor(storage: Pick<DurableObjectStorage, "sql">, deps: PersonChannelsDeps) {
    this.storage = storage;
    this.deps = deps;
  }

  private get sql(): Pick<SqlStorage, "exec"> {
    return this.storage.sql;
  }

  /**
   * Starting, finishing and ending an app's link each wait on other objects (the new chat, the chat's binding). They run
   * one at a time per app, so no two of them see the same row and both write it: a second Link, a redelivered finish or
   * a Disconnect waits for the one under way and then sees what it left.
   */
  private readonly queue = new Map<ChannelApp, Promise<unknown>>();
  private serial<T>(app: ChannelApp, run: () => Promise<T>): Promise<T> {
    const next = (this.queue.get(app) ?? Promise.resolve()).then(run, run);
    this.queue.set(app, next.catch(() => undefined));
    return next;
  }

  private row(app: ChannelApp): Row | undefined {
    return this.sql.exec<Row>("SELECT app, state, secret_hash, expires_at, account, chat FROM channel_links WHERE app = ?", app).toArray()[0];
  }

  /** A link whose side chat still exists: deleting that chat ends what it carried. */
  private live(r: Row | undefined): r is Row & { chat: string } {
    return r?.state === "linked" && !!r.chat && this.deps.ownsChat(r.chat);
  }

  private statusOf(r: Row | undefined): ChannelStatus {
    // A disconnect that has not finished still shows linked, so the person can disconnect again.
    if (this.live(r) || r?.state === "unlinking") return "linked";
    if ((r?.state === "pending" || r?.state === "linking") && Number(r.expires_at) > this.deps.now()) return "link_pending";
    return "not_linked";
  }

  /**
   * Every app this deploy's provider carries, with its status; an app the provider lacks is not listed (B-P18-07),
   * unless it is still linked here, so the person can see it and disconnect it after its provider is gone.
   */
  view(apps: readonly ChannelApp[]): ChannelView[] {
    const held = this.sql.exec<{ app: string }>("SELECT app FROM channel_links WHERE state IN ('linked', 'unlinking') ORDER BY app").toArray().map((r) => r.app).filter(isChannelApp);
    return [...new Set([...apps, ...held])].map((app) => {
      const r = this.row(app);
      return { app, name: CHANNEL_APPS[app].name, status: this.statusOf(r), chatId: r?.chat && this.deps.ownsChat(r.chat) ? r.chat : null, preferences: {} };
    });
  }

  /** Starts a link: a fresh one-time secret, returned once and kept as its hash; an earlier unfinished one stops working. */
  async start(app: unknown): Promise<{ ok: true; secret: string; expiresAt: number } | ChannelRefused> {
    if (!isChannelApp(app)) return refused("CHANNEL_APP_UNKNOWN", "no such messaging app");
    return this.serial(app, async () => {
      if (this.statusOf(this.row(app)) === "linked") return refused("CHANNEL_ALREADY_LINKED", `${CHANNEL_APPS[app].name} is already linked; disconnect it first`);
      const secret = hex(crypto.getRandomValues(new Uint8Array(24)));
      const now = this.deps.now();
      const expiresAt = now + LINK_TTL_MS;
      this.sql.exec(
        "INSERT INTO channel_links (app, state, secret_hash, expires_at, at) VALUES (?, 'pending', ?, ?, ?) ON CONFLICT(app) DO UPDATE SET state = 'pending', secret_hash = excluded.secret_hash, expires_at = excluded.expires_at, account = NULL, at = excluded.at",
        app, await sha256(secret), expiresAt, now,
      );
      return { ok: true as const, secret, expiresAt };
    });
  }

  /** The provider says the secret was opened in the app by `account`: links it once, while the secret is live. */
  async finish(app: ChannelApp, secret: string, account: string): Promise<{ ok: true; chatId: string } | ChannelRefused> {
    return this.serial(app, async () => {
      const hash = await sha256(secret);
      const r = this.row(app);
      if (r?.state !== "pending" || r.secret_hash !== hash || Number(r.expires_at) <= this.deps.now()) return refused("CHANNEL_LINK_INVALID", "this link is not live; start a new one from settings");
      // Spent at once: the same link delivered again is refused. It stays `linking`, admitting nothing, until the chat
      // knows it carries the app, so no message reaches a chat whose replies would not go out, even across a restart.
      this.sql.exec("UPDATE channel_links SET state = 'linking', secret_hash = NULL WHERE app = ?", app);
      const reopen = () => this.sql.exec("UPDATE channel_links SET state = 'pending', secret_hash = ?, account = NULL WHERE app = ?", hash, app);
      // One durable chat per app: a relink after a disconnect carries on in the chat it had (B-P18-01).
      let chatId = r.chat && this.deps.ownsChat(r.chat) ? r.chat : null;
      if (!chatId) {
        // A call that throws is a refusal too: the link goes back to pending either way.
        const opened = await this.deps.openChat(CHANNEL_APPS[app].name).catch(() => ({ ok: false as const, code: "CHANNEL_OPEN_FAILED" }));
        if (!opened.ok) {
          // Nothing was linked: the same link works again while it is live.
          reopen();
          return refused(opened.code, "the app's chat could not be opened");
        }
        chatId = opened.chatId;
      }
      // The chat is the app's from now on, so a retry or a later link carries on in it rather than opening another.
      this.sql.exec("UPDATE channel_links SET account = ?, chat = ? WHERE app = ?", account, chatId, app);
      const bound = await this.deps.bindChat(chatId, app).then((b) => (b as { ok?: boolean } | undefined)?.ok !== false, () => false);
      if (!bound) {
        // The bind may have reached the chat before its answer was lost: release it, and the same link works again.
        const released = await this.deps.bindChat(chatId, null).then((b) => (b as { ok?: boolean } | undefined)?.ok !== false, () => false);
        if (released) {
          reopen();
          return refused("CHANNEL_BIND_FAILED", "the app's chat could not be set up; open the link again");
        }
        // The chat may still carry the app: `unlinking` admits nothing and shows linked, so the person's Disconnect
        // retries the release rather than leaving a chat that refuses the page with no way to end it.
        this.sql.exec("UPDATE channel_links SET state = 'unlinking' WHERE app = ?", app);
        return refused("CHANNEL_BIND_FAILED", "the app's chat could not be set up or released; disconnect it in settings, then link again");
      }
      this.sql.exec("UPDATE channel_links SET state = 'linked', expires_at = NULL, at = ? WHERE app = ?", this.deps.now(), app);
      return { ok: true as const, chatId };
    });
  }

  /** A message the provider received: admitted into the app's chat only from the linked account, outside a group, once. */
  async receive(m: ChannelInbound): Promise<{ ok: true; chatId: string; duplicate: boolean } | ChannelRefused> {
    const r = isChannelApp(m.app) ? this.row(m.app) : undefined;
    // A link being set up or ended admits nothing yet; the provider is told to send the message again shortly.
    // A `linking` row past its link's expiry was left by a restart: it is not linked, and the provider need not retry.
    const stale = r?.state === "linking" && Number(r.expires_at) <= this.deps.now();
    if ((r?.state === "linking" && !stale) || r?.state === "unlinking") return refused("CHANNEL_LINK_BUSY", "the link is changing; send it again in a moment");
    if (!this.live(r)) return refused("CHANNEL_NOT_LINKED", "this app is not linked");
    if (m.group) return refused("CHANNEL_GROUP_REFUSED", "a group's messages never reach the agent through a link");
    if (m.account !== r.account) return refused("CHANNEL_SENDER_REFUSED", "only the linked account's own messages reach the agent");
    const text = String(m.text ?? "").trim();
    if (!text) return refused("CHANNEL_EMPTY", "an empty message");
    const seen = this.sql.exec("SELECT 1 FROM channel_in WHERE app = ? AND native_id = ?", m.app, m.nativeId).toArray().length > 0;
    if (seen) return { ok: true, chatId: r.chat, duplicate: true };
    const admitted = await this.deps.admit(r.chat, { app: m.app, nativeId: m.nativeId, text: marked(m.app, text) });
    if (!admitted.ok) return refused(admitted.code ?? "CHANNEL_ADMIT_FAILED", "the chat did not take the message");
    this.sql.exec("INSERT INTO channel_in (app, native_id, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING", m.app, m.nativeId, this.deps.now());
    return { ok: true, chatId: r.chat, duplicate: false };
  }

  /** Where a reply from `chatId` goes out: the linked account of the app that chat carries, or nowhere. */
  replyTarget(chatId: string): { app: ChannelApp; account: string } | null {
    const r = this.sql.exec<Row>("SELECT app, state, secret_hash, expires_at, account, chat FROM channel_links WHERE chat = ? AND state = 'linked'", chatId).toArray()[0];
    return r && isChannelApp(r.app) && r.account && this.live(r) ? { app: r.app, account: r.account } : null;
  }

  /** Ends the link; the chat and its history stay, and what the app sends after it is refused (B-P18-06). */
  async disconnect(app: unknown): Promise<{ ok: true; status: ChannelStatus; chatId: string | null } | ChannelRefused> {
    if (!isChannelApp(app)) return refused("CHANNEL_APP_UNKNOWN", "no such messaging app");
    return this.serial(app, async () => {
      const r = this.row(app);
      if (!r || this.statusOf(r) === "not_linked") return refused("CHANNEL_NOT_LINKED", `${CHANNEL_APPS[app].name} is not linked`);
      // `unlinking` admits nothing and still shows linked, so a disconnect cut short (a failed call, a restart) is retried.
      this.sql.exec("UPDATE channel_links SET state = 'unlinking', at = ? WHERE app = ?", this.deps.now(), app);
      const unbound = !r.chat || (await this.deps.bindChat(r.chat, null).then((b) => (b as { ok?: boolean } | undefined)?.ok !== false, () => false));
      if (!unbound) {
        // The release may have reached the chat before its answer was lost, so the link is not put back to linked: it
        // stays `unlinking`, admitting nothing and shown linked, and disconnecting again tries once more. A link that
        // was only pending stays pending.
        this.sql.exec("UPDATE channel_links SET state = ? WHERE app = ?", r.state === "pending" ? "pending" : "unlinking", app);
        return refused("CHANNEL_DISCONNECT_FAILED", "the app's chat could not be released; disconnect again");
      }
      this.sql.exec("UPDATE channel_links SET state = 'off', secret_hash = NULL, expires_at = NULL, account = NULL WHERE app = ?", app);
      return { ok: true as const, status: "not_linked" as const, chatId: r.chat };
    });
  }
}

/** The person's channel calls from settings and from their own agent; anyone else is refused. */
export type ChannelsCall = { op: "view" } | { op: "start"; app: unknown } | { op: "disconnect"; app: unknown };

/**
 * One call, for the person alone. With no provider every app is unlisted and a link is refused before a secret is
 * minted, so nothing is left to undo (B-P18-05, B-P18-07); a disconnect still works, so a link outlives its provider.
 */
export async function runChannelsCall(channels: PersonChannels, provider: ChannelProvider | ChannelRefusal, person: string, requester: string, call: ChannelsCall) {
  if (requester !== person) return { ok: false as const, code: "CHANNELS_NOT_OWNER", reason: "a person's messaging apps are theirs alone" };
  const apps = "apps" in provider ? provider.apps : [];
  switch (call?.op) {
    case "view":
      return { ok: true as const, apps: channels.view(apps), ...(!("apps" in provider) ? { unavailable: { code: provider.code, reason: provider.reason } } : {}) };
    case "start": {
      if (!("apps" in provider)) return provider;
      if (!isChannelApp(call.app) || !apps.includes(call.app)) return refused("CHANNEL_APP_UNKNOWN", "this deploy cannot link that app");
      const started = await channels.start(call.app);
      return started.ok ? { ok: true as const, link: provider.linkUrl(call.app, started.secret), expiresAt: started.expiresAt } : started;
    }
    case "disconnect":
      return channels.disconnect(call.app);
    default:
      return refused("CHANNELS_CALL_INVALID", "no such call");
  }
}
