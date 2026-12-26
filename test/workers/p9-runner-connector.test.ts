// The coding runner connector: the owner asks their agent for a code change and decides it on a card. Starting a runner
// thread and replying to one are actions, held for the owner's approval card before anything reaches the runner; reading a
// thread is an observation and runs at once. The token is `cred://runner`, saved on the agent's own key form at the link
// the tools give and placed by the Vault's egress as a bearer token at runner.qyvr.dev alone. Every run is the real chat
// engine, gate, card store and Vault over a fake runner that answers as the runner's API does; nothing calls the runner.
import { describe, expect, it } from "vitest";
import { RUNNER_CONNECT, RUNNER_CRED, RUNNER_HOST, repositoryName } from "../../packages/agent/src/connectors/runner.ts";
import { type VaultDirectory, vaultRoutes } from "../../packages/agent/src/http/vault-routes.ts";
import type { VaultCore } from "../../packages/agent/src/vault/core.ts";
import type { FakeStep } from "../support/fake-model.ts";
import { seededToken } from "../support/vendors/index.ts";
import { ada, by, call, egressWorld, load, type Sent } from "./support/egress-world.ts";

const ORIGIN = "https://fletch.qyvr.dev";
const THREAD = "T-0b7c2d4e-run1";
const TASK = "In fletch, make the Approvals tab show the newest card first. Done when its test passes.";

/** A fake runner: the `/api/v2` thread routes as the runner's contract gives them, answering only `token`. */
function fakeRunner(token: string) {
  const sent: Sent[] = [];
  const fetch = async (url: string, init: RequestInit): Promise<Response> => {
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((v, k) => {
      headers[k] = v;
    });
    const body = typeof init.body === "string" ? init.body : null;
    const method = String(init.method ?? "GET");
    sent.push({ url, method, headers, body });
    const u = new URL(url);
    if (u.hostname !== RUNNER_HOST) return new Response("not found", { status: 404 });
    if (headers.authorization !== `Bearer ${token}`) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const thread = { id: THREAD, url: `https://${RUNNER_HOST}/api/v2/threads/${THREAD}/metadata` };
    const json = body ? (JSON.parse(body) as Record<string, unknown>) : {};
    if (method === "POST" && u.pathname === "/api/v2/threads") return Response.json({ thread: { ...thread, agentMode: "smart" } }, { status: 201 });
    const m = /^\/api\/v2\/threads\/([^/]+)\/(messages|metadata)$/.exec(u.pathname);
    if (!m) return Response.json({ error: "Not found" }, { status: 404 });
    if (m[1] !== THREAD) return Response.json({ error: "Thread not found" }, { status: 404 });
    if (method === "POST" && m[2] === "messages") {
      if (Object.keys(json).some((k) => !["message", "steer", "messageID"].includes(k))) return Response.json({ error: "unknown field" }, { status: 400 });
      return Response.json({ thread, messageID: json.messageID });
    }
    if (method === "GET" && m[2] === "metadata") {
      return Response.json({ ...thread, title: "Newest card first", agentState: { state: "awaiting_approval" }, statusMessage: { text: "Editing approvals.ts" }, awaitingUserInput: { question: "Keep the old order behind a toggle?", options: ["yes", "no"] }, stats: { messageCount: 3 } });
    }
    if (method === "GET" && m[2] === "messages") {
      const messages = [
        { messageId: "M-1", ordinal: 1, role: "user", createdAt: "2026-12-26T20:00:00Z", blocks: [{ type: "text", text: TASK }] },
        { messageId: "M-2", ordinal: 2, role: "assistant", createdAt: "2026-12-26T20:00:05Z", blocks: [{ type: "text", text: "Reading the Approvals tab." }, { type: "tool_use", name: "Read" }] },
      ];
      return Response.json({ messages: messages.slice(0, Number(u.searchParams.get("limit") ?? 50)), nextCursor: "c2" });
    }
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  };
  return { sent, fetch };
}

/** Ada's runner token, saved as the key form saves it: GET and POST at the runner, a bearer token in the authorization header. */
const save = (vault: VaultCore, token: string, methods = ["GET", "POST"]) =>
  vault.capture({ ref: RUNNER_CRED, value: token, label: "Coding runner", hosts: [{ host: RUNNER_HOST, methods, header: "authorization", prefix: "Bearer " }] }, by(ada.email));

function world(script: FakeStep[], token = seededToken()) {
  const runner = fakeRunner(token);
  const ew = egressWorld(script, { vendor: runner, name: `vault-runner-${Math.random().toString(36).slice(2)}` });
  const decide = (chatId: string, id: string, choice: string) => ew.w.http(ada.email, "POST", `/chats/${chatId}/cards/decide`, { ids: [id], choice });
  return { ...ew, runner, token, decide };
}

const start = (id = "s1", repository: string | undefined = "kltdwrds/fletch") => call("runner_start", { message: TASK, title: "Newest card first", ...(repository ? { repository } : {}) }, id);
const reply = (id = "r1") => call("runner_reply", { thread: THREAD, message: "No toggle; replace the order." }, id);

