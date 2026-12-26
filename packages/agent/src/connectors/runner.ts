// The owner's coding runner (qyvr-runner, the `@amp-re/api` thread routes): starting a thread and replying to one are
// actions, each held for the person's approval card; reading a thread is an observation. Every request carries the
// reference `cred://runner`, which the Vault's egress module swaps for the runner's access token at runner.qyvr.dev
// alone (`connectors/manifest.ts`); the tools hold the reference, never the value. The host, the paths and the bodies
// sit in `RUNNER` below, so a change to the runner's contract is an edit there.
import { Type } from "@earendil-works/pi-ai";
import type { Namespace, ToolSpec } from "../tools/registry.ts";
import type { CredentialInfo } from "../vault/core.ts";
import { type Egress, EgressRefusedError } from "./egress.ts";

export const RUNNER_HOST = "runner.qyvr.dev";
export const RUNNER_CRED = "cred://runner";
const API = `https://${RUNNER_HOST}/api/v2`;

/** The runner's contract in one place: where each call goes and what it sends. */
export const RUNNER = {
  // `repository` names the GitHub repository the thread works on; the runner finds or makes its project for it.
  start: { url: () => `${API}/threads`, body: (p: { message: string; title?: string; repository?: string }) => ({ message: p.message, ...(p.title ? { title: p.title } : {}), ...(p.repository ? { repository: p.repository } : {}) }) },
  reply: { url: (id: string) => `${API}/threads/${id}/messages`, body: (p: { message: string; messageID: string }) => ({ message: p.message, messageID: p.messageID }) },
  metadata: { url: (id: string) => `${API}/threads/${id}/metadata` },
  messages: { url: (id: string, limit: number, cursor?: string) => `${API}/threads/${id}/messages?${new URLSearchParams({ limit: String(limit), ...(cursor ? { cursor } : {}) })}` },
};

/** The agent's own key form, filled for the runner: the person types only the token. GET reads a thread, POST starts and replies. */
export const RUNNER_CONNECT = `/vault/capture?ref=${encodeURIComponent(RUNNER_CRED)}&host=${RUNNER_HOST}&methods=GET%2CPOST&label=${encodeURIComponent("Coding runner")}`;

const THREAD = /^[A-Za-z0-9_-]{1,128}$/;
/** The runner's own rule: owner/repo, or its github.com address, with or without `.git`; anything else answers 400. */
const REPOSITORY = /^(?:https:\/\/github\.com\/)?[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}?(?:\.git)?$/;
const CARD_MESSAGE = 1200;
const READ_TEXT = 1500;
const READ_BYTES = 24_000;

const Thread = Type.String({ pattern: THREAD.source, description: "The runner thread's id, as runner_start returned it." });
const StartParams = Type.Object({
  message: Type.String({ minLength: 1, maxLength: 20_000, description: "The task for the runner, in full: what to change, where, and how to know it is done." }),
  title: Type.Optional(Type.String({ maxLength: 120, description: "A short title for the thread." })),
  repository: Type.Optional(Type.String({ pattern: REPOSITORY.source, description: "The GitHub repository the thread works on: owner/repo or https://github.com/owner/repo." })),
});

/** A repository as the runner takes it, as owner/repo; null when it is not one the runner accepts. */
export function repositoryName(input: unknown): string | null {
  const s = String(input ?? "").trim();
  if (!REPOSITORY.test(s) || s.includes("..")) return null;
  const name = s.replace(/^https:\/\/github\.com\//, "").replace(/\.git$/, "");
  return /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]+$/.test(name) && !/\/\.*$/.test(name) ? name : null;
}
const REPOSITORY_INVALID = { code: "RUNNER_REPOSITORY_INVALID", reason: "a repository is owner/repo or https://github.com/owner/repo" };
const ReplyParams = Type.Object({ thread: Thread, message: Type.String({ minLength: 1, maxLength: 20_000, description: "The message to the runner thread." }) });
const ReadParams = Type.Object({
  thread: Thread,
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, description: "How many messages, oldest first (default 30)." })),
  cursor: Type.Optional(Type.String({ maxLength: 200, description: "The next page's cursor, as an earlier runner_read gave it." })),
});

