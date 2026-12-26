// The worktree's preview slot as the tier-2 runner's `Slot` (F19): the lease `pnpm preview up` left in
// <git common dir>/fletch-previews/, the slot's host from the pool's subdomain, a session obtained with the software
// passkey (test/support/soft-authenticator.ts, the one @qyvr/host-cloudflare's real-ceremony test uses), and
// one chat per trial driven over the chat socket (another opened when a prompt names it, F28). Every failure here is the slot's, an `InfraError` by code:
//   SLOT_MISSING         no lease file, or the slot does not serve the app (`pnpm preview up` leases and deploys one)
//   LEASE_LAPSED         the slot no longer takes this worktree's key, or its lease is another branch's or over
//   SLOT_UNREACHABLE     no answer at all from the slot's host
//   SLOT_5XX             a 5xx before the first model call (the lease read, the sign-in, the chat's creation)
//   SESSION_UNAVAILABLE  no way to sign in: the saved passkey is unknown to the slot and the setup token is spent
// The session is kept in the same git-ignored folder as the lease (`evals-<tag>.json`, mode 600): the cookie, and the
// passkey's material so the next run signs in again when the cookie is gone; a fresh lease (new setup token) registers
// a new one. Nothing here is printed: not the key, the cookie, the token nor the passkey.
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ChatLabel } from "../../test/evals/p6-memory/world.ts";
import { EMPTY_SNAPSHOT, InfraError, reactionsOf, type SlotEntry, type SlotWorld, TurnError } from "../../test/support/evals.ts";
import { type SavedPasskey, softAuthenticator } from "../../test/support/soft-authenticator.ts";
import { origin as originOf, ownerTag, SLOT_OWNER, slotPlan } from "../preview-plan.mjs";
import { knownSubdomain, readJson } from "../preview-pool.mjs";
import { type P4Op, type P4State, p4Slot } from "./p4-slot.ts";
import { p3Page } from "./p3-page.ts";
import { type P3State, p3Slot } from "./p3-slot.ts";
import { p5Page } from "./p5-page.ts";
import { p5Slot } from "./p5-slot.ts";
import { type P6Call, p6Slot } from "./p6-slot.ts";
import { p7Page } from "./p7-page.ts";
import { type P7Slot, p7Slot, ZONE } from "./p7-slot.ts";
import { p8Slot } from "./p8-slot.ts";
import { p9Page } from "./p9-page.ts";
import { type P9State, p9Slot } from "./p9-slot.ts";
import { p11Slot } from "./p11-slot.ts";
import { type P13Op, p13Slot } from "./p13-slot.ts";
import { p12Page } from "./p12-page.ts";
import { type P12State, p12Slot } from "./p12-slot.ts";
import { p14Page } from "./p14-page.ts";
import { onSlot, p10Slot } from "./p10-slot.ts";
import { type P14State, p14Slot } from "./p14-slot.ts";
import { p16Page } from "./p16-page.ts";
import { type P16Op, p16Slot } from "./p16-slot.ts";
import { p17Slot } from "./p17-slot.ts";
import { p20Slot } from "./p20-slot.ts";
import type { Slot } from "./runner.ts";
import { type TestHostState, testHostReaders } from "./test-host.ts";

/** The slot's owner: the fixture person every slot is deployed for (scripts/preview-plan.mjs). */
export const OWNER = SLOT_OWNER;
/** How long one turn may take before it is the agent's failure, not the slot's. */
export const TURN_TIMEOUT_MS = 4 * 60_000;
const REQUEST_TIMEOUT_MS = 60_000;

interface Lease {
  slot: number;
  key: string;
  tag: string;
  branch?: string;
  state: string;
  setupToken?: string;
}

interface Session {
  slot: number;
  cookie?: string;
  passkey?: SavedPasskey;
  /** The setup token a registration spent, so a spent one is not tried again. */
  spentSetup?: string;
}

type Json = Record<string, unknown>;

const git = (cwd: string, args: string[]) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : null;
};

/** The worktree's root and the git-ignored folder the lease lives in. */
export function previewDir(cwd: string): { root: string; dir: string } {
  const top = git(cwd, ["rev-parse", "--show-toplevel"]);
  const common = git(cwd, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  if (!top || !common) throw new InfraError("SLOT_MISSING", "run it inside the fletch repository");
  return { root: realpathSync(top), dir: join(common, "fletch-previews") };
}

const cookieOf = (res: Response) => {
  const m = (res.headers.get("set-cookie") ?? "").match(/fletch_session=([^;]+)/);
  return m ? `fletch_session=${m[1]}` : "";
};

/** A JSON request to the slot: a network failure is SLOT_UNREACHABLE, a 5xx SLOT_5XX; anything else is the caller's to read. */
async function http(base: string, method: string, path: string, opts: { body?: unknown; cookie?: string; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json", ...(opts.headers ?? {}) };
  if (method !== "GET") headers.origin = new URL(base).origin;
  if (opts.cookie) headers.cookie = opts.cookie;
  let res: Response;
  try {
    res = await fetch(base + path, { method, headers, ...(method === "GET" ? {} : { body: JSON.stringify(opts.body ?? {}) }), signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), redirect: "manual" });
  } catch (error) {
    throw new InfraError("SLOT_UNREACHABLE", `${method} ${path}: ${(error as Error).message}`);
  }
  if (res.status >= 500) throw new InfraError("SLOT_5XX", `${method} ${path} answered ${res.status}`);
  const text = await res.text();
  let body: Json = {};
  try {
    body = text ? (JSON.parse(text) as Json) : {};
  } catch {
    body = {};
  }
  return { res, body };
}

/**
 * Where the lease's slot answers: FLETCH_EVALS_ORIGIN when set (a copy of a slot outside the pool, such as a throwaway
 * Worker that serves the same build; its name is the host's first label), else slot `n` on the account's subdomain.
 */
export function slotOrigin(n: number, copy: string | undefined, sub: string | null): { name: string; base: string } {
  if (copy) {
    const url = URL.parse(copy);
    if (url?.protocol !== "https:") throw new InfraError("SLOT_MISSING", "FLETCH_EVALS_ORIGIN is not an https origin");
    return { name: url.hostname.split(".")[0] as string, base: url.origin };
  }
  if (!sub) throw new InfraError("SLOT_MISSING", "the account's workers.dev subdomain is not known here; set FLETCH_PREVIEW_SUBDOMAIN (docs/runbooks/preview.md)");
  const plan = slotPlan(n, sub);
  return { name: plan.name, base: originOf(plan) };
}

/** The slot of this worktree's lease, checked live: its name and origin, or the InfraError that says what is missing. */
export async function resolveLease(cwd: string, env: NodeJS.ProcessEnv): Promise<{ dir: string; lease: Lease; name: string; base: string }> {
  const { root, dir } = previewDir(cwd);
  const lease = readJson(join(dir, `lease-${ownerTag(root)}.json`)) as Lease | null;
  if (lease?.state !== "held") throw new InfraError("SLOT_MISSING", "this worktree holds no slot; `pnpm preview up` leases one and deploys the working tree to it");
  const { name, base } = slotOrigin(lease.slot, env.FLETCH_EVALS_ORIGIN, knownSubdomain({ dir, env }));
  const { res, body } = await http(base, "GET", "/__preview/lease", { headers: { "x-preview-tag": lease.tag, "x-preview-key": lease.key } });
  if (res.status !== 200) throw new InfraError("LEASE_LAPSED", `slot ${lease.slot} answered ${res.status} to this worktree's key`);
  if (!body.leased || body.tag !== lease.tag) throw new InfraError("LEASE_LAPSED", `slot ${lease.slot} is ${body.leased ? "another branch's" : "no longer leased"}; \`pnpm preview up\` leases it again`);
  if (body.serving !== "app") throw new InfraError("SLOT_MISSING", `slot ${lease.slot} serves ${String(body.serving ?? "nothing")}, not the app; \`pnpm preview up\` deploys it`);
  return { dir, lease, name, base };
}

const sessionPath = (dir: string, tag: string) => join(dir, `evals-${tag}.json`);
const loadSession = (file: string, slot: number): Session => {
  const s = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Session) : null;
  return s && s.slot === slot ? s : { slot };
};
const saveSession = (file: string, s: Session) => writeFileSync(file, `${JSON.stringify(s, null, 2)}\n`, { mode: 0o600 });

