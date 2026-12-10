// P4 B-P4-20, delta 9: an app's refresh schedule is one P7 job, registered off, whose one step calls the app's declared
// `refresh` action on the owner's Person. The app's build must declare that action, a static page takes no schedule,
// and a run writes only the app's own store, as actor `job`, and says nothing in the chat.
import { describe, expect, it } from "vitest";
import type { AppSide } from "../../packages/agent/src/artifacts/apps.ts";
import type { BuildInput } from "../../packages/agent/src/artifacts/builds.ts";
import type { FakeStep } from "../support/fake-model.ts";
import { publicHostFor } from "../../packages/agent/src/vault/hosts.ts";
import { authorityWorld, person } from "./support/authority-world.ts";

const sam = person("sam-solo");
const page = (h: string) => new TextEncoder().encode(`<!doctype html><html><head></head><body><h1>${h}</h1></body></html>`);
const TIDES: AppSide = {
  actions: [
    { name: "gettides", writes: false, about: "reads the tide table" },
    { name: "refresh", writes: true, about: "makes a new tide table" },
  ],
  store: { tides: [{ id: 1, day: 0 }] },
  code: "const actions = { gettides: async (s) => s.tides[0].day, refresh: async (s) => { s.tides[0].day += 1; return s.tides[0].day; } };",
};
const call = (name: string, args: Record<string, unknown>, id: string): FakeStep => ({ toolCall: { id, name, arguments: args } });

