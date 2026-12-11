// A tool that fails with no stable code is a defect, and it is logged as one. A refusal carries its code
// (`CODE: reason`, AGENTS.md "Branch on codes") and is the agent's ordinary work; a throw with no code is a fault
// in the tool or its store, like staging's build table that lacked a column. The model is told and the turn goes
// on, so nothing else marks it: the span carries a type the watcher cannot count. One error line can be counted.
// The line names the tool and never repeats the message (M15.3). The watcher turns an error line from staging into a
// failure row and its `errors` alert (`scripts/ops-watcher.test.mjs`).
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { traceTool } from "../../packages/agent/src/obs/spans.ts";

/** The error lines written while `tool` runs once, and how the call ended. */
async function errorsOf(execute: (signal?: AbortSignal) => Promise<unknown>, signal?: AbortSignal): Promise<{ lines: Record<string, unknown>[]; thrown: unknown }> {
  const lines: Record<string, unknown>[] = [];
  vi.spyOn(console, "error").mockImplementation((s: string) => void lines.push(JSON.parse(s)));
  const tool = { name: "artifact_create", label: "Create", description: "", parameters: {}, execute: (_id: string, _args: never, s?: AbortSignal) => execute(s) } as unknown as AgentTool<never>;
  let thrown: unknown = null;
  await traceTool(tool, "chat-1")
    .execute("call-1", {} as never, signal)
    .catch((err: unknown) => {
      thrown = err;
    });
  return { lines, thrown };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a failed tool call in the logs", () => {
  it("a tool that throws with no stable code writes one error line naming the tool, and the model still gets the error", async () => {
    const fault = new Error("table artifact_builds has no column named refresh: SQLITE_ERROR");
    const r = await errorsOf(() => Promise.reject(fault));
    expect(r.thrown).toBe(fault);
    expect(r.lines).toEqual([{ event: "tool.failed", level: "error", tool: "artifact_create", error: "Error", cause: "SQLITE_ERROR" }]);
  });

  it("the line never carries what the error said", async () => {
    const r = await errorsOf(() => Promise.reject(new Error("no file named Henley settlement draft.docx")));
    expect(r.lines).toEqual([{ event: "tool.failed", level: "error", tool: "artifact_create", error: "Error" }]);
  });

  it("a refusal with its code writes nothing: it is the tool working", async () => {
    const r = await errorsOf(() => Promise.reject(new Error("ARTIFACT_NAME_TAKEN: an artifact here already has that name")));
    expect(r.thrown).toBeInstanceOf(Error);
    expect(r.lines).toEqual([]);
  });

  it("a call the person stopped writes nothing", async () => {
    const stop = new AbortController();
    const r = await errorsOf(() => {
      stop.abort();
      return Promise.reject(new Error("the call was cut"));
    }, stop.signal);
    expect(r.lines).toEqual([]);
  });

  it("a call that succeeds writes nothing", async () => {
    const r = await errorsOf(() => Promise.resolve({ content: [{ type: "text", text: "made" }], details: {} }));
    expect(r.thrown).toBeNull();
    expect(r.lines).toEqual([]);
  });
});