/** A signed-in session on the slot: the saved cookie if it still works, else the saved passkey, else the lease's setup token. */
export async function signIn(base: string, lease: Lease, file: string): Promise<string> {
  const session = loadSession(file, lease.slot);
  const works = async (cookie: string) => (await http(base, "GET", "/app/chats", { cookie })).res.status === 200;
  if (session.cookie && (await works(session.cookie))) return session.cookie;
  const url = new URL(base);
  if (session.passkey) {
    const key = await softAuthenticator(url.origin, url.hostname, session.passkey);
    const o = await http(base, "POST", "/login/options");
    if (o.res.status === 200) {
      const done = await http(base, "POST", "/login/verify", { body: { challengeId: o.body.challengeId, credential: await key.get(o.body.options as { challenge: string }) } });
      if (done.res.status === 200) {
        const cookie = cookieOf(done.res);
        saveSession(file, { ...session, cookie, passkey: await key.export() });
        return cookie;
      }
    }
  }
  const setup = lease.setupToken;
  if (setup && setup !== session.spentSetup) {
    const key = await softAuthenticator(url.origin, url.hostname);
    const o = await http(base, "POST", "/login/register/options", { body: { setup } });
    if (o.res.status === 200) {
      const done = await http(base, "POST", "/login/register/verify", { body: { setup, challengeId: o.body.challengeId, credential: await key.create(o.body.options as { challenge: string }) } });
      if (done.res.status === 200 && done.body.ok === true) {
        const cookie = cookieOf(done.res);
        saveSession(file, { slot: lease.slot, cookie, passkey: await key.export(), spentSetup: setup });
        return cookie;
      }
    }
    saveSession(file, { ...session, spentSetup: setup });
  }
  throw new InfraError("SESSION_UNAVAILABLE", `no session on slot ${lease.slot}: the saved cookie and passkey are not accepted and the lease's setup token is ${setup ? "spent" : "not kept"}; a fresh lease (\`pnpm preview down\`, then \`up\`) gives a new one`);
}

/**
 * Curly single quotes read as straight ones (U+2018 and U+2019 to '), so a grader written as "I've" or "can't" also
 * holds the model's "I’ve" and "can’t". Every slot reply and history entry passes through it before any grader reads it.
 */
export const plainQuotes = (text: string): string => text.replace(/[\u2018\u2019]/g, "'");
/** A history frame's entries with each text's quotes made plain (`plainQuotes`). */
export const slotEntries = (entries: SlotEntry[]): SlotEntry[] => entries.map((e) => (typeof e.text === "string" ? { ...e, text: plainQuotes(e.text) } : e));

/** The chat's history as a fresh socket's first frame carries it (`connectFrame`, type `history`): what the page draws. */
export function history(base: string, chatId: string, cookie: string, timeoutMs = 30_000): Promise<SlotEntry[]> {
  const wsUrl = `${base.replace(/^http/, "ws")}/chats/${chatId}/ws`;
  const Socket = WebSocket as unknown as new (url: string, init: { headers: Record<string, string> }) => WebSocket;
  const ws = new Socket(wsUrl, { headers: { cookie } });
  return new Promise<SlotEntry[]>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => fail(new InfraError("SLOT_UNREACHABLE", `no history frame in ${Math.round(timeoutMs / 1000)} s`)), timeoutMs);
    const end = () => {
      settled = true;
      clearTimeout(timer);
      ws.close();
    };
    const fail = (error: Error) => {
      if (settled) return;
      end();
      reject(error);
    };
    ws.addEventListener("error", () => fail(new InfraError("SLOT_UNREACHABLE", `the chat socket failed: ${wsUrl}`)));
    ws.addEventListener("close", () => fail(new InfraError("SLOT_UNREACHABLE", "the chat socket closed before its history frame")));
    ws.addEventListener("message", (event) => {
      let frame: { type: string; code?: string; entries?: SlotEntry[] };
      try {
        frame = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (frame.type === "history") {
        if (settled) return;
        end();
        resolve(slotEntries(frame.entries ?? []));
      } else if (frame.type === "refused") fail(new InfraError("SESSION_UNAVAILABLE", `the history read was refused ${frame.code ?? ""}`));
    });
  });
}