describe("[P4 B-P4-20] an app's refresh schedule", () => {
  it("is one job registered off that calls the app's refresh action, which the app's build must declare", async () => {
    const w = authorityWorld({ stores: true, artifacts: true, apps: true, jobs: true, seed: [sam], script: [] });
    w.fake.enqueue(
      call("tool_search", { load: ["artifacts"] }, "l1"),
      call("artifact_create", { name: "Beach tides", kind: "web_fullstack", request: "p4 test: a fresh tide table every morning", refresh: [{ kind: "daily", at: "06:00" }] }, "c1"),
      { text: "Started; it refreshes daily at 06:00 once you turn that on." },
      call("artifact_create", { name: "Quote", kind: "web_static", request: "p4 test: a quote", refresh: [{ kind: "daily", at: "06:00" }] }, "c2"),
      call("artifact_create", { name: "Guestbook", kind: "web_fullstack", request: "p4 test: a guestbook" }, "c3"),
      { text: "Done." },
    );
    const { chatId } = await w.say(sam.email, "p4 test: a page with a fresh tide table for my beach every morning");
    await w.say(sam.email, "p4 test: a page with a quote", chatId);
    const a = w.host(sam.email).artifacts;
    // The static page with a schedule, and the app that left its refresh undecided, were refused before anything was made.
    expect(a.list().map((r) => r.slug)).toEqual(["beach-tides"]);
    expect(w.transcriptOf(sam.email).filter((m) => m.includes('"toolResult"') && m.includes("ARTIFACT_INVALID"))).toHaveLength(2);

    const [id] = w.jobIds(sam.email);
    const job = w.jobOf(sam.email, id as string).instance;
    expect(w.jobIds(sam.email)).toHaveLength(1);
    expect(job.status()).toMatchObject({ status: "needs_enable", cadence: "every day at 06:00 (UTC)" });
    expect(job.status()?.def).toMatchObject({ chat: chatId, steps: [{ kind: "artifact_refresh" }], gate: null, stop: { kind: "turned_off" } });
    const status = await a.call({ op: "status", ref: "beach-tides" }, sam.email, "agent");
    expect(status).toMatchObject({ ok: true, status: { schedules: [id] } });

    // A build that declares no refresh action saves nothing; one that does is the live version.
    const b = w.host(sam.email).builds;
    const seen: BuildInput[] = [];
    w.buildPort.builder = async (i) => {
      seen.push(i);
      return { status: "verified", bytes: page("Tides"), mediaType: "text/html", app: { ...TIDES, actions: [TIDES.actions[0] as AppSide["actions"][0]] } };
    };
    await b.step(w.buildPort.armed.at(-1) as string);
    expect(seen[0]?.refresh).toBe(true);
    expect(a.get("beach-tides")?.liveVersion).toBeNull();
    w.buildPort.builder = async () => ({ status: "verified", bytes: page("Tides"), mediaType: "text/html", app: TIDES });
    await b.call({ op: "revise", ref: "beach-tides", request: "p4 test: try again", chatId }, sam.email, "agent");
    await b.step(w.buildPort.armed.at(-1) as string);
    expect(a.get("beach-tides")?.liveVersion).toBe(1);

    // Once on, each run calls refresh once as the job: the app's store moves, and nothing is said in the chat.
    expect(await job.enable(sam.email)).toMatchObject({ ok: true });
    const notices = w.noticesOf(sam.email).length;
    await w.fireJob(sam.email, id as string);
    const rows = (q: string) => w.personHarness(sam.email)?.rows(q) ?? [];
    expect(JSON.parse(String(rows("SELECT store FROM artifact_stores")[0]?.store))).toEqual({ tides: [{ id: 1, day: 1 }] });
    expect(rows("SELECT action, actor, outcome FROM artifact_calls")).toEqual([{ action: "refresh", actor: "job", outcome: "DONE" }]);
    expect(job.store.runs()).toEqual([expect.objectContaining({ phase: "done", signal: "nothing_to_report" })]);
    expect(w.noticesOf(sam.email)).toHaveLength(notices);
    // The job's alarm replaying the same run's step finds its call record and refreshes nothing again; a new run does.
    const runId = (job.store.runs()[0] as { runId: string }).runId;
    expect(await a.call({ op: "refresh", job: id as string, run: `${runId}:0` }, sam.email, "job")).toMatchObject({ ok: true });
    expect(JSON.parse(String(rows("SELECT store FROM artifact_stores")[0]?.store))).toEqual({ tides: [{ id: 1, day: 1 }] });
    expect(rows("SELECT action FROM artifact_calls")).toHaveLength(1);
    await w.fireJob(sam.email, id as string);
    expect(JSON.parse(String(rows("SELECT store FROM artifact_stores")[0]?.store))).toEqual({ tides: [{ id: 1, day: 2 }] });

    // A refresh that fails keeps what its code said in the app's own record: the job's runs and the chat get none of it.
    const threw = { ...TIDES, code: TIDES.code.replace("s.tides[0].day += 1;", 'throw new Error("no tide data for p4-canary-cove");') };
    w.clock.now += 60_000;
    await a.saveVersion(a.get("beach-tides")?.id as string, { request: "p4 test: tides", build: "b9", verifiedAt: w.clock.now, bytes: page("Tides"), mediaType: "text/html", app: threw }, "agent");
    await w.fireJob(sam.email, id as string);
    expect(rows("SELECT outcome FROM artifact_calls ORDER BY at DESC, rowid DESC LIMIT 1")).toEqual([{ outcome: "CODE_SCRIPT_THREW" }]);
    expect(JSON.stringify(job.store.runs())).toContain("ARTIFACT_ACTION_FAILED");
    expect(JSON.stringify([job.store.runs(), w.transcriptOf(sam.email), w.noticesOf(sam.email)])).not.toContain("p4-canary-cove");
  });

  it("refuses a schedule whose time is not one before anything is built, keeps the name out of a job's id, and adds no second schedule on a re-create", async () => {
    const w = authorityWorld({ stores: true, artifacts: true, apps: true, jobs: true, seed: [sam], script: [] });
    w.fake.enqueue(
      call("tool_search", { load: ["artifacts"] }, "l1"),
      call("artifact_create", { name: "Beach tides", kind: "web_fullstack", request: "p4 test: tides", refresh: [{ kind: "daily", at: "soon" }] }, "c1"),
      call("artifact_create", { name: "Beach tides", kind: "web_fullstack", request: "p4 test: tides", refresh: [{ kind: "daily", at: "06:00" }] }, "c2"),
      { text: "Started." },
    );
    const { chatId } = await w.say(sam.email, "p4 test: a tide table every morning");
    const a = w.host(sam.email).artifacts;
    expect(w.transcriptOf(sam.email).filter((m) => m.includes('"toolResult"') && m.includes("SCHEDULE_INVALID") && m.includes("nothing was built"))).toHaveLength(1);
    expect(a.list().map((r) => r.slug)).toEqual(["beach-tides"]);
    const [id] = w.jobIds(sam.email);
    expect(id).not.toMatch(/beach|tides/);
    expect(w.jobOf(sam.email, id as string).instance.status()?.def.noGateReason).toContain("may read public web pages with no credential");
    expect(JSON.stringify(w.jobOf(sam.email, id as string).instance.status()?.def.instructions)).not.toMatch(/beach|tides/);
    // The first build is stopped; a create from another chat finishes the same record and registers nothing more.
    const b = w.host(sam.email).builds;
    await b.call({ op: "stop", ref: "beach-tides" }, sam.email, "agent");
    w.fake.enqueue(call("tool_search", { load: ["artifacts"] }, "l2"), call("artifact_create", { name: "Beach tides", kind: "web_fullstack", request: "p4 test: tides", refresh: [{ kind: "daily", at: "07:00" }] }, "c3"), { text: "Started again." });
    const other = await w.say(sam.email, "p4 test: try the tide table again");
    expect(other.chatId).not.toBe(chatId);
    expect(a.list().map((r) => r.slug)).toEqual(["beach-tides"]);
    expect(w.jobIds(sam.email)).toEqual([id]);
    expect(JSON.stringify(w.transcriptOf(sam.email))).toContain("refresh schedules from the first ask stay");
  });

  it("keeps the asked refresh on the first build before any schedule is recorded, and takes back a job the app could not record", async () => {
    const w = authorityWorld({ stores: true, artifacts: true, apps: true, jobs: true, seed: [sam], script: [] });
    const b = w.host(sam.email).builds;
    const seen: BuildInput[] = [];
    w.buildPort.builder = async (i) => {
      seen.push(i);
      return { status: "verified", bytes: page("Tides"), mediaType: "text/html", app: { ...TIDES, actions: [TIDES.actions[0] as AppSide["actions"][0]] } };
    };
    // The build is armed by the create, so its first pass can run before artifact_create records the schedule.
    expect(await b.call({ op: "create", name: "Tide one", kind: "web_fullstack", request: "p4 test: tides", chatId: "c", refresh: true }, sam.email, "agent")).toMatchObject({ ok: true });
    await b.step(w.buildPort.armed.at(-1) as string);
    expect(seen[0]?.refresh).toBe(true);
    expect(w.host(sam.email).artifacts.get("tide-one")?.liveVersion).toBeNull();

    // The schedule's record fails: the job just registered is removed, and the agent is told it will not refresh.
    const call = b.call.bind(b);
    b.call = async (c, r, by) => (c.op === "schedule" ? { ok: false, code: "ARTIFACT_UNAVAILABLE", reason: "p4 test: the record is down" } : call(c, r, by));
    w.fake.enqueue(
      { toolCall: { id: "l1", name: "tool_search", arguments: { load: ["artifacts"] } } },
      { toolCall: { id: "c1", name: "artifact_create", arguments: { name: "Beach tides", kind: "web_fullstack", request: "p4 test: a fresh tide table every morning", refresh: [{ kind: "daily", at: "06:00" }] } } },
      { text: "It will not refresh." },
    );
    await w.say(sam.email, "p4 test: a fresh tide table every morning");
    expect(w.jobIds(sam.email)).toEqual([]);
    expect(w.transcriptOf(sam.email).some((m) => m.includes("NOT SCHEDULED: 1 refresh schedule(s)"))).toBe(true);
    const made = w.personHarness(sam.email)?.rows("SELECT b.refresh FROM artifact_builds b JOIN artifacts a ON a.id = b.artifact WHERE a.slug = 'beach-tides'");
    expect(made).toEqual([{ refresh: 1 }]);
  });

  it("refreshes nothing before the first version, then reaches public hosts as the job with no credential, refuses a restore that would drop refresh, and unschedules with the job", async () => {
    const w = authorityWorld({ stores: true, artifacts: true, apps: true, jobs: true, seed: [sam], script: [] });
    w.fake.enqueue(call("tool_search", { load: ["artifacts"] }, "l1"), call("artifact_create", { name: "Beach tides", kind: "web_fullstack", request: "p4 test: a fresh tide table every morning", refresh: [{ kind: "daily", at: "06:00" }] }, "c1"), { text: "Started." });
    await w.say(sam.email, "p4 test: a page with a fresh tide table for my beach every morning");
    const a = w.host(sam.email).artifacts;
    const [id] = w.jobIds(sam.email) as [string];
    const job = w.jobOf(sam.email, id).instance;
    const rows = (q: string) => w.personHarness(sam.email)?.rows(q) ?? [];
    // Turned on before the first build verified: the run refreshes nothing, says why, and does not fail.
    expect(await job.enable(sam.email)).toMatchObject({ ok: true });
    await w.fireJob(sam.email, id);
    expect(job.store.runs().at(-1)).toMatchObject({ phase: "done", signal: "nothing_to_report", code: null });
    expect(rows("SELECT action FROM artifact_calls")).toEqual([]);

    // v1 declares no refresh (saved as a restore target), v2 is the build that does and fetches today's table.
    const NET: AppSide = { ...TIDES, code: `const actions = { gettides: async (s) => s.tides[0].day, refresh: async (s) => { const r = await fetch("https://tides.example.com/today"); s.tides[0].day = r.status; return r.status; } };` };
    const made = a.get("beach-tides") as { id: string };
    await a.saveVersion(made.id, { request: "p4 test: no refresh", build: "b1", verifiedAt: w.clock.now, bytes: page("Tides one"), mediaType: "text/html", app: { ...TIDES, actions: [TIDES.actions[0] as AppSide["actions"][0]] } }, "agent");
    await a.saveVersion(made.id, { request: "p4 test: with refresh", build: "b2", verifiedAt: w.clock.now, bytes: page("Tides two"), mediaType: "text/html", app: NET }, "agent");
    await w.fireJob(sam.email, id);
    expect(rows("SELECT action, actor, outcome FROM artifact_calls")).toEqual([{ action: "refresh", actor: "job", outcome: "DONE" }]);
    const sent = w.appNet.at(-1);
    expect(sent).toMatchObject({ url: "https://tides.example.com/today", purpose: `job:${id}` });
    // The job's purpose is one the Vault lets reach a public host by GET with no credential.
    expect(publicHostFor(sent?.purpose as string)).toBeDefined();

    expect(await a.call({ op: "restore", ref: "beach-tides", n: 1 }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_REFRESH_DROPPED" });
    expect(a.get("beach-tides")?.liveVersion).toBe(2);
    // With the job removed, the app has no schedule, and the restore goes through.
    expect(await job.remove(sam.email)).toMatchObject({ ok: true });
    expect(a.scheduled(made.id)).toBe(false);
    expect((await a.call({ op: "status", ref: "beach-tides" }, sam.email, "agent")) as unknown).not.toMatchObject({ status: { schedules: expect.anything() } });
    expect(await a.call({ op: "restore", ref: "beach-tides", n: 1 }, sam.email, "agent")).toMatchObject({ ok: true, changed: true });
  });
});
