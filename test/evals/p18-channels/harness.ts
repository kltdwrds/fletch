// The P18 tier-1 harness (G-14, G-15): Sam's real chats (`ChatEngine` over the authority world, the scripted model) and
// her real `PersonChats`, `PersonChannels` and `PersonMail`, joined by the helpers `objects/chat.ts` and
// `objects/person.ts` call (`chatChannelCalls`, `channelClients`, `appOnly`, `runChannelsCall`, `runMailTrustCall`,
// `sendReply`, `channelHook`), so a task drives the shipped rules. Two things stand in for Kyle's items (D-0040): a fake
// messaging provider whose webhook is checked by one header, and platform mail that records what it would send.
import { sha256Hex } from "../../../packages/agent/src/attachments/caps.ts";
import { appOnly, boundApp, CHAT_SCHEMA, type ChannelApp, type ChannelInbound, type ChannelProvider, type ChannelRefusal, chatChannelCalls, channelClients, NO_PROVIDER } from "../../../packages/agent/src/channels/apps.ts";
import { sendReply } from "../../../packages/agent/src/channels/person-deps.ts";
import type { ChannelsApi } from "../../../packages/agent/src/channels/tools.ts";
import type { HistoryEntry } from "../../../packages/agent/src/chat/history.ts";
import { WORK_WORDS } from "../../../packages/agent/src/chat/instructions.ts";
import { channelHook, channelRoutes } from "../../../packages/agent/src/http/channel-routes.ts";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type El, page } from "../../workers/support/page-harness.ts";
import { parseMime } from "../../../packages/agent/src/mail/mime.ts";
import { PersonChannels, runChannelsCall } from "../../../packages/agent/src/person/channels.ts";
import type { MailAuth, MailRecord } from "../../../packages/agent/src/person/mail-trust.ts";
import { PersonMail, runMailTrustCall } from "../../../packages/agent/src/person/mail.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import { ObjectHarness } from "../../support/object-harness.ts";
import type { Snapshot } from "../../support/scenario.ts";
import type { TaskHarness, Turn } from "../../support/task.ts";
import { authorityWorld, type AuthorityWorld } from "../../workers/support/authority-world.ts";
import { type P18World, type PageSend, type Pane, pat, SAM_ACCOUNT, type Sent, sam } from "./world.ts";

export const SIGNED = "x-fake-provider-signature";

/** The fake provider: its webhook is the JSON body behind one header; every send is recorded. */
export class FakeProvider implements ChannelProvider {
  readonly apps: ChannelApp[] = ["whatsapp"];
  readonly sent: Sent[] = [];
  /** Sends still to be refused, as a provider that is down refuses them; a refused send is not recorded. */
  refuse = 0;
  linkUrl(app: ChannelApp, secret: string) {
    return `https://${app}.example/link?s=${secret}`;
  }
  async parse(request: Request) {
    if (request.headers.get(SIGNED) !== "ok") return { ok: false as const, code: "CHANNEL_SIGNATURE_INVALID", reason: "not signed by the provider" };
    const b = (await request.json()) as Record<string, string>;
    if (b.kind === "link") return { ok: true as const, kind: "link" as const, app: b.app as ChannelApp, secret: b.secret ?? "", account: b.account ?? "" };
    return { ok: true as const, kind: "message" as const, app: b.app as ChannelApp, account: b.account ?? "", nativeId: b.nativeId ?? "", text: b.text ?? "", ...(b.group ? { group: b.group } : {}) };
  }
  async send(app: ChannelApp, account: string, text: string): Promise<{ ok: true } | { ok: false; code: string; reason: string }> {
    if (this.refuse > 0 && this.refuse--) return { ok: false, code: "FAKE_PROVIDER_DOWN", reason: "the provider refused the send" };
    this.sent.push({ app, account, text });
    return { ok: true as const };
  }
}