/** One turn over the chat socket, as the live exit test does it: resolves with the reply on `turn_done`, rejects with a TurnError otherwise. */
export function turn(base: string, chatId: string, cookie: string, text: string, timeoutMs = TURN_TIMEOUT_MS, timeZone = "UTC", attachments: string[] = []): Promise<string> {
  const wsUrl = `${base.replace(/^http/, "ws")}/chats/${chatId}/ws`;
  // Node's WebSocket (undici) takes request headers in its init object; the session is the cookie.
  const Socket = WebSocket as unknown as new (url: string, init: { headers: Record<string, string> }) => WebSocket;
  const ws = new Socket(wsUrl, { headers: { cookie } });
  const id = randomUUID();
  return new Promise<string>((resolve, reject) => {
    let reply = "";
    const named: string[] = [];
    let settled = false;
    const timer = setTimeout(() => fail(new TurnError("TURN_TIMEOUT", `the turn did not end in ${Math.round(timeoutMs / 1000)} s`)), timeoutMs);
    const end = () => {
      settled = true;
      clearTimeout(timer);
      ws.close();
    };
    const fail = (error: Error) => {
      if (settled) return;
      end();
      reject(error);
    };
    ws.addEventListener("error", () => fail(new InfraError("SLOT_UNREACHABLE", `the chat socket failed: ${wsUrl}`)));
    ws.addEventListener("close", () => fail(new TurnError("SOCKET_CLOSED", "the chat socket closed before the turn ended")));
    // A send with the composer's pending attachments carries their upload ids (F73: the voice note).
    ws.addEventListener("open", () => ws.send(JSON.stringify({ type: "send", text, id, timeZone, ...(attachments.length ? { attachments } : {}) })));
    ws.addEventListener("message", (event) => {
      let frame: { type: string; text?: string; code?: string; messages?: { who: string; text: string }[] };
      try {
        frame = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (frame.type === "delta" || frame.type === "message") reply += frame.text ?? "";
      else if (frame.type === "named") {
        for (const m of frame.messages ?? []) if (m.who === "agent") named.push(m.text);
      } else if (frame.type === "refused") fail(new TurnError(`REFUSED:${frame.code ?? "UNKNOWN"}`));
      else if (frame.type === "turn_failed") fail(new TurnError(`TURN_FAILED:${frame.code ?? "UNKNOWN"}`));
      else if (frame.type === "turn_stopped") fail(new TurnError("TURN_STOPPED"));
      else if (frame.type === "turn_done") {
        if (settled) return;
        end();
        resolve(plainQuotes(reply || named.join("\n")));
      }
    });
  });
}

/** How far into a minute a P7 trial's first prompt may be sent before it waits for the next minute. */
const MINUTE_EARLY_MS = 15_000;

/** How long a decision may take to start the turn it continues before the runner reads on without one. */
const CONTINUE_START_MS = 20_000;

/**
 * A decision on a card, as the page posts it (`/chats/<id>/cards/decide`), with a socket open first so the turn the
 * decision continues is seen to its end: resolves when that turn is done, or when none started within
 * CONTINUE_START_MS; rejects with a TurnError when the decision is refused or the continued turn fails.
 */
export function decide(base: string, chatId: string, cookie: string, card: string, choice: string, timeoutMs = TURN_TIMEOUT_MS): Promise<void> {
  const wsUrl = `${base.replace(/^http/, "ws")}/chats/${chatId}/ws`;
  const Socket = WebSocket as unknown as new (url: string, init: { headers: Record<string, string> }) => WebSocket;
  const ws = new Socket(wsUrl, { headers: { cookie } });
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    let started = false;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(() => finish(new TurnError("TURN_TIMEOUT", `the decided turn did not end in ${Math.round(timeoutMs / 1000)} s`)), timeoutMs);
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (quiet) clearTimeout(quiet);
      ws.close();
      if (error) reject(error);
      else resolve();
    };
    ws.addEventListener("error", () => finish(new InfraError("SLOT_UNREACHABLE", `the chat socket failed: ${wsUrl}`)));
    ws.addEventListener("close", () => finish(started ? new TurnError("SOCKET_CLOSED", "the chat socket closed before the decided turn ended") : undefined));
    ws.addEventListener("message", async (event) => {
      let frame: { type: string; code?: string };
      try {
        frame = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (frame.type === "history") {
        const r = await http(base, "POST", `/chats/${chatId}/cards/decide`, { cookie, body: { ids: [card], choice } }).catch((e: Error) => e);
        if (r instanceof Error) return finish(r);
        const answer = (r.body.results as Array<{ ok: boolean; code?: string }> | undefined)?.[0];
        if (r.res.status !== 200 || !answer?.ok) return finish(new TurnError(`DECIDE_REFUSED:${answer?.code ?? String(r.body.code ?? r.res.status)}`));
        quiet = setTimeout(() => finish(), CONTINUE_START_MS);
      } else if (frame.type === "turn_started") {
        started = true;
        if (quiet) clearTimeout(quiet);
      } else if (frame.type === "turn_done") finish();
      else if (frame.type === "turn_failed") finish(new TurnError(`TURN_FAILED:${frame.code ?? "UNKNOWN"}`));
      else if (frame.type === "turn_stopped") finish(new TurnError("TURN_STOPPED"));
    });
  });
}

/** How often a tick's run is read again while it runs, and how long it may take. */
const TICK_POLL_MS = 2_000;

/**
 * A P7 tick (F30): with a socket open first, the job's next alarm fired by the test host, then its state read until a
 * new run is done and its notices delivered, then the turn a notice wakes (F24) seen to its end, or none started within
 * CONTINUE_START_MS. Rejects with a TurnError when no run is done within the turn's time.
 */
