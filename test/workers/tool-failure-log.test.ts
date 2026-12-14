// A tool that fails with no stable code is a defect, and it is logged as one. A refusal carries its code
// (`CODE: reason`, AGENTS.md "Branch on codes") and is the agent's ordinary work; a throw with no code is a fault
// in the tool or its store, like staging's build table that lacked a column. The model is told and the turn goes
// on, so the log line is the only thing a log reader can count. It names the tool and never repeats the message
// (M15.3). The watcher turns an error line from staging into a failure row and its `errors` warning
// (`scripts/ops-watcher.test.mjs`).
//
// Each case runs a path a tool call takes in production: the chat turn loop over a session's tools, with the tool
// there from the start and with its namespace loaded by `tool_search` mid-turn (how `artifact_create` first runs:
// its namespace is deferred), an approved action from the outbox, and a scheduled job's read.
import type { AssistantMessage, Message } from "@earendil-works/pi-ai";
import { Type } from "@earendil-works/pi-ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bindingPort } from "../../packages/agent/src/browse/binding.ts";
import { browseNamespace } from "../../packages/agent/src/browse/tools.ts";
import { UrlTable } from "../../packages/agent/src/browse/urls.ts";
import { EffectBuffer } from "../../packages/agent/src/chat/tools.ts";
import { runTurnLoop } from "../../packages/agent/src/chat/turn.ts";
import { assemble } from "../../packages/agent/src/context/assemble.ts";
import { jobLoop } from "../../packages/agent/src/jobs/model.ts";
import { createStreamFn, MALFORMED_ARGS_KEY } from "../../packages/agent/src/model/adapter.ts";
import { modelFor } from "../../packages/agent/src/model/routes.ts";
import { type Deferral, type Gate, ToolRegistry, ToolSession, type ToolSpec, toAgentTool } from "../../packages/agent/src/tools/registry.ts";
import { toolSearchSpec } from "../../packages/agent/src/tools/search.ts";
import { FakeModel, type FakeStep } from "../support/fake-model.ts";
import { FakeCdpBrowser } from "./support/fake-cdp-browser.ts";

const T0 = Date.UTC(2026, 11, 11, 4, 0, 0);
/** What staging's store said when the build table lacked its column. */
const STAGING = "table artifact_builds has no column named refresh: SQLITE_ERROR";
const LINE = { event: "tool.failed", level: "error", tool: "artifact_create", error: "Error", cause: "SQLITE_ERROR" };
const allow: Gate = { call: async (_spec, _id, _args, run) => run() };

type Made = { content: { type: "text"; text: string }[]; details: object };
/** A tool by `name` whose every call ends as `end` says. */
const spec = (name: string, kind: "observation" | "action", end: (signal?: AbortSignal) => Promise<Made>): ToolSpec =>
  ({ name, kind, label: name, description: "d", parameters: Type.Object({}), ...(kind === "action" ? { actionKind: "test.make" } : {}), execute: async (_id: string, _args: unknown, signal?: AbortSignal) => end(signal) }) as unknown as ToolSpec;
const throws = (message: string) => (): Promise<Made> => Promise.reject(new Error(message));

/** The error lines written while `run` runs. */
async function errorLines(run: () => Promise<unknown>): Promise<Record<string, unknown>[]> {
  const lines: Record<string, unknown>[] = [];
  vi.spyOn(console, "error").mockImplementation((s: string) => void lines.push(JSON.parse(s)));
  await run();
  return lines;
}