describe("[P9] the coding runner connector", () => {
  it("starting a thread waits on its card and sends nothing; Allow once sends one start with the token at the runner alone", async () => {
    const w = world([load("runner"), start(), { text: "It waits for your approval." }, { text: "Started." }]);
    await save(w.vault(), w.token);
    const { chatId } = await w.w.say(ada.email, "Have my runner make the Approvals tab show the newest card first.");
    const [card] = w.w.cardsOf(ada.email);
    expect(card).toMatchObject({ state: "pending", title: "Your agent asks to: runner start" });
    expect(card?.lines).toEqual([
      "Connector: runner",
      "Repository: kltdwrds/fletch",
      "Title: Newest card first",
      `Message: ${TASK}`,
      `Allowing starts one thread on your coding runner at ${RUNNER_HOST} with this message; the runner then works on it with its own tools.`,
    ]);
    expect(card?.choices.map((c) => c.choice)).toEqual(["once", "period", "always", "deny"]);
    expect(w.runner.sent).toEqual([]);

    expect((await w.decide(chatId, card!.id, "once")).body).toMatchObject({ results: [{ ok: true, state: "approved", outcome: "DONE" }] });
    expect(w.runner.sent.map((s) => [s.method, s.url, s.headers.authorization, s.headers["content-type"], s.body && JSON.parse(s.body)])).toEqual([
      ["POST", `https://${RUNNER_HOST}/api/v2/threads`, `Bearer ${w.token}`, "application/json", { message: TASK, title: "Newest card first", repository: "kltdwrds/fletch" }],
    ]);
    expect(w.w.cardsOf(ada.email)[0]?.status).toBe("Allowed once; it ran.");
    const transcript = w.w.transcriptOf(ada.email).join("\n");
    expect(transcript).toContain(`RUNNER_THREAD_STARTED: thread ${THREAD}`);
    expect(transcript).not.toContain(w.token);
  });

  it("a declined start sends nothing, and a reply waits on its own card naming the thread, then sends once with its message id", async () => {
    const declined = world([load("runner"), start(), { text: "Waiting." }, { text: "Not started." }]);
    await save(declined.vault(), declined.token);
    const d = await declined.w.say(ada.email, "Start it on the runner.");
    expect((await declined.decide(d.chatId, declined.w.cardsOf(ada.email)[0]!.id, "deny")).body).toMatchObject({ results: [{ ok: true, state: "declined" }] });
    expect(declined.runner.sent).toEqual([]);

    const w = world([load("runner"), reply(), { text: "Waiting." }, { text: "Sent." }]);
    await save(w.vault(), w.token);
    const { chatId } = await w.w.say(ada.email, "Tell the runner no toggle, just replace the order.");
    const [card] = w.w.cardsOf(ada.email);
    expect(card).toMatchObject({ state: "pending", title: "Your agent asks to: runner reply" });
    expect(card?.lines).toEqual(["Connector: runner", `Thread: ${THREAD}`, "Message: No toggle; replace the order.", `Allowing sends this message to that thread on your coding runner at ${RUNNER_HOST}.`]);
    expect(w.runner.sent).toEqual([]);
    expect((await w.decide(chatId, card!.id, "once")).body).toMatchObject({ results: [{ ok: true, state: "approved", outcome: "DONE" }] });
    expect(w.runner.sent.map((s) => [s.method, s.url, s.body && JSON.parse(s.body)])).toEqual([
      ["POST", `https://${RUNNER_HOST}/api/v2/threads/${THREAD}/messages`, { message: "No toggle; replace the order.", messageID: "M-r1" }],
    ]);
  });

  it("reading a thread runs at once with no card: its state, the question it waits on and its messages, oldest first", async () => {
    const w = world([load("runner"), call("runner_read", { thread: THREAD, limit: 2 }, "rd1"), { text: "It asks whether to keep the old order." }]);
    await save(w.vault(), w.token);
    await w.w.say(ada.email, "What is the runner doing?");
    expect(w.w.cardsOf(ada.email)).toEqual([]);
    expect(w.runner.sent.map((s) => [s.method, s.url, s.headers.authorization])).toEqual([
      ["GET", `https://${RUNNER_HOST}/api/v2/threads/${THREAD}/metadata`, `Bearer ${w.token}`],
      ["GET", `https://${RUNNER_HOST}/api/v2/threads/${THREAD}/messages?limit=2`, `Bearer ${w.token}`],
    ]);
    const transcript = w.w.transcriptOf(ada.email).join("\n");
    for (const words of [
      "Runner thread T-0b7c2d4e-run1: Newest card first",
      "state: awaiting_approval, 3 messages",
      "status: Editing approvals.ts",
      "waiting on the person: Keep the old order behind a toggle? (options: yes | no)",
      "#2 assistant (2026-12-26T20:00:05Z): Reading the Approvals tab. [tool_use Read]",
      "more: runner_read with cursor c2",
    ]) {
      expect(transcript).toContain(words);
    }
  });

  it("with no token saved, or one that cannot POST, a start is refused by code with the key form's link and raises no card", async () => {
    for (const methods of [null, ["GET"]]) {
      const w = world([load("runner"), start(), { text: "You need to save the runner token first." }]);
      if (methods) await save(w.vault(), w.token, methods);
      await w.w.say(ada.email, "Have my runner make the change.");
      expect(w.w.cardsOf(ada.email), String(methods)).toEqual([]);
      expect(w.runner.sent).toEqual([]);
      expect(w.w.transcriptOf(ada.email).join("\n")).toContain(`RUNNER_NOT_CONNECTED: `);
      expect(w.w.transcriptOf(ada.email).join("\n")).toContain(RUNNER_CONNECT);
    }
  });

  it("the key form at the tools' link saves cred://runner for GET and POST at the runner as a bearer token, which then reaches the runner", async () => {
    const w = world([]);
    const dir = { capture: async (i, wr) => w.vault().capture(i, wr), captureState: async (p, r, s) => w.vault().captureState(p, r, s) } as Pick<VaultDirectory, "capture" | "captureState"> as VaultDirectory;
    const http = async (method: string, path: string, form?: Record<string, string>) => {
      const req = new Request(`${ORIGIN}${path}`, { method, headers: { origin: ORIGIN, ...(form ? { "content-type": "application/x-www-form-urlencoded" } : {}) }, ...(form ? { body: new URLSearchParams(form).toString() } : {}) });
      const res = await vaultRoutes(req, new URL(req.url), ada.email, dir);
      return { status: res?.status ?? 404, text: (await res?.text()) ?? "" };
    };
    const page = await http("GET", RUNNER_CONNECT);
    expect(page.status).toBe(200);
    // The form as the person's browser submits it: each field as the link filled it, the token typed in.
    const fields = Object.fromEntries([...page.text.matchAll(/<input id="(\w+)" name="\w+"[^>]*?value="([^"]*)"/g)].map((m) => [m[1], m[2]!.replace(/&#(\d+);/g, (_, c) => String.fromCharCode(Number(c)))]));
    expect(fields).toMatchObject({ ref: RUNNER_CRED, host: RUNNER_HOST, methods: "GET,POST", header: "authorization", prefix: "Bearer ", label: "Coding runner" });
    expect((await http("POST", "/vault/capture", { ...fields, kind: "secret", permission: "standing", value: w.token })).status).toBe(201);
    expect((await w.vault().list(ada.email)).find((c) => c.ref === RUNNER_CRED)?.hosts).toEqual([{ host: RUNNER_HOST, methods: ["GET", "POST"], header: "authorization", prefix: "Bearer ", fills: false }]);
    const sent = await w.vault().egress({ url: `https://${RUNNER_HOST}/api/v2/threads`, method: "POST", headers: [["authorization", `Bearer ${RUNNER_CRED}`]], body: "{}" }, { person: ada.email, purpose: "runner_start" });
    expect(sent).toMatchObject({ ok: true, status: 201 });
    expect(w.runner.sent.map((s) => s.headers.authorization)).toEqual([`Bearer ${w.token}`]);
  });

  it("a repository is sent as owner/repo, its github.com address included; one the runner would refuse raises no card and sends nothing", async () => {
    expect(["kltdwrds/fletch", "https://github.com/kltdwrds/fletch", "https://github.com/kltdwrds/fletch.git", "kltdwrds/fletch.git"].map(repositoryName)).toEqual(Array(4).fill("kltdwrds/fletch"));
    for (const bad of ["fletch", "http://github.com/kltdwrds/fletch", "https://gitlab.com/kltdwrds/fletch", "kltdwrds/fletch/tree/main", "kltdwrds/..", "kltdwrds/.git", "ssh://github.com/kltdwrds/fletch.git"]) {
      expect(repositoryName(bad), bad).toBeNull();
    }
    const url = world([load("runner"), start("s1", "https://github.com/kltdwrds/fletch.git"), { text: "Waiting." }, { text: "Started." }]);
    await save(url.vault(), url.token);
    const { chatId } = await url.w.say(ada.email, "Have my runner fix it in fletch.");
    const [card] = url.w.cardsOf(ada.email);
    expect(card?.lines).toContain("Repository: kltdwrds/fletch");
    await url.decide(chatId, card!.id, "once");
    expect(url.runner.sent.map((s) => s.body && JSON.parse(s.body).repository)).toEqual(["kltdwrds/fletch"]);

    // Off the pattern, the tool's schema refuses it; on the pattern but not a repository, the precheck does.
    for (const [value, said] of [["https://gitlab.com/kltdwrds/fletch", "repository: must match pattern"], ["kltdwrds/..", "RUNNER_REPOSITORY_INVALID"]]) {
      const bad = world([load("runner"), start("s1", value), { text: "That is not a GitHub repository." }]);
      await save(bad.vault(), bad.token);
      await bad.w.say(ada.email, "Have my runner fix it.");
      expect(bad.w.cardsOf(ada.email), value).toEqual([]);
      expect(bad.runner.sent).toEqual([]);
      expect(bad.w.transcriptOf(ada.email).join("\n")).toContain(said);
    }
  });
});