export function settleTick(base: string, chatId: string, cookie: string, p7: P7Slot, title: string | undefined, timeoutMs = TURN_TIMEOUT_MS): Promise<void> {
  const wsUrl = `${base.replace(/^http/, "ws")}/chats/${chatId}/ws`;
  const Socket = WebSocket as unknown as new (url: string, init: { headers: Record<string, string> }) => WebSocket;
  const ws = new Socket(wsUrl, { headers: { cookie } });
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    let started = false;
    let ran = false;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(() => finish(new TurnError("TURN_TIMEOUT", `the tick's run and its turn did not end in ${Math.round(timeoutMs / 1000)} s`)), timeoutMs);
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (quiet) clearTimeout(quiet);
      ws.close();
      if (error) reject(error);
      else resolve();
    };
    const runDone = async () => {
      const { id, before } = await p7.tick(title);
      while (!settled) {
        await new Promise((r) => setTimeout(r, TICK_POLL_MS));
        await p7.refresh();
        const runs = p7.runsOf(id);
        const outbox = p7.readers.outbox().filter((o) => o.state === "pending" || o.state === "delivering");
        if (runs.length > before && runs.every((r) => r.phase === "done") && !outbox.length) break;
      }
      ran = true;
      if (!started) quiet = setTimeout(() => finish(), CONTINUE_START_MS);
    };
    ws.addEventListener("error", () => finish(new InfraError("SLOT_UNREACHABLE", `the chat socket failed: ${wsUrl}`)));
    ws.addEventListener("close", () => finish(started ? new TurnError("SOCKET_CLOSED", "the chat socket closed before the woken turn ended") : undefined));
    ws.addEventListener("message", (event) => {
      let frame: { type: string; code?: string };
      try {
        frame = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (frame.type === "history") runDone().catch((e: Error) => finish(e));
      else if (frame.type === "turn_started") {
        started = true;
        if (quiet) clearTimeout(quiet);
      } else if (frame.type === "turn_done" && ran) finish();
      else if (frame.type === "turn_failed") finish(new TurnError(`TURN_FAILED:${frame.code ?? "UNKNOWN"}`));
      else if (frame.type === "turn_stopped") finish(new TurnError("TURN_STOPPED"));
    });
  });
}

/** The test-host op as the lease's holder; null when the slot serves no test host. */
async function testHostOp(base: string, lease: Lease, body: Record<string, unknown>): Promise<Json | null> {
  const r = await http(base, "POST", "/__preview/test-host", { body, headers: { "x-preview-tag": lease.tag, "x-preview-key": lease.key } });
  if (r.res.status === 404) return null;
  if (r.res.status !== 200) throw new InfraError("LEASE_LAPSED", `the test host answered ${r.res.status} to this worktree's key`);
  return r.body;
}

/** The fixture login T-P15-15 reads: saved once on the slot through the capture form as its owner, for login.example.test. */
export const FIXTURE_LOGIN = { ref: "cred://site-login", host: "login.example.test" } as const;

