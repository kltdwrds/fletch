// A fault that a lower layer catches and turns into its own coded refusal (the `*_UNAVAILABLE` codes and
// `SPILL_UNAVAILABLE`) is still a fault, and it is logged as one: one `fault.caught` error line naming the site and
// the code, written where it is caught (`packages/agent/src/obs/fault.ts`). The refusal tells the person or the
// caller; the line is what staging's watcher counts (`docs/runbooks/ops-watcher.md`). A tool that then fails with
// that code writes no `tool.failed` line (`test/workers/tool-failure-log.test.ts`), and a caller that receives the
// code does not log it again, so one fault is one line. A refusal that is not a fault, a feature this deploy does
// not have, writes none.
//
// Each case runs the module's own exported function with a dependency that throws.
import { normalizeContext } from "@earendil-works/pi-ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createStreamFn } from "../../packages/agent/src/model/adapter.ts";
import { modelFor } from "../../packages/agent/src/model/routes.ts";
import { Person } from "../../packages/agent/src/objects/person.ts";
import { SPILL_THRESHOLD, spillResult } from "../../packages/agent/src/tree/spill.ts";
import { PersonTree, type TreeFs } from "../../packages/agent/src/tree/tree.ts";
import { FakeModel } from "../support/fake-model.ts";
import { FakeVectorize } from "../support/fake-vectorize.ts";
import { ObjectHarness } from "../support/object-harness.ts";
import { authorityWorld, person } from "./support/authority-world.ts";
import { asBucket, FakeR2 } from "./support/fake-r2.ts";

const sam = person("sam-solo");
const T0 = Date.UTC(2026, 11, 11, 9, 0, 0);
const caught = (site: string, code: string) => ({ event: "fault.caught", level: "error", site, code, error: "Error" });

/** The error lines written while `run` runs. */
async function errorLines(run: () => Promise<unknown>): Promise<Record<string, unknown>[]> {
  const lines: Record<string, unknown>[] = [];
  vi.spyOn(console, "error").mockImplementation((s: string) => void lines.push(JSON.parse(s)));
  await run();
  return lines;
}

/** A tree filesystem whose every call fails as `err` says. */
const failingFs = (err: () => Error): TreeFs => {
  const fail = async () => {
    throw err();
  };
  return { readFile: fail, stat: fail, find: fail, grep: fail, writeFile: fail, mkdir: fail, rm: fail };
};
const fsError = (code: string) => Object.assign(new Error(`${code}: the workspace store failed`), { code });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a caught fault in the logs", () => {
  it("a spill whose sink rejects is refused SPILL_UNAVAILABLE and writes one line; a chat with no tree writes none", async () => {
    const big = { content: [{ type: "text" as const, text: "x".repeat(SPILL_THRESHOLD + 1) }], details: {} };
    let out: Awaited<ReturnType<typeof spillResult>> | undefined;
    const lines = await errorLines(async () => {
      out = await spillResult("web_fetch", "call-1", big, async () => {
        throw new Error("the tree's object was reset");
      });
    });
    expect(out?.details).toMatchObject({ code: "SPILL_UNAVAILABLE" });
    expect(lines).toEqual([caught("spill.write", "SPILL_UNAVAILABLE")]);

    // Not configured is not a fault: the refusal says so, and no line is written.
    const none = await errorLines(async () => {
      out = await spillResult("web_fetch", "call-2", big, undefined);
    });
    expect(out?.details).toMatchObject({ code: "SPILL_UNAVAILABLE" });
    expect(none).toEqual([]);
  });

  it("a tree whose store throws is refused TREE_UNAVAILABLE with one line; a file that is not there writes none", async () => {
    const tree = new PersonTree(failingFs(() => fsError("EIO")), sam.email);
    let r: unknown;
    const lines = await errorLines(async () => {
      r = await tree.read({ path: "work/notes.md" }, sam.email);
    });
    expect(r).toMatchObject({ ok: false, code: "TREE_UNAVAILABLE" });
    expect(lines).toEqual([caught("tree.stat", "TREE_UNAVAILABLE")]);

    const missing = new PersonTree(failingFs(() => fsError("ENOENT")), sam.email);
    const none = await errorLines(async () => {
      r = await missing.read({ path: "work/notes.md" }, sam.email);
    });
    expect(r).toMatchObject({ ok: false, code: "TREE_NOT_FOUND" });
    expect(none).toEqual([]);
  });

  it("a model call whose Ledger admission throws is refused BUDGET_UNAVAILABLE with one line, and no model is called", async () => {
    const fake = new FakeModel([{ text: "never sent" }]);
    const ledger = {
      record: async () => {},
      admit: async () => {
        throw new Error("the Ledger's object was reset");
      },
    };
    const streamFn = createStreamFn({ ai: fake.binding as unknown as Ai, ledger, wait: async () => {}, now: () => T0 }, { tenant: "solo-sam", person: sam.email, runId: "run-1", route: "chat" });
    let message: { stopReason?: string; errorMessage?: string } | undefined;
    const lines = await errorLines(async () => {
      message = await (await streamFn(modelFor("chat"), normalizeContext({ messages: [{ role: "user", content: "hello", timestamp: T0 }] }), {})).result();
    });
    expect(message).toMatchObject({ stopReason: "error", errorMessage: expect.stringMatching(/^BUDGET_UNAVAILABLE: /) });
    expect(fake.requests).toHaveLength(0);
    expect(lines).toEqual([caught("model.admit", "BUDGET_UNAVAILABLE")]);
  });

  it("a build whose alarm could not be set is refused ARTIFACT_UNAVAILABLE with one line", async () => {
    const w = authorityWorld({ stores: true, artifacts: true, seed: [sam] });
    const { chatId } = (await w.host(sam.email).chats.open(w.clock.now)) as { chatId: string };
    const b = w.host(sam.email).builds;
    (b as unknown as { d: { arm: (id: string) => Promise<void> } }).d.arm = async () => {
      throw new Error("storage is busy");
    };
    let r: unknown;
    const lines = await errorLines(async () => {
      r = await b.call({ op: "create", name: "Tides", kind: "web_static", request: "a page on tides", chatId }, sam.email, "agent");
    });
    expect(r).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    expect(lines).toEqual([caught("artifact.build_arm", "ARTIFACT_UNAVAILABLE")]);
  });

  it("a memory sync whose index throws writes one line where it is caught, and the Person's flush adds none", async () => {
    const index = new FakeVectorize();
    const fake = new FakeModel([]);
    const env = {
      TENANT_ID: "solo-sam",
      QYVR_ENV: "test",
      AI: fake.binding,
      AGENT_BUCKET: asBucket(new FakeR2()),
      MEMORY_INDEX: index,
      LEDGER: { idFromName: (n: string) => ({ name: n }), get: () => ({ record: async () => {}, admit: async () => ({ ok: true }) }) },
    };
    const h = new ObjectHarness(sam.email, (ctx, e) => new Person(ctx as never, e as never), env);
    const wrote = await h.instance.memoryWrite({ target: "daily", text: "The budget deadline is Friday." }, { requester: sam.email, setting: { scope: "personal" }, source: "chat:test", dedupe: "w1" });
    expect(wrote).toMatchObject({ ok: true });
    index.fail = "VECTORIZE_UNAVAILABLE";
    const lines = await errorLines(() => h.instance.flushMemory());
    expect(lines).toEqual([caught("memory.index_sync", "MEMORY_INDEX_UNAVAILABLE")]);
  });
});