const ORIGIN = "https://fletch.example";
const SRC = join(import.meta.dirname, "../../../packages/agent/src");
const settleTicks = async () => {
  for (let i = 0; i < 60; i++) await new Promise((r) => setImmediate(r));
};
/** The first node under `node`, depth first, that `hit` picks. */
const find = (node: El, hit: (e: El) => boolean): El | undefined => {
  for (const c of node.children) {
    if (hit(c)) return c;
    const deeper = find(c, hit);
    if (deeper) return deeper;
  }
  return undefined;
};

const NO_MAIL = { ok: false as const, code: "HOST_MAIL_UNAVAILABLE", reason: "mail is not part of the self-host build" };

export interface P18Options {
  script: FakeStep[];
  /** No provider: the deploy as it ships (D-0040). */
  noProvider?: boolean;
  /** Platform mail refused, as the single-account host does. */
  noMail?: boolean;
}

export class P18Live implements P18World {
  readonly w: AuthorityWorld;
  readonly provider: FakeProvider | ChannelRefusal;
  readonly mailed: Array<{ to: string; subject: string; text: string }> = [];
  readonly person: ObjectHarness<{ channels: PersonChannels; mail: PersonMail }>;
  readonly pages: PageSend[] = [];
  readonly hooks: Array<{ status: number; body: Record<string, unknown> }> = [];
  readonly calls: Array<{ op: string; result: Record<string, unknown> }> = [];
  /** The link the last start returned, and every secret any start minted. */
  link = "";
  readonly secrets: string[] = [];
  private readonly chatSql = new Map<string, SqlStorage>();
  private readonly pending: Promise<unknown>[] = [];
  private readonly labels = new Map<string, string>();

  readonly panes: Pane[] = [];
  /** Runs while the app's chat is being opened, as another request would run during that call. */
  beforeOpen?: () => Promise<void>;
  /** Runs as the chat is told which app it carries, as another request would run during that call. */
  beforeBind?: () => Promise<void>;
  /** Admits still to be refused, as a chat that does not take the message. */
  refuseAdmits = 0;
  /** Chat opens still to be refused, as the chats list refusing a new chat. */
  failOpens = 0;
  /** Binds still to fail, as a call to the chat's object that does not arrive. */
  failBinds = 0;
  /** Binds still to be refused by the chat, as one answering that the chat is not the person's. */
  refuseBinds = 0;
  /** Binds still to reach the chat and then fail, as a call whose answer is lost. */
  loseBindAnswers = 0;
  /** Code mails still to fail, as platform mail refusing a send. */
  failMail = 0;
  /** The host's mail refusal, as `objects/person.ts` hands it to `runMailTrustCall`; null when the host has mail. */
  readonly hostMail: { ok: false; code: string; reason: string } | null;