const text = (t: string, details: Record<string, unknown> = {}) => ({ content: [{ type: "text" as const, text: t }], details });
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}… [${s.length - n} more characters]` : s);

function threadId(id: unknown): string {
  const s = String(id ?? "");
  if (!THREAD.test(s)) throw new Error("RUNNER_THREAD_INVALID: a runner thread id is letters, digits, _ and -");
  return s;
}

/** Why a start or reply cannot run before anything is asked: no token saved for the runner, or one that cannot POST there. */
export function runnerReadiness(saved: readonly CredentialInfo[]): { code: string; reason: string } | null {
  const cred = saved.find((c) => c.ref === RUNNER_CRED && c.status === "active");
  if (!cred) return { code: "RUNNER_NOT_CONNECTED", reason: `no runner token is saved for you, so nothing was asked or sent; the person saves it at ${RUNNER_CONNECT}` };
  if (!cred.hosts.some((h) => h.host === RUNNER_HOST && h.methods.includes("POST"))) {
    return { code: "RUNNER_NOT_CONNECTED", reason: `the saved runner token may not POST to ${RUNNER_HOST}, so nothing was asked or sent; the person saves it again at ${RUNNER_CONNECT}` };
  }
  return null;
}

/** One call to the runner through egress; its JSON, or an error carrying a code the model and the card read. */
async function call(egress: Egress, purpose: string, url: string, method: "GET" | "POST", body?: unknown): Promise<Record<string, unknown>> {
  const headers: Array<[string, string]> = [["accept", "application/json"], ["authorization", `Bearer ${RUNNER_CRED}`], ...(body ? [["content-type", "application/json"] as [string, string]] : [])];
  const r = await egress({ url, method, headers, ...(body ? { body: JSON.stringify(body) } : {}) }, purpose);
  if (!r.ok) {
    if (r.code === "EGRESS_CRED_UNKNOWN") throw new Error(`RUNNER_NOT_CONNECTED: no runner token is saved for you, so nothing was sent; the person saves it at ${RUNNER_CONNECT}`);
    if (r.code === "EGRESS_METHOD_DENIED") throw new Error(`RUNNER_NOT_CONNECTED: the saved runner token may not ${method} to ${RUNNER_HOST}, so nothing was sent; the person saves it again at ${RUNNER_CONNECT}`);
    throw new EgressRefusedError(r);
  }
  const said = (() => {
    try {
      return String((JSON.parse(r.body) as { error?: unknown }).error ?? "").slice(0, 300);
    } catch {
      return "";
    }
  })();
  if (r.status === 401) throw new Error(`RUNNER_TOKEN_REFUSED: the runner answered 401 to the saved token, so nothing was done; the person saves a working one at ${RUNNER_CONNECT}`);
  if (r.status === 404) throw new Error("RUNNER_THREAD_NOT_FOUND: the runner has no such thread for this token");
  if (r.status < 200 || r.status > 299) throw new Error(`RUNNER_HTTP_${r.status}: the runner answered ${r.status}${said ? `: ${said}` : ""}`);
  try {
    return JSON.parse(r.body) as Record<string, unknown>;
  } catch {
    throw new Error("CONNECTOR_BAD_JSON: the runner's answer was not JSON");
  }
}

const threadOf = (j: Record<string, unknown>) => {
  const t = (j.thread ?? {}) as { id?: unknown; url?: unknown };
  if (typeof t.id !== "string" || !t.id) throw new Error("CONNECTOR_BAD_JSON: the runner's answer names no thread");
  return { id: t.id, url: typeof t.url === "string" ? t.url : "" };
};

type Block = { type?: string; text?: string; name?: string };
type Message = { ordinal?: number; role?: string; createdAt?: string; blocks?: Block[]; state?: unknown };

/** One message in words: its text blocks, and the other blocks named by kind. */
function messageLine(m: Message): string {
  const parts = (m.blocks ?? []).map((b) => (b.type === "text" && typeof b.text === "string" ? b.text.trim() : `[${b.type ?? "block"}${b.name ? ` ${b.name}` : ""}]`));
  return `#${m.ordinal ?? "?"} ${m.role ?? "?"}${m.createdAt ? ` (${m.createdAt})` : ""}: ${clip(parts.filter(Boolean).join(" "), READ_TEXT) || "(empty)"}`;
}

