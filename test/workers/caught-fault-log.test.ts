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
import type { AppSide } from "../../packages/agent/src/artifacts/apps.ts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TRASH_MS } from "../../packages/agent/src/files/versions.ts";
import { type MemoryPage, memoryRoutes } from "../../packages/agent/src/http/memory-routes.ts";
import { createStreamFn } from "../../packages/agent/src/model/adapter.ts";
import { modelFor } from "../../packages/agent/src/model/routes.ts";
import { Person } from "../../packages/agent/src/objects/person.ts";
import { untilReady } from "../../packages/agent/src/render/render.ts";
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

describe("[M15.3] a caught fault in the logs", () => {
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

  // The real Workspace throws EEXIST for a write through a file (`work/notes.md/x.md` with `work/notes.md` a file), and
  // ENOTDIR or ELOOP for other bad paths: the model's mistake, refused by code and never counted as a fault.
  it("a write or delete whose path is the wrong shape is refused TREE_PATH_INVALID and writes no line", async () => {
    const results: unknown[] = [];
    const lines = await errorLines(async () => {
      for (const code of ["EEXIST", "ENOTDIR", "ELOOP"]) {
        const tree = new PersonTree(failingFs(() => fsError(code)), sam.email);
        results.push(await tree.write({ path: "work/notes.md/x.md", text: "x" }, sam.email), await tree.remove({ path: "work/notes.md/x.md" }, sam.email));
      }
    });
    expect(results).toEqual(Array(6).fill(expect.objectContaining({ ok: false, code: "TREE_PATH_INVALID" })));
    expect(lines).toEqual([]);

    const real = authorityWorld({ stores: true, seed: [sam] }).host(sam.email).tree;
    expect(await real.write({ path: "work/notes.md", text: "notes" }, sam.email)).toMatchObject({ ok: true });
    const through: unknown[] = [];
    expect(
      await errorLines(async () => {
        through.push(await real.write({ path: "work/notes.md/x.md", text: "x" }, sam.email));
      }),
    ).toEqual([]);
    expect(through).toEqual([expect.objectContaining({ ok: false, code: "TREE_PATH_INVALID" })]);
    // Listing or finding in a file is the same mistake.
    const walked: unknown[] = [];
    expect(
      await errorLines(async () => {
        walked.push(await real.list({ prefix: "work/notes.md" }, sam.email), await real.find({ pattern: "*", path: "work/notes.md" }, sam.email));
      }),
    ).toEqual([]);
    expect(walked).toEqual(Array(2).fill(expect.objectContaining({ ok: false, code: "TREE_PATH_INVALID" })));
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

  it("a trash sweep writes one line per job removal that rejects, and sweep_left counts only the slugs the jobs refused", async () => {
    const rejects = async () => {
      throw new Error("the job's object was reset");
    };
    const refuses = async () => ({ ok: false, code: "JOB_UNAVAILABLE" });
    // Two trashed apps in one sweep, each holding a refresh schedule: the job a purge removes first.
    const swept = async (removeTally: () => Promise<unknown>, removeCount: () => Promise<unknown>) => {
      const w = authorityWorld({ stores: true, artifacts: true, apps: true, jobs: true, seed: [sam] });
      const a = w.host(sam.email).artifacts;
      for (const name of ["Tally", "Count"]) {
        const made = a.create({ name, kind: "web_fullstack" });
        if (!("id" in made)) throw new Error(made.code);
        const app: AppSide = { actions: [{ name: "count", writes: false, about: "reads the tally" }], store: { tally: [{ id: 1, n: 0 }] }, code: "const actions = { count: async (s) => s.tally[0].n };" };
        await a.saveVersion(made.id, { request: name, build: "b1", verifiedAt: w.clock.now, bytes: new TextEncoder().encode(`<h1>${name}</h1>`), mediaType: "text/html", app }, "agent");
        const ref = name.toLowerCase();
        expect(await a.call({ op: "schedule", ref, job: `${ref}-job` }, sam.email, "agent")).toMatchObject({ ok: true });
      }
      a.jobs = { disable: async () => ({ ok: true }), remove: (job: string) => (job === "tally-job" ? removeTally() : removeCount()) } as never;
      for (const ref of ["tally", "count"]) await a.call({ op: "delete", ref }, sam.email, "agent");
      w.clock.now += TRASH_MS;
      // Every call but a delete or a restore waits for the sweep first.
      return errorLines(() => a.call({ op: "list" }, sam.email, "agent"));
    };
    const purgeJob = caught("artifact.purge_job", "ARTIFACT_UNAVAILABLE");
    const sweepLeft = (left: number) => ({ event: "artifacts.sweep_left", level: "error", owner: sam.email, left });
    expect(await swept(rejects, rejects)).toEqual([purgeJob, purgeJob]);
    expect(await swept(refuses, refuses)).toEqual([sweepLeft(2)]);
    expect(await swept(rejects, refuses)).toEqual([purgeJob, sweepLeft(1)]);
  });

  it("the Renderer's readiness wait writes one line when it gives up, and none when the container answers late", async () => {
    const wait = { site: "render.ready", attempts: 3, pause: async () => {}, pauseMs: 0 };
    let tries = 0;
    const lines = await errorLines(async () => {
      expect(await untilReady(async () => Promise.reject(new Error(`connection refused ${++tries}`)), wait)).toBeNull();
    });
    expect({ tries, lines }).toEqual({ tries: 3, lines: [caught("render.ready", "RENDER_UNAVAILABLE")] });
    let late = 0;
    const none = await errorLines(async () => {
      expect(await untilReady(async () => (++late < 2 ? Promise.reject(new Error("starting")) : new Response("ok")), wait)).not.toBeNull();
    });
    expect(none).toEqual([]);
  });

  it("the memory page whose Person throws answers MEMORY_UNAVAILABLE with one line; a deploy with no memory page writes none", async () => {
    const throwing = { view: async () => { throw new Error("the Person object was reset"); } } as unknown as MemoryPage;
    const get = (page: MemoryPage | undefined) => memoryRoutes(new Request("https://fletch.example/app/memory"), new URL("https://fletch.example/app/memory"), sam.email, {}, page);
    let res!: Response | null;
    const lines = await errorLines(async () => {
      res = await get(throwing);
    });
    expect([res?.status, await res?.json()]).toMatchObject([400, { ok: false, code: "MEMORY_UNAVAILABLE" }]);
    expect(lines).toEqual([caught("memory.page", "MEMORY_UNAVAILABLE")]);
    expect(await errorLines(() => get(undefined))).toEqual([]);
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