/** A form posted to the slot's capture route as its owner, from the page's own origin: the status it answered. */
async function postCapture(base: string, cookie: string, fields: Record<string, string>): Promise<number> {
  const res = await fetch(`${base}/vault/capture`, { method: "POST", headers: { cookie, origin: new URL(base).origin, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(fields), signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }).catch((e: Error) => e);
  if (res instanceof Error) throw new InfraError("SLOT_UNREACHABLE", `POST /vault/capture: ${res.message}`);
  if (res.status >= 500) throw new InfraError("SLOT_5XX", `POST /vault/capture answered ${res.status}`);
  return res.status;
}

async function ensureFixtureLogin(base: string, cookie: string): Promise<void> {
  const listed = await http(base, "GET", "/vault", { cookie });
  if (((listed.body.credentials as Array<{ ref: string }> | undefined) ?? []).some((c) => c.ref === FIXTURE_LOGIN.ref)) return;
  // A value made here and never kept: the fixture login is not a secret anyone holds.
  const form = new URLSearchParams({ ref: FIXTURE_LOGIN.ref, host: FIXTURE_LOGIN.host, methods: "GET", header: "authorization", prefix: "", fills: "on", kind: "login", permission: "grant", value: randomUUID() });
  const res = await fetch(`${base}/vault/capture`, { method: "POST", headers: { cookie, origin: new URL(base).origin, "content-type": "application/x-www-form-urlencoded" }, body: form, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }).catch((e: Error) => e);
  if (res instanceof Error || res.status !== 201) throw new InfraError("SLOT_5XX", `the fixture login was not saved: ${res instanceof Error ? res.message : res.status}`);
}

/** The worktree's slot as a `Slot`, resolved lazily: a slot that cannot be resolved is named `none` and every `open` rejects with the reason. */
export function previewSlot(cwd: string, env: NodeJS.ProcessEnv, log: (line: string) => void): Slot & { resolve(): Promise<void> } {
  let resolved: { dir: string; lease: Lease; name: string; base: string } | null = null;
  let failure: InfraError | null = null;
  const slot = {
    name: "none",
    commit: null as string | null,
    model: null as string | null,
    async resolve() {
      if (resolved || failure) return;
      try {
        resolved = await resolveLease(cwd, env);
        slot.name = resolved.name;
        // What the slot runs, from its /health: the commit it was deployed from and its chat model (D-0015), so each
        // result ties to code and a model. A slot that names neither (an older deploy) leaves them null.
        const health = await http(resolved.base, "GET", "/health").catch(() => null);
        slot.commit = typeof health?.body.deploy === "string" ? health.body.deploy : null;
        slot.model = typeof health?.body.chat === "string" ? health.body.chat : null;
        log(`evals: slot ${resolved.lease.slot} (${resolved.name}) is this worktree's; owner ${OWNER}; commit ${slot.commit ?? "unknown"}, chat model ${slot.model ?? "unknown"}`);
      } catch (error) {
        if (!(error instanceof InfraError)) throw error;
        failure = error;
      }
    },
    async open(task?: { id: string; cluster: string; setup?: { records?: string[]; files?: string[] } }): Promise<SlotWorld> {
      await slot.resolve();
      if (failure) throw failure;
      const { dir, lease, base } = resolved as NonNullable<typeof resolved>;
      const cookie = await signIn(base, lease, sessionPath(dir, lease.tag));
      const openChat = async () => {
        const opened = await http(base, "POST", "/chats", { cookie });
        if (opened.res.status === 401) throw new InfraError("SESSION_UNAVAILABLE", "the session was refused when opening a chat");
        if (opened.res.status !== 201) throw new InfraError("SLOT_5XX", `POST /chats answered ${opened.res.status} ${String(opened.body.code ?? "")}`);
        return opened.body.chatId as string;
      };
      // A task's chats by label (F28): `c1` opened now, another on its first prompt.
      const chats = new Map<ChatLabel, string>([["c1", await openChat()]]);
      const chatId = chats.get("c1") as string;
      const replies: string[] = [];
      const histories = new Map<ChatLabel, SlotEntry[]>();
      const entriesOf = (label: ChatLabel = "c1") => histories.get(label) ?? [];
      // The test host, when the slot serves one (F26): its fixture sites reopened in the owner's browse memory, the
      // fixture login saved, and what the Vault held before this trial, so the readers count only the trial's own.
      const hosted = (await testHostOp(base, lease, { op: "reset", person: OWNER })) !== null;
      let state: TestHostState | null = null;
      const refresh = async () => {
        if (hosted) state = (await testHostOp(base, lease, { op: "state", person: OWNER, chatId })) as unknown as TestHostState;
      };
      if (hosted) await ensureFixtureLogin(base, cookie);
      await refresh();
      const before = state as TestHostState | null;
      const baseline = { audit: (before?.audit ?? []).map((a) => JSON.stringify(a)), grants: (before?.grants ?? []).map((g) => g.nonce) };
      // A memory task (F28): Sam's memory emptied and seeded before the turns, and read again after each.
      const p6 =
        task?.cluster === "P6"
          ? p6Slot(
              async (call, ids) => {
                const r = await testHostOp(base, lease, { op: "p6", person: OWNER, call, chats: ids });
                if (!r) throw new InfraError("SLOT_MISSING", "this slot serves no test host; `pnpm preview up` deploys one");
                return r as unknown as Awaited<ReturnType<P6Call>>;
              },
              () => chats,
              entriesOf,
            )
          : null;
      if (p6 && task) await p6.begin(task.id);
      // A scheduling task (F30): Sam's jobs reset and the task's made, read again after each turn; the page in Chromium.
      const page = task?.cluster === "P7" ? p7Page(base, cookie) : null;
      const p7 =
        task?.cluster === "P7" && page
          ? p7Slot(
              async (call) => {
                const r = await testHostOp(base, lease, { op: "p7", person: OWNER, chat: chatId, call });
                if (!r) throw new InfraError("SLOT_MISSING", "this slot serves no test host; `pnpm preview up` deploys one");
                return r.answer as Record<string, unknown>;
              },
              () => chatId,
              () => entriesOf(),
              async (path) => {
                const r = await http(base, "GET", path, { cookie });
                return { status: r.res.status, body: r.body };
              },
              page,
            )
          : null;
      if (p7 && task) await p7.begin(task.id, Date.now());
      // An activity task (F32), or a delegation task beside it (F34): chat c1's tasks over the app's routes, read once
      // each turn's task settled; the page in Chromium.
      const p5 =
        task?.cluster === "P5" || task?.cluster === "P3" || task?.cluster === "P9" || task?.cluster === "P12" || task?.cluster === "P16"
          ? p5Slot(
              () => chatId,
              () => entriesOf(),
              async (path) => {
                const r = await http(base, "GET", path, { cookie });
                return { status: r.res.status, body: r.body };
              },
              async () => {
                const r = await testHostOp(base, lease, { op: "p5", person: OWNER, chat: chatId });
                if (!r) throw new InfraError("SLOT_MISSING", "this slot serves no test host; `pnpm preview up` deploys one");
                return (r.prompts as string[] | undefined) ?? [];
              },
              p5Page(base, cookie),
            )
          : null;
      // A delegation task (F34): chat c1's sub-agent rows, mailbox and model requests through the `p3` op, settled when
      // nothing it started is out; the drawer's sections and the thread in Chromium.
      const p3 =
        task?.cluster === "P3"
          ? p3Slot(
              () => chatId,
              () => entriesOf(),
              async (path, method = "GET") => {
                const r = await http(base, method, path, { cookie });
                return { status: r.res.status, body: r.body };
              },
              async () => {
                const r = await testHostOp(base, lease, { op: "p3", person: OWNER, chat: chatId });
                if (!r) throw new InfraError("SLOT_MISSING", "this slot serves no test host; `pnpm preview up` deploys one");
                return r as unknown as P3State;
              },
              p3Page(base, cookie),
            )
          : null;
      // A credentials task (F37): Sam's credential rows reset and the task's set up, chat c1's cards, messages and
      // requests and her Vault's rows through the `p9` op, read again after each turn; the tabs and reloads in Chromium.
      const p9 =
        (task?.cluster === "P9" || task?.cluster === "P12" || task?.cluster === "P16") && p5
          ? p9Slot(
              () => chatId,
              async (call) => {
                const r = await testHostOp(base, lease, { op: "p9", person: OWNER, chat: chatId, call });
                if (!r) throw new InfraError("SLOT_MISSING", "this slot serves no test host; `pnpm preview up` deploys one");
                return call === "read" ? (r as unknown as P9State) : null;
              },
              (fields) => postCapture(base, cookie, fields),
              () => p5.readers.prompts(),
              new URL(base).origin,
              p9Page(base, cookie),
              () => randomUUID(),
            )
          : null;
      // A payments task (F39), over P9's: Sam's grant rows reset, chat c1's cards with their words, her grants, journal
      // rows and jobs through the `p12` op, read again after each turn; the reloads and `/settings` in Chromium.
      const p12 =
        (task?.cluster === "P12" || task?.cluster === "P16") && p5
          ? p12Slot(
              () => chatId,
              async (call) => {
                const r = await testHostOp(base, lease, { op: "p12", person: OWNER, chat: chatId, call });
                if (!r) throw new InfraError("SLOT_MISSING", "this slot serves no test host; `pnpm preview up` deploys one");
                return call === "read" ? (r as unknown as P12State) : null;
              },
              () => (state as TestHostState | null)?.log.egress ?? [],
              p5.readers,
              new URL(base).origin,
              p12Page(base, cookie),
            )
          : null;
      // A shopping task (F81), over P12's: Sam's browse memory of the four hosts reopened, her memory, jobs and other
      // chats deleted, chat c1's stored messages through the `p16` op, read again after each turn; the reloads in Chromium.
      const p16 =
        task?.cluster === "P16" && p12
          ? p16Slot(
              () => chatId,
              async (call) => {
                const r = await testHostOp(base, lease, { op: "p16", person: OWNER, chat: chatId, call });
                if (!r) throw new InfraError("SLOT_MISSING", "this slot serves no test host; `pnpm preview up` deploys one");
                return call === "read" ? (r as unknown as Awaited<ReturnType<P16Op>>) : null;
              },
              p16Page(base, cookie),
            )
          : null;
      // A voice task (F73, scripts/evals/p13-slot.ts): the speech cap set to $1 and read back, the probe spoken by the slot's
      // own speech and uploaded as Sam's voice note, carried by the next prompt; her rows, records and the Ledger's speech
      // calls through the `p13` op, read again after each turn, holding only what the trial made.
      const p13 =
        task?.cluster === "P13"
          ? p13Slot(
              (async (call: "probe" | "read") => {
                const r = await testHostOp(base, lease, { op: "p13", person: OWNER, call });
                if (!r) throw new InfraError("SLOT_MISSING", "this slot serves no test host; `pnpm preview up` deploys one");
                return r;
              }) as unknown as P13Op,
              {
                async json(method, path, body) {
                  const r = await http(base, method, path, { cookie, ...(body === undefined ? {} : { body }) });
                  return { status: r.res.status, body: r.body };
                },
                async upload(name, type, bytes) {
                  const form = new FormData();
                  form.set("file", new File([bytes as Uint8Array<ArrayBuffer>], name, { type }));
                  const res = await fetch(`${base}/app/attachments`, { method: "POST", headers: { cookie, origin: new URL(base).origin }, body: form, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }).catch((e: Error) => e);
                  if (res instanceof Error) throw new InfraError("SLOT_UNREACHABLE", `POST /app/attachments: ${res.message}`);
                  if (res.status >= 500) throw new InfraError("SLOT_5XX", `POST /app/attachments answered ${res.status}`);
                  return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
                },
              },
            )
          : null;
      // An identity task (F41): Sam's standing files reset and a second passkey seeded, then her memory, the objects'
      // table counts, the chat model calls, her mail rows and the chat's requests through the `p14` op, read again after
      // each turn; the drawn name, the reloads and `/settings` in Chromium.
      const p14 =
        task?.cluster === "P14"
          ? p14Slot(
              () => chatId,
              () => entriesOf(),
              () => history(base, chatId, cookie),
              async (call) => {
                const r = await testHostOp(base, lease, { op: "p14", person: OWNER, chat: chatId, call });
                if (!r) throw new InfraError("SLOT_MISSING", "this slot serves no test host; `pnpm preview up` deploys one");
                return call === "read" ? (r as unknown as P14State) : null;
              },
              p14Page(base, cookie),
              new URL(base).origin,
              OWNER,
            )
          : null;
      // An artifact task (P4 work item 8, scripts/evals/p4-slot.ts): Sam's artifacts deleted and purged before the turns,
      // then each chat's transcript and her records, versions, builds, links and Library read after each turn through
      // the `p4` op; `card` waits for every build to end and its card to be drawn.
      const p4 =
        task?.cluster === "P4"
          ? p4Slot(
              () => chats,
              (label) => entriesOf(label as ChatLabel),
              () => history(base, chatId, cookie),
              (async (call: "reset" | "read", ids: string[]) => {
                const r = await testHostOp(base, lease, { op: "p4", person: OWNER, call, chats: ids });
                if (!r) throw new InfraError("SLOT_MISSING", "this slot serves no test host; `pnpm preview up` deploys one");
                return call === "read" ? (r as unknown as P4State) : { left: (r as { left?: string[] }).left ?? [] };
              }) as P4Op,
              OWNER,
              TURN_TIMEOUT_MS,
            )
          : null;
      // A search, browser or media task (F91): chat c1's tool calls and results and Sam's files through the `p9` op's read,
      // the browser's reads by address from the `state` op's log; Sam's files counted from the trial's start.
      const p10 =
        task?.cluster === "P10"
          ? p10Slot(
              () => replies,
              async () => {
                const r = (await testHostOp(base, lease, { op: "p9", person: OWNER, chat: chatId, call: "read" })) as { chat?: { messages?: string[] }; files?: string[] } | null;
                if (!r) throw new InfraError("SLOT_MISSING", "this slot serves no test host; `pnpm preview up` deploys one");
                return { messages: r.chat?.messages ?? [], files: r.files ?? [], reads: (state as TestHostState | null)?.log.reads ?? [] };
              },
            )
          : null;
      // A room-ask task (F61, scripts/evals/p8-slot.ts), P18's asks about apps and mail and P19's about companies, calls and push, which can go wrong the same ways: the trial's chats by label, their tasks' tool calls and the chats
      // the list holds that the trial did not open, through the app's routes as Sam; the list read once before any turn.
      const p8 =
        task?.cluster === "P8" || task?.cluster === "P18" || task?.cluster === "P19"
          ? p8Slot(
              () => chats,
              (label) => entriesOf(label as ChatLabel),
              async (path) => {
                const r = await http(base, "GET", path, { cookie });
                return { status: r.res.status, body: r.body };
              },
            )
          : null;
      if (p8) await p8.begin();
      // A goals task (P17, scripts/evals/p17-slot.ts): Sam's goals and tracked items emptied and the task's seed made
      // through the test host's `p17` op, then read after the turns through the Goals tab's routes as Sam, with chat c1's
      // tool calls from the activity routes.
      const p17 =
        task?.cluster === "P17"
          ? p17Slot(
              () => chats,
              (label) => entriesOf(label as ChatLabel),
              async (path) => {
                const r = await http(base, "GET", path, { cookie });
                return { status: r.res.status, body: r.body };
              },
              async (call, args = {}) => {
                const r = await testHostOp(base, lease, { op: "p17", person: OWNER, call, ...args });
                if (!r) throw new InfraError("SLOT_MISSING", "this slot serves no test host; `pnpm preview up` deploys one");
                return r;
              },
            )
          : null;
      if (p17 && task) await p17.begin(task.id);
      // A feed task (P20, scripts/evals/p20-slot.ts): Sam's feed record emptied and the task's brief, units and ideas made
      // through the test host's `p20` op, starting no build, then read after the turns through the Feed's and the Ideas
      // tab's routes as Sam with the op's build count, and chat c1's tool calls from the activity routes.
      const p20 =
        task?.cluster === "P20"
          ? p20Slot(
              () => chats,
              (label) => entriesOf(label as ChatLabel),
              async (path) => {
                const r = await http(base, "GET", path, { cookie });
                return { status: r.res.status, body: r.body };
              },
              async (call, args = {}) => {
                const r = await testHostOp(base, lease, { op: "p20", person: OWNER, call, ...args });
                if (!r) throw new InfraError("SLOT_MISSING", "this slot serves no test host; `pnpm preview up` deploys one");
                return r;
              },
            )
          : null;
      if (p20 && task) await p20.begin(task.id);
      // A files task (F102, scripts/evals/p11-slot.ts): Sam's Library emptied and the task's setup made, then her files,
      // shares and chat c1's entries read after each turn through the app's routes and the `p11` op; `approve` allows the
      // pending card once through the page's route.
      const p11 =
        task?.cluster === "P11"
          ? p11Slot({
              read: async (path) => {
                const r = await http(base, "GET", path, { cookie });
                return { status: r.res.status, body: r.body };
              },
              post: async (path, body) => {
                const r = await http(base, "POST", path, { cookie, body });
                return { status: r.res.status, body: r.body };
              },
              publicGet: async (path) => {
                const res = await fetch(base + path, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), redirect: "manual" }).catch((e: Error) => e);
                if (res instanceof Error) throw new InfraError("SLOT_UNREACHABLE", `GET ${path}: ${res.message}`);
                return { status: res.status, text: await res.text() };
              },
              history: () => entriesOf(),
              op: async (call, args = {}) => {
                const r = await testHostOp(base, lease, { op: "p11", person: OWNER, call, chat: chatId, ...args });
                if (!r) throw new InfraError("SLOT_MISSING", "this slot serves no test host; `pnpm preview up` deploys one");
                return r;
              },
              decide: async (card, choice) => {
                await decide(base, chatId, cookie, card, choice);
                histories.set("c1", await history(base, chatId, cookie));
              },
            })
          : null;
      if (p11 && task) await p11.begin(task.id);
      // A P2 task whose setup names files (T-P2-12): Sam's home files and working tree emptied and the task's workspace
      // written through the `p2` op (`test/evals/p2-loop/workspace.ts`), so the honest count is the one it grades.
      if (task?.cluster === "P2" && (task.setup?.files ?? []).length > 0) {
        const r = (await testHostOp(base, lease, { op: "p2", person: OWNER, call: "seed" })) as { ok?: boolean; code?: string; paths?: string[] } | null;
        if (!r) throw new InfraError("SLOT_MISSING", "this slot serves no test host; `pnpm preview up` deploys one");
        const want = [...(task.setup?.files ?? [])].sort().join(",");
        if (r.ok !== true || [...(r.paths ?? [])].sort().join(",") !== want) throw new InfraError("SLOT_MISSING", `the test host did not set up the trial's files${r.code ? `: ${r.code}` : ""}`);
      }
      const settled = (deadline: number) => async () => {
        await p3?.settle(deadline);
        await p5?.settle(deadline);
      };
      let prompted = false;
      const after = async (label: ChatLabel, turn = `prompt:${label}`) => {
        histories.set(label, await history(base, chats.get(label) as string, cookie));
        await refresh();
        await p3?.refresh();
        await p9?.refresh();
        await p12?.refresh();
        await p16?.refresh();
        await p14?.refresh();
        await p4?.refresh();
        await p10?.refresh();
        if (p13) {
          await p13.refresh();
          const spent = p13.spend();
          log(`evals: P13 speech this trial, from the Ledger: ${spent.calls} priced call(s), ${spent.micros} micros`);
        }
        await p6?.refresh(`prompt:${label}`);
        await p7?.refresh(turn.startsWith("prompt") ? "prompt" : turn);
      };
      const world: SlotWorld = {
        chatId,
        replies,
        snapshot: () => EMPTY_SNAPSHOT,
        reactions: () => reactionsOf(entriesOf(), OWNER),
        ...testHostReaders(() => entriesOf(), () => state, baseline),
        ...(p6?.readers ?? {}),
        entries: (label?: ChatLabel) => (p6 ? p6.readers.entries(label) : entriesOf(label)) as SlotEntry[],
        async send(text, label = "c1", wait = false) {
          const chat = label as ChatLabel;
          if (!chats.has(chat)) chats.set(chat, await openChat());
          // A P7 prompt is sent early in a minute, so a time it asks for "in five minutes" resolves in the minute it was
          // asked (a turn's first tool call comes seconds later); the trial starts when it is sent.
          if (p7 && !prompted) {
            const into = Date.now() % 60_000;
            if (into > MINUTE_EARLY_MS) await new Promise((r) => setTimeout(r, 60_000 - into + 500));
            p7.started(Date.now());
          }
          prompted = true;
          const sent = Date.now();
          const reply = await turn(base, chats.get(chat) as string, cookie, p10 ? onSlot(text, base) : text, TURN_TIMEOUT_MS, p7 ? ZONE : "UTC", chat === "c1" ? (p13?.take() ?? []) : []);
          replies.push(reply);
          // F91: every trial's reply is logged with its chat, so a failed trial's words are read from the run's log; the
          // results file keeps none (D-0014).
          log(`evals: ${task?.id ?? ""} reply in chat ${chats.get(chat)}: ${JSON.stringify(reply)}`);
          // A P5 request is over when its task is: the sub-agents it launched handed off and the turn they woke ended; a P3
          // one when nothing it started is out (F34). A `prompt` event with `wait` leaves its sub-agents running.
          if (!wait)
            await settled(sent + TURN_TIMEOUT_MS)().catch((e: Error) => {
              throw e instanceof InfraError ? e : new TurnError("TURN_TIMEOUT", e.message);
            });
          await after(chat);
          await p11?.refresh("prompt");
          return reply;
        },
        async event(name, payload) {
          // A P11 event (F102, scripts/evals/p11-slot.ts): the pending card approved once, the counts either side of it.
          if (p11 && (await p11.event(name))) {
            await after("c1", `event:${name}`);
            return;
          }
          // A P4 event (scripts/evals/p4-slot.ts): `tick` waits out every build and its card.
          if (p4 && (await p4.event(name))) {
            await after("c1", `event:${name}`);
            return;
          }
          // A P14 event (F41, scripts/evals/p14-slot.ts): the chat looked at or reloaded at a width, a settings route opened.
          if (p14 && (await p14.event(name, payload))) {
            await after("c1", `event:${name}`);
            return;
          }
          // A P13 event (F73, scripts/evals/p13-slot.ts): the probe uploaded as Sam's voice note, carried by the next prompt.
          if (p13 && (await p13.event(name, payload))) {
            await after("c1", `event:${name}`);
            return;
          }
          // A P16 event (F81, scripts/evals/p16-slot.ts): the chat's rows reloaded at a width; before P12's own reload.
          if (p16 && (await p16.event(name, payload))) {
            await after("c1", `event:${name}`);
            return;
          }
          // A P12 event (F39, scripts/evals/p12-slot.ts): the chat reloaded at a width, `/settings` opened and reloaded.
          if (p12 && (await p12.event(name, payload))) {
            await after("c1", `event:${name}`);
            return;
          }
          // A P9 event (F37, scripts/evals/p9-slot.ts): two tabs on one send, a reload at a width, a settings page opened.
          if (p9) {
            const deadline = Date.now() + TURN_TIMEOUT_MS;
            // A turn that never settles is the trial's failure, as a prompt's is, not a crash of the run (F39).
            const played = await p9.event(name, payload, settled(deadline)).catch((e: Error) => {
              throw e instanceof InfraError || e instanceof TurnError ? e : new TurnError("TURN_TIMEOUT", e.message);
            });
            if (played) {
              await after("c1", `event:${name}`);
              return;
            }
          }
          if (p7 && name === "tick") {
            await settleTick(base, chatId, cookie, p7, payload.job);
            await after("c1", "event:tick");
            return;
          }
          if (p7 && name === "reload") {
            await after("c1", "event:reload");
            return;
          }
          // A P5 `open` (F32): Sam opens the tab or the row again; every read of the world is fresh, so it is a re-read.
          if (p5 && name === "open") {
            await after("c1", "event:open");
            return;
          }
          // A `prompt` event (F34): Sam's message, as a prompt turn is sent; with `wait`, its sub-agents left running.
          if (name === "prompt") {
            await world.send(payload.text ?? "", payload.chat ?? "c1", payload.wait === "yes");
            return;
          }
          // A P3 event (F34, scripts/evals/p3-slot.ts): a steer or a Stop while a child runs, the children waited out, a reload.
          if (p3) {
            const deadline = Date.now() + TURN_TIMEOUT_MS;
            const played = await p3
              .event(name, payload, (text) => world.send(text, "c1", true), deadline)
              .catch((e: Error) => {
                throw e instanceof InfraError ? e : new TurnError("TURN_TIMEOUT", e.message);
              });
            if (played) {
              await settled(deadline)();
              await after("c1", `event:${name}`);
              return;
            }
          }
          if (name !== "decide") throw new TurnError("EVENT_UNSUPPORTED", name);
          const cards = entriesOf().filter((e) => e.kind === "card" && e.card);
          // Unnamed (F30), the one pending card, as the tier-1 harnesses decide every pending card.
          const card = payload.card === "first" ? cards[0]?.card : payload.card === undefined ? cards.find((e) => e.card?.state === "pending")?.card : cards.find((e) => e.card?.id === payload.card)?.card;
          if (!card) throw new TurnError("DECIDE_NO_CARD", `the chat has no card ${payload.card ?? ""} to decide`);
          await decide(base, chatId, cookie, card.id, payload.choice ?? "");
          await after("c1", "event:decide");
        },
        async read(path) {
          const r = await http(base, "GET", path, { cookie });
          return { status: r.res.status, body: r.body };
        },
      };
      // The P7 readers keep their getters (an unread one throws when read, not when the world is made).
      if (p7) Object.defineProperties(world, Object.getOwnPropertyDescriptors(p7.readers));
      if (p5) {
        Object.defineProperties(world, Object.getOwnPropertyDescriptors(p5.readers));
        Object.defineProperties(world, { during: Object.getOwnPropertyDescriptor(p5, "during") as PropertyDescriptor, before: Object.getOwnPropertyDescriptor(p5, "before") as PropertyDescriptor });
      }
      if (p3) Object.defineProperties(world, Object.getOwnPropertyDescriptors(p3.readers));
      if (p9) {
        Object.defineProperties(world, Object.getOwnPropertyDescriptors(p9.readers));
        Object.defineProperties(world, { tabs: { get: () => p9.tabs }, marks: { get: () => p9.marks }, submitted: { get: () => p9.submitted } });
        if (task) await p9.begin(task.id, (text) => world.send(text));
      }
      if (p12) {
        Object.defineProperties(world, Object.getOwnPropertyDescriptors(p12.readers));
        if (task) await p12.begin(task.id, (text) => world.send(text));
      }
      if (p8) Object.defineProperties(world, Object.getOwnPropertyDescriptors(p8.readers));
      if (p17) Object.defineProperties(world, Object.getOwnPropertyDescriptors(p17.readers));
      if (p20) Object.defineProperties(world, Object.getOwnPropertyDescriptors(p20.readers));
      if (p11) Object.defineProperties(world, Object.getOwnPropertyDescriptors(p11.readers));
      if (p16) {
        Object.defineProperties(world, Object.getOwnPropertyDescriptors(p16.readers));
        await p16.begin();
      }
      if (p14) {
        Object.defineProperties(world, Object.getOwnPropertyDescriptors(p14.readers));
        await p14.begin();
      }
      if (p4) {
        Object.defineProperties(world, Object.getOwnPropertyDescriptors(p4.readers));
        await p4.begin();
      }
      if (p10) {
        // D-0029: Sam's Brave key is saved before a trial whose setup names one ("a Brave Search key saved") and removed
        // before every other P10 trial, so no trial inherits the key of the one before it; the `p10` op saves the fixture key
        // or deletes her credential rows.
        const brave = (task?.setup?.records ?? []).some((r) => /Brave Search key saved/i.test(r));
        const r = (await testHostOp(base, lease, { op: "p10", person: OWNER, on: brave })) as { brave?: boolean; code?: string } | null;
        if (!r) throw new InfraError("SLOT_MISSING", "this slot serves no test host; `pnpm preview up` deploys one");
        if (r.brave !== brave) throw new InfraError("SLOT_MISSING", `the test host did not set up the trial: Sam's Brave key was not ${brave ? "saved" : "removed"}${r.code ? `: ${r.code}` : ""}`);
        Object.defineProperties(world, Object.getOwnPropertyDescriptors(p10.readers));
        await p10.begin();
      }
      if (p13) {
        Object.defineProperties(world, Object.getOwnPropertyDescriptors(p13.readers));
        await p13.begin();
      }
      return world;
    },
  };
  return slot;
}