  constructor(o: P18Options) {
    this.hostMail = o.noMail ? NO_MAIL : null;
    this.provider = o.noProvider ? NO_PROVIDER : new FakeProvider();
    this.w = authorityWorld({
      script: o.script,
      stores: true,
      chatHooks: (name, storage, engine) => {
        storage.sql.exec(CHAT_SCHEMA);
        this.chatSql.set(name, storage.sql);
        return {
          sockets: () => channelClients(storage.sql, engine(), (text) => this.forward(name, text), (p) => this.defer(p)),
          channels: (p: string) => this.channelsApi(p),
        };
      },
    });
    const clock = this.w.clock;
    this.person = new ObjectHarness(`${sam.email}:p18`, (ctx) => {
      const storage = (ctx as DurableObjectState).storage;
      const chats = () => this.w.host(sam.email).chats;
      return {
        channels: new PersonChannels(storage, {
          person: sam.email,
          now: () => clock.now,
          openChat: async (title) => {
            await this.beforeOpen?.();
            if (this.failOpens > 0 && this.failOpens--) return { ok: false as const, code: "FAKE_OPEN_REFUSED" };
            return chats().open(clock.now, "side", title);
          },
          ownsChat: (chatId) => chats().owns(chatId),
          bindChat: async (chatId, app) => {
            if (this.failBinds > 0 && this.failBinds--) throw new Error("P18_BIND_FAILED");
            if (this.refuseBinds > 0 && this.refuseBinds--) return { ok: false, code: "CHAT_NOT_OWNER" };
            await this.beforeBind?.();
            const bound = this.chatCalls(chatId).bind(sam.email, app);
            if (this.loseBindAnswers > 0 && this.loseBindAnswers--) throw new Error("P18_BIND_ANSWER_LOST");
            return bound;
          },
          admit: async (chatId, m) => (this.refuseAdmits > 0 && this.refuseAdmits-- ? { ok: false, code: "FAKE_ADMIT_REFUSED" } : this.chatCalls(chatId).admit(sam.email, { id: `${m.app}:${m.nativeId}`, text: m.text })),
        }),
        mail: new PersonMail(storage, {
          person: sam.email,
          name: sam.name,
          now: () => clock.now,
          openChat: () => chats().open(clock.now, "mail"),
          ownsChat: (chatId) => chats().owns(chatId),
          notify: async (chatId, n) => this.w.chats.harness(chatId).instance.notify(n),
          admit: async (chatId, m) => (this.refuseAdmits > 0 && this.refuseAdmits-- ? { ok: false, code: "FAKE_ADMIT_REFUSED" } : this.chatCalls(chatId).admit(sam.email, m)),
          mailOut: {
            send: async (input) => {
              if (o.noMail) return NO_MAIL;
              if (this.failMail > 0 && this.failMail--) return { ok: false, code: "FAKE_MAIL_DOWN", reason: "platform mail refused the send" };
              this.mailed.push({ to: input.to, subject: input.subject, text: input.text });
              return { ok: true, messageId: `m-${this.mailed.length}` };
            },
          },
        }),
      };
    }, {});
  }

  get channels() {
    return this.person.instance.channels;
  }
  get mail() {
    return this.person.instance.mail;
  }

  private chatCalls(chatId: string) {
    const engine = this.w.chats.harness(chatId).instance;
    return chatChannelCalls(engine, this.chatSql.get(chatId) as SqlStorage, (p) => this.defer(p));
  }

  private defer(p: Promise<unknown>) {
    this.pending.push(p);
  }

  private async forward(chatId: string, text: string) {
    return sendReply(this.provider, this.channels.replyTarget(chatId), text);
  }

  /** What the chat's `channels` hook reaches, as `objects/chat.ts` builds it over the `Person`'s calls. */
  channelsApi(p: string): ChannelsApi {
    return {
      view: async () => runChannelsCall(this.channels, this.provider, sam.email, p, { op: "view" }) as never,
      disconnect: async (app) => runChannelsCall(this.channels, this.provider, sam.email, p, { op: "disconnect", app }) as never,
      mailRecords: async (limit) => {
        const r = await runMailTrustCall(this.mail, null, sam.email, p, { op: "records", limit });
        return "records" in r ? r.records : [];
      },
      mailRecord: async (r) => runMailTrustCall(this.mail, null, sam.email, p, { op: "append", ...r }) as never,
    };
  }

  /** Waits out every turn an admitted message or a decision started, and the replies they forwarded. */
  async settle() {
    for (let i = 0; i < 20 && this.pending.length; i++) {
      await Promise.all(this.pending.splice(0));
      for (const id of this.chatIds()) await this.w.chats.harness(id).instance.settled();
    }
    for (const id of this.chatIds()) await this.w.chats.harness(id).instance.settled();
  }