/** One chat turn of the production loop over a session whose `artifacts` namespace is eager or deferred. */
function turn(deferral: Deferral, script: FakeStep[]) {
  const fake = new FakeModel(script);
  const held: { session?: ToolSession } = {};
  const core = { name: "core", description: "the tool catalog", deferral: "eager" as const, tools: [toolSearchSpec(() => held.session as ToolSession, () => {}) as unknown as ToolSpec] };
  const artifacts = { name: "artifacts", description: "pages", deferral, tools: [spec("artifact_create", "observation", throws(STAGING))] };
  const session = new ToolSession(new ToolRegistry([core, artifacts]), [], allow);
  held.session = session;
  const streamFn = createStreamFn({ ai: fake.binding as unknown as Ai, ledger: { record: async () => {} }, wait: async () => {}, now: () => T0 }, { tenant: "solo-sam", person: "sam-solo", runId: "run-1", route: "chat" });
  const user = { role: "user" as const, content: "Make me a page.", timestamp: T0 };
  const messages = assemble({ platform: "P", task: "T", standingFiles: [], memory: [], skills: [], envelope: { now: T0, timeZone: "Europe/London", surface: "chat", modelId: "m", owner: "sam-solo" }, tools: session.tools, transcript: [user] });
  return () => runTurnLoop({ turnId: "turn-1", conversation: "chat-1", model: modelFor("chat"), streamFn, tools: session.tools, effects: new EffectBuffer(), messages, barrier: () => {}, afterBarrier: async () => {}, onFrame: () => {}, maxSteps: 8 });
}

/** A job's model answers: one read, then its report. */
const jobAnswers = () =>
  [
    { role: "assistant", stopReason: "toolUse", content: [{ type: "toolCall", id: "c1", name: "page_read", arguments: {} }] },
    { role: "assistant", stopReason: "toolUse", content: [{ type: "toolCall", id: "c2", name: "report", arguments: { text: "The page could not be read." } }] },
  ] as unknown as AssistantMessage[];
const job = (read: ToolSpec) => {
  const answers = jobAnswers();
  return jobLoop(async (_messages: Message[]) => answers.shift() as AssistantMessage, [], { person: "sam-solo", runId: "run-1", ceiling: 1000, instructions: "Read the page.", input: "", tools: [read] }, () => T0);
};

const REPORT = { name: "report", arguments: { text: "The page could not be read." } };
/** A job whose model reads `page_read` once with `args`, then calls each of `then`: the run, and each tool result the model was handed. */
async function jobWith(read: ToolSpec, args: Record<string, unknown>, ...then: { name: string; arguments: Record<string, unknown> }[]) {
  const said: string[] = [];
  const answers = [{ name: "page_read", arguments: args }, ...then].map((c, i) => ({ role: "assistant", stopReason: "toolUse", content: [{ type: "toolCall", id: `c${i + 1}`, ...c }] }) as unknown as AssistantMessage);
  const result = await jobLoop(
    async (messages: Message[]) => {
      const last = messages.at(-1);
      if (last?.role === "toolResult") said.push(((last.content[0] as { text: string }).text ?? "").replace(/^\[call \w+\]\n/, ""));
      return answers.shift() as AssistantMessage;
    },
    [],
    { person: "sam-solo", runId: "run-1", ceiling: 1000, instructions: "Read the page.", input: "", tools: [read], gateObserved: true },
    () => T0,
  );
  return { result, said };
}

/** `browse_live` opening a page over the production binding and a CDP-level fake browser, run as the chat loop runs a tool. */
function browseLive(browser: FakeCdpBrowser) {
  const page = "https://shop.tide.example/orders";
  const kept = { urls: null as string | null, session: null as string | null };
  const urls = new UrlTable({
    get: () => kept.urls,
    set: (x) => {
      kept.urls = x;
    },
  });
  urls.add([page]);
  const session = {
    get: () => kept.session,
    set: (x: string | null) => {
      kept.session = x;
    },
  };
  const ns = browseNamespace({ port: bindingPort(browser.binding), memory: { get: async () => null, record: async () => {} }, urls, session, now: () => T0 });
  const live = ns.tools.find((t) => t.name === "browse_live") as ToolSpec;
  return () => toAgentTool(live, allow).execute("t1", { url: page } as never);
}