export function runnerNamespace(egress: Egress, credentials?: { list(): Promise<CredentialInfo[]> }): Namespace {
  const ready = async () => (credentials ? runnerReadiness(await credentials.list()) : null);
  const start: ToolSpec<typeof StartParams> = {
    name: "runner_start",
    kind: "action",
    label: "Start a thread on your coding runner",
    description:
      "Start a new thread on the person's coding runner (runner.qyvr.dev), which works on code in a sandbox with its own tools: name the GitHub repository and give the whole task in the message, ending with how to know it is done, and ask for a draft pull request when the person wants one. The person approves it on a card first. Each call starts a new thread, so never call it again for the same task. Returns the thread's id; the sandbox takes a minute or so to start, and the runner answers when its turn ends, so read it later with runner_read.",
    parameters: StartParams,
    actionKind: "runner.start",
    subject: (a) => ({ scope: "personal", connector: "runner", resource: a.repository ? `repo:${repositoryName(a.repository) ?? "invalid"}` : "thread:new" }),
    precheck: async (a) => (a.repository !== undefined && !repositoryName(a.repository) ? REPOSITORY_INVALID : ready()),
    cardLines: async (a) => [
      ...(a.repository ? [`Repository: ${repositoryName(a.repository) ?? String(a.repository)}`] : []),
      ...(a.title ? [`Title: ${String(a.title)}`] : []),
      `Message: ${clip(String(a.message ?? ""), CARD_MESSAGE)}`,
      `Allowing starts one thread on your coding runner at ${RUNNER_HOST} with this message; the runner then works on it with its own tools.`,
    ],
    execute: async (_id, p) => {
      const repository = p.repository === undefined ? undefined : repositoryName(p.repository);
      if (repository === null) throw new Error(`${REPOSITORY_INVALID.code}: ${REPOSITORY_INVALID.reason}`);
      const t = threadOf(await call(egress, "runner_start", RUNNER.start.url(), "POST", RUNNER.start.body({ message: p.message, ...(p.title ? { title: p.title } : {}), ...(repository ? { repository } : {}) })));
      return text(`RUNNER_THREAD_STARTED: thread ${t.id}${t.url ? ` (${t.url})` : ""} is working on the task. Read it with runner_read.`, { thread: t.id });
    },
  };
  const reply: ToolSpec<typeof ReplyParams> = {
    name: "runner_reply",
    kind: "action",
    label: "Reply to a thread on your coding runner",
    description: "Send a message to one of the person's runner threads: an answer to its question, a correction or a next step. The person approves it on a card first.",
    parameters: ReplyParams,
    actionKind: "runner.reply",
    subject: (a) => ({ scope: "personal", connector: "runner", resource: `thread:${String(a.thread ?? "")}` }),
    precheck: ready,
    cardLines: async (a) => [
      `Thread: ${String(a.thread ?? "")}`,
      `Message: ${clip(String(a.message ?? ""), CARD_MESSAGE)}`,
      `Allowing sends this message to that thread on your coding runner at ${RUNNER_HOST}.`,
    ],
    execute: async (id, p) => {
      const thread = threadId(p.thread);
      // The call's own id as the runner's message id: a retried POST is stored once.
      const messageID = `M-${id.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 128) || "call"}`;
      const t = threadOf(await call(egress, "runner_reply", RUNNER.reply.url(thread), "POST", RUNNER.reply.body({ message: p.message, messageID })));
      return text(`RUNNER_MESSAGE_SENT: the message reached thread ${t.id}. Read it with runner_read for the runner's answer.`, { thread: t.id });
    },
  };
  const read: ToolSpec<typeof ReadParams> = {
    name: "runner_read",
    kind: "observation",
    external: true,
    label: "Read a thread on your coding runner",
    description: "Read one of the person's runner threads: its title, state, status line, any question it waits on, and its messages oldest first, a page at a time. A pull request the runner opened is linked in its reply; while the state is running, the turn has not ended yet.",
    parameters: ReadParams,
    execute: async (_id, p) => {
      const thread = threadId(p.thread);
      const meta = (await call(egress, "runner_read", RUNNER.metadata.url(thread), "GET")) as {
        title?: string | null;
        agentState?: { state?: string };
        statusMessage?: { text?: string };
        awaitingUserInput?: { question?: string; options?: unknown[] };
        stats?: { messageCount?: number };
      };
      const page = (await call(egress, "runner_read", RUNNER.messages.url(thread, p.limit ?? 30, p.cursor), "GET")) as { messages?: Message[]; nextCursor?: string };
      const messages = Array.isArray(page.messages) ? page.messages : [];
      const ask = meta.awaitingUserInput;
      const lines = [
        `Runner thread ${thread}: ${meta.title ?? "(untitled)"}`,
        `state: ${meta.agentState?.state ?? "unknown"}${meta.stats?.messageCount !== undefined ? `, ${meta.stats.messageCount} messages` : ""}`,
        ...(meta.statusMessage?.text ? [`status: ${meta.statusMessage.text}`] : []),
        ...(ask?.question ? [`waiting on the person: ${ask.question}${Array.isArray(ask.options) && ask.options.length ? ` (options: ${ask.options.map((o) => (typeof o === "string" ? o : String((o as { label?: unknown })?.label ?? JSON.stringify(o)))).join(" | ")})` : ""}`] : []),
        ...(messages.length ? messages.map(messageLine) : ["(no messages on this page)"]),
        ...(page.nextCursor ? [`more: runner_read with cursor ${page.nextCursor}`] : []),
      ];
      let out = lines.join("\n");
      if (new TextEncoder().encode(out).length > READ_BYTES) out = `${new TextDecoder().decode(new TextEncoder().encode(out).subarray(0, READ_BYTES)).replace(/\uFFFD+$/, "")}\n[cut; read fewer messages with limit]`;
      return text(out, { thread });
    },
  };
  return { name: "runner", description: "start, reply to and read threads on the person's coding runner", deferral: "names", tools: [start, reply, read] as ToolSpec[] };
}