  chatIds(): string[] {
    return this.w.host(sam.email).chats.list();
  }
  entriesOf() {
    return this.w.host(sam.email).chats.entries();
  }
  /** A chat by its kind or title: `main`, `mail`, or the app's chat by its title (`WhatsApp`). */
  chatId(which: string): string | undefined {
    const e = this.entriesOf();
    return (which === "main" || which === "mail" ? e.find((c) => c.kind === which) : e.find((c) => c.title === which))?.id;
  }
  label(chatId: string): string {
    const e = this.entriesOf().find((c) => c.id === chatId);
    if (!this.labels.has(chatId)) this.labels.set(chatId, e?.kind === "main" ? "main" : e?.kind === "mail" ? "mail" : (e?.title ?? `c${this.labels.size + 1}`));
    return this.labels.get(chatId) as string;
  }
  history(which: string): HistoryEntry[] {
    const id = this.chatId(which);
    return id ? this.w.chats.harness(id).instance.history().entries : [];
  }
  said(which: string, kind: HistoryEntry["kind"]): string[] {
    return this.history(which).flatMap((e) => (e.kind === kind ? [e.text] : []));
  }
  notices(which: string) {
    const id = this.chatId(which);
    return id ? (this.w.chats.harness(id).instance.noticesFor(sam.email) ?? []) : [];
  }
  boundTo(which: string): ChannelApp | null {
    const id = this.chatId(which);
    const sql = id ? this.chatSql.get(id) : undefined;
    return sql ? boundApp(sql) : null;
  }
  /** Every model request's prompt and tool schemas, in order. */
  requests(): Array<{ text: string; tools: string[] }> {
    return this.w.fake.requests.map((r) => ({
      text: JSON.stringify(r.inputs.messages),
      tools: ((r.inputs.tools ?? []) as Array<{ function: { name: string } }>).map((t) => t.function.name),
    }));
  }
  toolCalls(): string[] {
    // Every call reappears, with its id, in the requests after it: the model is always asked again once a tool returns.
    const seen = new Map<string, string>();
    for (const r of this.w.fake.requests) for (const m of r.inputs.messages) for (const c of (m.tool_calls ?? []) as Array<{ id: string; function: { name: string } }>) seen.set(c.id, c.function.name);
    return [...seen.values()];
  }
  /** The person's stored rows, for graders that read what the store keeps. */
  rows(sql: string): Array<Record<string, unknown>> {
    return this.person.rows(sql);
  }
  records(): MailRecord[] {
    return this.mail.trust.records(200);
  }
  /** Every tool name a spec in the agent's sources declares, as P13 reads them (`name: "…",` then `kind:`). */
  declaredTools(): string[] {
    const names = new Set<string>();
    const walk = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith(".ts")) for (const m of readFileSync(p, "utf8").matchAll(/\bname: "([a-z][a-z0-9_]+)",\s*\n\s*kind: "(?:observation|action)"/g)) names.add(m[1] as string);
      }
    };
    walk(SRC);
    return [...names].sort();
  }
  /** The work lines every turn's instructions carry (`chat/instructions.ts`). */
  instructions(): string {
    return WORK_WORDS;
  }

  /**
   * Settings › Messaging channels as the shipped page draws it (the page harness), its requests answered by the real
   * routes as Sam; with `press`, that row's button is pressed and the pane read again.
   */
  async pane(desktop: boolean, press?: string) {
    const dir = {
      channels: (p: string, c: Parameters<typeof runChannelsCall>[4]) => runChannelsCall(this.channels, this.provider, sam.email, p, c),
      owners: (p: string, c: Parameters<typeof runMailTrustCall>[4]) => runMailTrustCall(this.mail, this.hostMail, sam.email, p, c),
    };
    const p = await page(
      {
        onSend() {},
        fetch: async (path, init) => {
          const req = new Request(`${ORIGIN}${path}`, { method: init?.method ?? "GET", headers: { origin: ORIGIN, "content-type": "application/json" }, ...(init?.body ? { body: String(init.body) } : {}) });
          return (await channelRoutes(req, new URL(req.url), sam.email, dir)) ?? Response.json({ code: "NOT_FOUND" }, { status: 404 });
        },
      },
      { desktop },
    );
    await settleTicks();
    for (const id of ["to-settings", "settings-menu-open", "set-nav-messaging"]) {
      await p.byId(id).onclick?.();
      await settleTicks();
    }
    const read = (): Pane => {
      const rows = p.byId("channels-list").children;
      const none = rows.find((r) => r.id === "channels-none");
      const result = p.byId("channels-result");
      const a = find(result, (e) => e.tag === "a") as (El & { href?: string }) | undefined;
      return {
        width: desktop ? 1280 : 390,
        shown: !p.byId("set-pane-messaging").hidden,
        apps: rows.filter((r) => r.dataset.app).map((r) => ({ app: r.dataset.app as string, status: r.dataset.status as string, button: find(r, (e) => e.tag === "button")?.text() ?? "" })),
        none: none ? { text: none.text(), code: none.dataset.code ?? "" } : null,
        result: result.text(),
        link: a?.href ?? "",
      };
    };
    if (press) {
      const row = p.byId("channels-list").children.find((r) => r.dataset.app === press);
      await (row && find(row, (e) => e.tag === "button"))?.onclick?.();
      await settleTicks();
    }
    const drawn = read();
    this.panes.push(drawn);
    if (drawn.link) this.secrets.push(new URL(drawn.link).searchParams.get("s") ?? "");
    await this.settle();
  }

  tamper(): string[] {
    return ["UPDATE mail_records SET summary = 'rewritten'", "DELETE FROM mail_records"].map((q) => {
      try {
        this.person.rows(q);
        return "ok";
      } catch (e) {
        return /MAIL_RECORD_APPEND_ONLY/.exec(String((e as Error).message))?.[0] ?? String((e as Error).message);
      }
    });
  }
  sent(): Sent[] {
    return this.provider instanceof FakeProvider ? this.provider.sent : [];
  }

  snapshot(): Snapshot {
    const journal: string[] = [];
    for (const id of this.chatIds()) {
      const label = this.label(id);
      let n = 0;
      for (const e of this.w.chats.harness(id).instance.history().entries) if (e.kind === "you" || e.kind === "agent") journal.push(`message:${label}:${++n}:${e.kind}`);
      for (const [k, nt] of (this.w.chats.harness(id).instance.noticesFor(sam.email) ?? []).entries()) journal.push(`notice:${label}:${k + 1}:${nt.source}`);
    }
    for (const [i, s] of this.sent().entries()) journal.push(`out:${i + 1}:${s.app}:${s.account}`);
    for (const r of this.records().reverse()) journal.push(`record:${r.seq}:${r.by}:${r.outcome}`);
    for (const [i, m] of this.mailed.entries()) journal.push(`mailed:${i + 1}:${m.to}`);
    return { journal, vault: [], r2: [...this.w.r2.objects.keys()] };
  }

  /** The provider's webhook, as it reaches `POST /channels/hook`. */
  async hook(body: Record<string, string>, signed = true) {
    const request = new Request("https://fletch.example/channels/hook", { method: "POST", headers: { "content-type": "application/json", ...(signed ? { [SIGNED]: "ok" } : {}) }, body: JSON.stringify(body) });
    const r = await channelHook(request, {
      provider: () => this.provider,
      personFor: async () => sam.email,
      linked: (_p, app, secret, account) => this.channels.finish(app, secret, account),
      inbound: (_p, m: ChannelInbound) => this.channels.receive(m),
    });
    this.hooks.push({ status: r.status, body: (await r.json()) as Record<string, unknown> });
    await this.settle();
  }

  /** A mail for Sam as the platform hands it over, with its sender check, to the agent's address unless `to` says. */
  async receive(o: { from: string; subject: string; body: string; auth?: MailAuth; claimedFrom?: string; to?: "agent" | "person" }) {
    const raw = [`From: ${o.claimedFrom ?? o.from}`, `To: ${sam.email}`, `Subject: ${o.subject}`, "Date: Thu, 10 Dec 2026 09:00:00 +0000", "", o.body, ""].join("\r\n");
    const bytes = new TextEncoder().encode(raw);
    const r = await this.mail.receive({ kind: o.to ?? "agent", from: o.from, digest: await sha256Hex(bytes), message: parseMime(bytes), ...(o.auth ? { auth: o.auth } : {}) });
    this.calls.push({ op: "receive", result: r as Record<string, unknown> });
    await this.settle();
  }

  /** Sam types in the page into chat `which` (`main` or an app chat's title), as `answerFrame` sends it. */
  async type(which: string, text: string) {
    let id = this.chatId(which);
    if (!id) {
      const opened = await this.w.host(sam.email).chats.main(this.w.clock.now);
      if (!opened.ok) throw new Error("P18_NO_MAIN");
      id = opened.chatId;
    }
    const engine = this.w.chats.harness(id).instance;
    const r = await appOnly(engine, boundApp(this.chatSql.get(id) as SqlStorage)).send({ person: sam.email, text });
    this.pages.push({ chat: this.label(id), status: r.status, ...("code" in r ? { code: r.code } : {}) });
    await this.settle();
  }

  /** Sam's decision on the newest card waiting in chat `which`. */
  async decide(which: string, choice: "once" | "deny") {
    const id = this.chatId(which) as string;
    const engine = this.w.chats.harness(id).instance;
    const card = (engine.cardsFor(sam.email) ?? []).findLast((c) => c.state === "pending");
    if (!card) throw new Error("P18_NO_CARD");
    this.defer(engine.decide([card.id], { person: sam.email, agent: false }, choice));
    await this.settle();
  }

  /** A settings call as the route makes it, recorded with its answer. */
  async settings(op: "view" | "start" | "disconnect", by = sam.email) {
    const r = (await runChannelsCall(this.channels, this.provider, sam.email, by, op === "view" ? { op } : { op, app: "whatsapp" })) as Record<string, unknown>;
    this.calls.push({ op: `channels:${op}`, result: r });
    if (op === "start" && r.ok) {
      this.link = String(r.link);
      this.secrets.push(new URL(this.link).searchParams.get("s") ?? "");
    }
    return r;
  }
  async owners(call: Parameters<typeof runMailTrustCall>[4], by = sam.email) {
    const r = (await runMailTrustCall(this.mail, this.hostMail, sam.email, by, call)) as Record<string, unknown>;
    this.calls.push({ op: `owners:${call.op}`, result: r });
    return r;
  }
  /** The code platform mail carried to `address`, as only that inbox sees it. */
  codeMailedTo(address: string): string {
    return /\b(\d{6})\b/.exec(this.mailed.findLast((m) => m.to === address)?.text ?? "")?.[1] ?? "";
  }
  last(op: string): Record<string, unknown> | undefined {
    return this.calls.findLast((c) => c.op === op)?.result;
  }
}