/** What `run` threw, and the error lines it wrote. */
async function refusalOf(run: () => Promise<unknown>): Promise<{ message: string; lines: Record<string, unknown>[] }> {
  let message = "";
  const lines = await errorLines(() =>
    run().catch((e: Error) => {
      message = e.message;
    }),
  );
  return { message, lines };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a failed tool call in the logs", () => {
  it("a chat turn whose tool throws with no stable code writes one error line naming the tool, and the turn goes on", async () => {
    const run = turn("eager", [{ toolCall: { name: "artifact_create", arguments: {} } }, { text: "I could not start the page." }]);
    let outcome: unknown;
    const lines = await errorLines(async () => {
      outcome = await run();
    });
    expect(outcome).toMatchObject({ status: "done", steps: 2 });
    expect(lines).toEqual([LINE]);
  });

  it("a tool whose namespace tool_search loaded in the same turn is logged the same way", async () => {
    const run = turn("names", [{ toolCall: { name: "tool_search", arguments: { load: ["artifacts"] } } }, { toolCall: { name: "artifact_create", arguments: {} } }, { text: "I could not start the page." }]);
    expect(await errorLines(run)).toEqual([LINE]);
  });

  it("an approved action that throws with no stable code from the outbox is logged, and still comes back refused", async () => {
    const session = new ToolSession(new ToolRegistry([{ name: "artifacts", description: "pages", deferral: "eager", tools: [spec("artifact_create", "action", throws(STAGING))] }]), []);
    let done: unknown;
    const lines = await errorLines(async () => {
      done = await session.perform("e1", "artifact_create", {}, "g_test");
    });
    // The code is what the grant journal records as the outcome, so it is a code and never the message's head.
    expect(done).toEqual({ ok: false, code: "ACTION_FAILED", reason: STAGING });
    expect(lines).toEqual([LINE]);
  });

  it("a scheduled job's read that throws with no stable code is logged, and the run goes on to its report", async () => {
    let result: unknown;
    const lines = await errorLines(async () => {
      result = await job(spec("page_read", "observation", throws(STAGING)));
    });
    expect(result).toMatchObject({ ok: true, kind: "report", calls: [{ tool: "page_read", ok: false, code: "TOOL_FAILED" }] });
    expect(lines).toEqual([{ ...LINE, tool: "page_read" }]);
  });

  // A job's model gives a read whatever arguments it likes; the loop checks them against the tool's parameters first, as
  // the chat loop does, so a missing one is a refusal by code and never a TypeError inside the tool.
  it("a scheduled job's read whose arguments do not fit, or did not parse, is refused by code before it runs, and writes nothing", async () => {
    let ran = 0;
    const read = { ...spec("page_read", "observation", throws("unused")), parameters: Type.Object({ url: Type.String() }), execute: async (_id: string, a: { url: string }) => ({ content: [{ type: "text" as const, text: `read ${a.url.trim()} ${++ran}` }], details: {} }) } as unknown as ToolSpec;
    const runs: Awaited<ReturnType<typeof jobWith>>[] = [];
    const lines = await errorLines(async () => {
      for (const args of [{}, { url: ["SECRET-MARK"] }, { [MALFORMED_ARGS_KEY]: "Unexpected end of JSON input" }]) runs.push(await jobWith(read, args, REPORT));
    });
    expect(runs.map((r) => r.said[0])).toEqual([
      "TOOL_ARGS_INVALID: page_read was not run: url: must have required properties url",
      "TOOL_ARGS_INVALID: page_read was not run: url: must be string",
      "TOOL_ARGS_MALFORMED: Unexpected end of JSON input",
    ]);
    expect(runs.map((r) => r.result)).toMatchObject([{ calls: [{ ok: false, code: "TOOL_ARGS_INVALID" }] }, { calls: [{ ok: false, code: "TOOL_ARGS_INVALID" }] }, { calls: [{ ok: false, code: "TOOL_ARGS_MALFORMED" }] }]);
    expect({ ran, lines }).toEqual({ ran: 0, lines: [] });
  });

  it("a job's read refused for its arguments is a failed read, so the run cannot certify silence on it", async () => {
    const read = { ...spec("page_read", "observation", throws("unused")), parameters: Type.Object({ url: Type.String() }) } as unknown as ToolSpec;
    const silent = { name: "nothing_to_report", arguments: { work: "read the page", material_result: false, evidence: ["gate"], dependencies: [], watermark: "item 8863" } };
    const run = await jobWith(read, {}, silent, REPORT);
    expect(run.said[1]).toContain("SILENCE_DEPENDENCY_UNAVAILABLE");
    expect(run.result).toMatchObject({ ok: true, kind: "report" });
  });

  it("arguments that fit run the tool with them converted as the chat loop converts them", async () => {
    const got: unknown[] = [];
    const read = { ...spec("page_read", "observation", throws("unused")), parameters: Type.Object({ item: Type.Integer() }), execute: async (_id: string, a: { item: unknown }) => (got.push(a.item), { content: [{ type: "text" as const, text: "read" }], details: {} }) } as unknown as ToolSpec;
    expect((await jobWith(read, { item: "8863" }, REPORT)).result).toMatchObject({ calls: [{ tool: "page_read", ok: true }] });
    expect(got).toEqual([8863]);
  });

  it("the line never carries what the error said", async () => {
    const tool = toAgentTool(spec("artifact_create", "observation", throws("no file named Henley settlement draft.docx")), allow);
    expect(await errorLines(() => tool.execute("t1", {} as never).catch(() => {}))).toEqual([{ event: "tool.failed", level: "error", tool: "artifact_create", error: "Error" }]);
  });

  it("a refusal with its code writes nothing on any path: it is the tool working", async () => {
    const refusal = throws("ARTIFACT_NAME_TAKEN: an artifact here already has that name");
    const session = new ToolSession(new ToolRegistry([{ name: "artifacts", description: "pages", deferral: "eager", tools: [spec("artifact_create", "action", refusal)] }]), []);
    const lines = await errorLines(async () => {
      await expect(toAgentTool(spec("artifact_create", "observation", refusal), allow).execute("t1", {} as never)).rejects.toThrow("ARTIFACT_NAME_TAKEN");
      expect(await session.perform("e1", "artifact_create", {}, "g_test")).toMatchObject({ ok: false, code: "ARTIFACT_NAME_TAKEN" });
      expect(await job(spec("page_read", "observation", refusal))).toMatchObject({ calls: [{ tool: "page_read", ok: false, code: "ARTIFACT_NAME_TAKEN" }] });
    });
    expect(lines).toEqual([]);
  });

  it("a call that ends because the person stopped it writes nothing", async () => {
    const stop = new AbortController();
    const cut = spec("artifact_create", "observation", () => {
      stop.abort();
      return Promise.reject(new Error("the call was cut"));
    });
    expect(await errorLines(() => toAgentTool(cut, allow).execute("t1", {} as never, stop.signal).catch(() => {}))).toEqual([]);
  });

  // The browser answers a command for a page that has gone with a protocol error in its own words; the browse tools
  // refuse it with a code, as they do a navigation that failed, so a closed tab is not counted as a fault in the tool.
  it("a browse tool whose page the browser closed refuses with BROWSER_CDP_ERROR and writes nothing", async () => {
    const browser = new FakeCdpBrowser();
    browser.refuse.set("Page.navigate", "No target with given id found");
    expect(await refusalOf(browseLive(browser))).toEqual({ message: "BROWSER_CDP_ERROR: No target with given id found", lines: [] });
  });

  it("a browse tool whose session Browser Run has ended refuses with BROWSER_CONNECT_FAILED and writes nothing", async () => {
    const browser = new FakeCdpBrowser();
    browser.connectError = "Session not found: it ended";
    const info: unknown[] = [];
    vi.spyOn(console, "log").mockImplementation((s: string) => void info.push(JSON.parse(s)));
    expect(await refusalOf(browseLive(browser))).toEqual({ message: "BROWSER_CONNECT_FAILED: Session not found: it ended", lines: [] });
    // An outage of Browser Run looks the same, so each failed connection is still counted, at info.
    expect(info).toContainEqual({ event: "browse.connect_failed", level: "info", error: "Error" });
  });

  it("a call that succeeds writes nothing", async () => {
    const made = spec("artifact_create", "observation", () => Promise.resolve({ content: [{ type: "text" as const, text: "made" }], details: {} }));
    expect(await errorLines(() => toAgentTool(made, allow).execute("t1", {} as never))).toEqual([]);
  });
});