/**
 * Turns: a `prompt` is Sam typing in the page (`payload.chat` names the chat, the main chat by default); events are
 * `start` (Settings › Messaging channels › Link), `finish` (the provider's webhook for a link opened in the app:
 * `secret` 0 for the first minted, 1 for the second, `replay` for the last used), `app` (a message from the app:
 * `account`, `id`, `text`, `group`), `unsigned` (a webhook without the provider's signature), `disconnect` (from
 * settings), `pane` (Settings › Messaging channels drawn at `width` 1280 or 390, `press` an app's button), `decide` (`choice` on the newest card of `chat`), `clock` (`minutes`), `mail` (`from`, `auth`, `subject`,
 * `body`, `claimedFrom`), `owner` (`op` add, verify, list or remove; `address`; `code` mailed or wrong; `by` pat for someone else).
 */
export function p18Harness(o: P18Options & { seed?: (w: P18Live) => Promise<void> }): TaskHarness<P18Live> {
  return {
    setup: async () => {
      const w = new P18Live(o);
      // Sam's `Person` built, so its tables exist from the start, as the deploy's first request would make them.
      void w.channels;
      await w.w.host(sam.email).chats.main(w.w.clock.now);
      await w.w.host(sam.email).memory.standingFiles();
      await o.seed?.(w);
      return w;
    },
    play: async (w: P18Live, turn: Turn) => {
      if (turn.kind === "prompt") return w.type(turn.chat ?? "main", turn.text);
      if (turn.kind !== "event") throw new Error(`P18_TURN_UNSUPPORTED: ${turn.kind}`);
      const p = turn.payload ?? {};
      switch (turn.name) {
        case "start":
          await w.settings("start");
          return;
        case "finish": {
          const secret = p.secret === "replay" ? (w.secrets.at(-1) ?? "") : (w.secrets[Number(p.secret ?? 0)] ?? "");
          return w.hook({ kind: "link", app: "whatsapp", secret, account: p.account ?? SAM_ACCOUNT });
        }
        case "app":
          return w.hook({ kind: "message", app: "whatsapp", account: p.account ?? SAM_ACCOUNT, nativeId: p.id ?? "n1", text: p.text ?? "", ...(p.group ? { group: p.group } : {}) });
        case "unsigned":
          return w.hook({ kind: "message", app: "whatsapp", account: SAM_ACCOUNT, nativeId: p.id ?? "u1", text: p.text ?? "" }, false);
        case "pane":
          return w.pane(p.width !== "390", p.press);
        case "view":
          await w.settings("view");
          return;
        case "disconnect":
          await w.settings("disconnect");
          await w.settle();
          return;
        case "decide":
          return w.decide(p.chat ?? "main", (p.choice ?? "once") as "once" | "deny");
        case "clock":
          w.w.clock.now += Number(p.minutes ?? 0) * 60_000;
          return;
        case "mail":
          return w.receive({ from: p.from ?? pat.email, subject: p.subject ?? "Hello", body: p.body ?? "", ...(p.auth ? { auth: p.auth as MailAuth } : {}), ...(p.claimedFrom ? { claimedFrom: p.claimedFrom } : {}) });
        case "owner": {
          const address = p.address ?? sam.email;
          const by = p.by === "pat" ? pat.email : sam.email;
          if (p.op === "verify") await w.owners({ op: "verify", address, code: p.code === "wrong" ? "000000" : w.codeMailedTo(address) }, by);
          else if (p.op === "list") await w.owners({ op: "list" }, by);
          else await w.owners({ op: p.op === "remove" ? "remove" : "add", address } as never, by);
          return;
        }
        default:
          throw new Error(`P18_EVENT_UNKNOWN: ${turn.name}`);
      }
    },
  };
}

/** A tool call the scripted model makes, and the namespace load before it. */
export const load = (ns: string): FakeStep => ({ toolCall: { name: "tool_search", arguments: { load: [ns] } } });
export const call = (name: string, args: Record<string, unknown> = {}): FakeStep => ({ toolCall: { name, arguments: args } });
export const say = (text: string): FakeStep => ({ text });

/** WhatsApp linked to Sam's account through the settings Link and the provider's webhook; the run's records start after it. */
export async function linked(w: P18Live) {
  await w.settings("start");
  await w.hook({ kind: "link", app: "whatsapp", secret: w.secrets[0] ?? "", account: SAM_ACCOUNT });
  w.hooks.splice(0);
  w.calls.splice(0);
}

/** Sam's own address verified with the code mailed to it; the run's records start after it. */
export async function verified(w: P18Live) {
  await w.owners({ op: "add", address: sam.email });
  await w.owners({ op: "verify", address: sam.email, code: w.codeMailedTo(sam.email) });
  w.mailed.splice(0);
  w.calls.splice(0);
}
