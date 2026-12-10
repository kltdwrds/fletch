// P4 delta 8, B-P4-16: a delete moves an artifact to the trash for 30 days with its versions, its app's store, call
// records and schedules; its public link ends, its actions and revisions find nothing, and its refresh jobs are turned
// off. A delete while its build runs is refused ARTIFACT_BUILDING. Brought back, it is unshared with all of it.
import { describe, expect, it, vi } from "vitest";
import type { AppSide } from "../../packages/agent/src/artifacts/apps.ts";
import { artifactsNamespace } from "../../packages/agent/src/artifacts/tools.ts";
import { TRASH_MS } from "../../packages/agent/src/files/versions.ts";
import { authorityWorld, person } from "./support/authority-world.ts";

const sam = person("sam-solo");
const page = (h: string) => new TextEncoder().encode(`<!doctype html><html><head></head><body><h1>${h}</h1></body></html>`);
const TALLY: AppSide = {
  actions: [
    { name: "count", writes: false, about: "reads the tally" },
    { name: "refresh", writes: true, about: "adds one" },
  ],
  store: { tally: [{ id: 1, n: 0 }] },
  code: "const actions = { count: async (s) => s.tally[0].n, refresh: async (s) => { s.tally[0].n += 1; return s.tally[0].n; } };",
};

async function world() {
  const w = authorityWorld({ stores: true, artifacts: true, apps: true, jobs: true, seed: [sam], script: [] });
  const a = w.host(sam.email).artifacts;
  const b = w.host(sam.email).builds;
  const { chatId } = (await w.host(sam.email).chats.open(w.clock.now)) as { chatId: string };
  const made = (name: string, kind: "web_static" | "web_fullstack") => {
    const r = a.create({ name, kind });
    if (!("id" in r)) throw new Error(r.code);
    return r.id;
  };
  const tides = made("Tides", "web_static");
  for (const n of [1, 2]) {
    w.clock.now += 60_000;
    await a.saveVersion(tides, { request: `p4 test: tides ${n}`, build: `b${n}`, verifiedAt: w.clock.now, bytes: page(`Tides ${n}`), mediaType: "text/html" }, "agent");
  }
  const tally = made("Tally", "web_fullstack");
  await a.saveVersion(tally, { request: "p4 test: a tally", build: "b1", verifiedAt: w.clock.now, bytes: page("Tally"), mediaType: "text/html", app: TALLY }, "agent");
  return { w, a, b, chatId, tides, tally };
}

describe("[P4 B-P4-16] delete to the trash", () => {
  it("ends the share, refuses the app's actions, turns its job off, and brings it back unshared with its data", async () => {
    const { w, a, b, chatId } = await world();
    w.clock.now += 60_000;
    const shared = await a.call({ op: "share", ref: "tides", n: 2 }, sam.email, "person");
    expect(shared).toMatchObject({ ok: true });
    expect((await w.http(sam.email, "POST", "/app/artifacts/tally/actions/refresh", { args: {} })).body).toMatchObject({ ok: true, result: 1 });
    const job = "refresh-tally-test";
    await w.jobOf(sam.email, job).instance.define({ owner: sam.email, by: `agent:${sam.email}`, def: { id: job, title: "Refresh Tally", chat: chatId, owner: { kind: "chat", id: chatId }, stop: { kind: "turned_off" }, noGateReason: "a refresh", timing: { schedule: { kind: "daily", at: "06:00" }, zone: "UTC", jitterSeconds: 0 }, gate: null, steps: [{ kind: "artifact_refresh" }], ceilingTokens: 1000, instructions: "refresh tally" } } as never);
    await w.jobOf(sam.email, job).instance.enable(sam.email);
    await a.call({ op: "schedule", ref: "tally", job }, sam.email, "agent");

    w.clock.now += 60_000;
    const at = w.clock.now;
    const gone = await b.call({ op: "delete", ref: "tides" }, sam.email, "agent");
    expect(gone).toMatchObject({ ok: true, trash: { until: at + TRASH_MS, sharesEnded: 1, schedules: [] } });
    expect(await b.call({ op: "delete", ref: "tally" }, sam.email, "agent")).toMatchObject({ ok: true, trash: { sharesEnded: 0, schedules: [job] } });

    // Gone from every lookup, kept whole in the trash.
    expect(a.list().map((r) => r.slug)).toEqual([]);
    expect(await a.call({ op: "list" }, sam.email, "agent")).toMatchObject({ trash: expect.arrayContaining([expect.objectContaining({ slug: "tally", until: at + TRASH_MS }), expect.objectContaining({ slug: "tides", until: at + TRASH_MS })]) });
    expect(w.personHarness(sam.email)?.rows("SELECT COUNT(*) AS n FROM shares")[0]?.n).toBe(0);
    // A frame left open on the app is told it was deleted, as its address is.
    expect(await w.http(sam.email, "POST", "/app/artifacts/tally/actions/refresh", { args: {} })).toMatchObject({ status: 410, body: { ok: false, code: "ARTIFACT_DELETED" } });
    expect(await b.call({ op: "revise", ref: "tides", request: "p4 test: more", chatId }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_DELETED" });
    expect(w.jobOf(sam.email, job).instance.status()).toMatchObject({ status: "disabled" });
    expect(w.jobOf(sam.email, job).alarmAt).toBeNull();
    // A refresh that ran anyway is told the app was deleted and changes nothing.
    expect(await b.call({ op: "refresh", job, run: "r:0" }, sam.email, "job")).toMatchObject({ ok: false, code: "ARTIFACT_DELETED" });
    const rows = (q: string) => w.personHarness(sam.email)?.rows(q) ?? [];
    expect(rows("SELECT COUNT(*) AS n FROM artifact_versions")[0]?.n).toBe(3);
    expect(JSON.parse(String(rows("SELECT store FROM artifact_stores")[0]?.store))).toEqual({ tally: [{ id: 1, n: 1 }] });
    expect(rows("SELECT action FROM artifact_calls")).toHaveLength(1);

    w.clock.now += 60_000;
    // Back from the trash: both versions, unshared; the app's data as it was and its job still off.
    expect(await b.call({ op: "untrash", ref: "tides" }, sam.email, "agent")).toMatchObject({ ok: true, record: { slug: "tides", liveVersion: 2, shared: false }, trash: { until: null } });
    expect(await b.call({ op: "untrash", ref: "tally" }, sam.email, "agent")).toMatchObject({ ok: true, trash: { schedules: [job] } });
    expect((await w.http(sam.email, "POST", "/app/artifacts/tally/actions/count", { args: {} })).body).toMatchObject({ ok: true, result: 1 });
    expect(w.jobOf(sam.email, job).instance.status()).toMatchObject({ status: "disabled" });
    const history = await a.call({ op: "status", ref: "tides" }, sam.email, "agent");
    expect(history.ok && "status" in history && history.status.history.map((h) => h.action)).toEqual(["create", "edit", "share", "delete", "untrash"]);
  });

  it("lets an action already running finish first, and refuses the delete whole when a link or a job cannot be ended", async () => {
    const { w, a, b } = await world();
    // An action waiting on the runner when the delete arrives finishes first; one asked while it deletes runs nothing.
    const runner = a.runner as NonNullable<typeof a.runner>;
    let release: () => void = () => {};
    const held = new Promise<void>((r) => {
      release = r;
    });
    a.runner = async (code, input) => {
      await held;
      return runner(code, input);
    };
    const pressed = a.call({ op: "action", ref: "tally", action: "refresh" }, sam.email, "person");
    const deleting = b.call({ op: "delete", ref: "tally" }, sam.email, "agent");
    const late = a.call({ op: "action", ref: "tally", action: "refresh" }, sam.email, "person");
    release();
    expect(await pressed).toMatchObject({ ok: true, result: 1 });
    expect(await deleting).toMatchObject({ ok: true });
    expect(await late).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    const rows = (q: string) => w.personHarness(sam.email)?.rows(q) ?? [];
    expect(JSON.parse(String(rows("SELECT store FROM artifact_stores")[0]?.store))).toEqual({ tally: [{ id: 1, n: 1 }] });
    expect(rows("SELECT action FROM artifact_calls")).toHaveLength(1);

    // A link that cannot be ended, or a job that cannot be turned off, leaves the page live and says so.
    await a.call({ op: "share", ref: "tides", n: 2 }, sam.email, "person");
    const links = w.host(sam.email).links;
    const end = links.endArtifactShares.bind(links);
    links.endArtifactShares = async () => {
      throw new Error("r2 down");
    };
    expect(await b.call({ op: "delete", ref: "tides" }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    expect(a.get("tides")).toBeDefined();
    links.endArtifactShares = end;
    await a.call({ op: "schedule", ref: "tally", job: "some-job" }, sam.email, "agent");
    await b.call({ op: "untrash", ref: "tally" }, sam.email, "agent");
    await a.call({ op: "schedule", ref: "tally", job: "other-job" }, sam.email, "agent");
    a.jobs = { disable: async () => ({ ok: false, code: "JOB_UNAVAILABLE" }), remove: async () => ({ ok: true }) };
    const refused = await b.call({ op: "delete", ref: "tally" }, sam.email, "agent");
    expect(refused).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    expect(!refused.ok && refused.reason).toMatch(/could not be turned off, so it was not deleted/);
    expect(a.get("tally")).toBeDefined();
  });

  it("keeps an app closed until its last delete ends, ends a link made during a delete, and removes an audio piece by P13's removal", async () => {
    const { w, a, b, tides } = await world();
    const rows = (q: string) => w.personHarness(sam.email)?.rows(q) ?? [];
    const links = w.host(sam.email).links;
    const end = links.endArtifactShares.bind(links);
    // Two deletes at once: the first fails, and the second still holds the app closed until it ends.
    let ends = 0;
    let release: () => void = () => {};
    const held = new Promise<void>((r) => {
      release = r;
    });
    links.endArtifactShares = async (id) => {
      ends += 1;
      if (ends === 1) throw new Error("p4 test: r2 down");
      await held;
      return end(id);
    };
    const first = b.call({ op: "delete", ref: "tally" }, sam.email, "agent");
    const second = b.call({ op: "delete", ref: "tally" }, sam.email, "agent");
    expect(await first).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    expect(await a.call({ op: "action", ref: "tally", action: "refresh" }, sam.email, "person")).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    release();
    expect(await second).toMatchObject({ ok: true });
    expect(rows("SELECT action FROM artifact_calls")).toEqual([]);
    links.endArtifactShares = end;

    // A first share whose link lands after the delete ended the page's links ends its own, and shares nothing.
    const make = links.shareArtifact.bind(links);
    let open: () => void = () => {};
    const gate = new Promise<void>((r) => {
      open = r;
    });
    links.shareArtifact = async (...x) => {
      await gate;
      return make(...x);
    };
    const sharing = a.call({ op: "share", ref: "tides", n: 2 }, sam.email, "person");
    expect(await b.call({ op: "delete", ref: "tides" }, sam.email, "agent")).toMatchObject({ ok: true });
    open();
    expect(await sharing).toMatchObject({ ok: false, code: "ARTIFACT_DELETED" });
    expect(links.artifactShared(tides)).toBe(false);

    // An audio piece goes to P13's audio trash, which has no expiry, and the agent is told so.
    const saved = (await w.host(sam.email).audio.call({ op: "save", kind: "audio", bytes: new Uint8Array([0xff, 0xf3, 0x44, 0xc4]), durationMs: 1200, voice: "asteria", model: "@cf/deepgram/aura-1", source: "p4 test: tides read aloud" }, sam.email)) as { item: { id: string } };
    const del = artifactsNamespace(b, sam.email).tools.find((x) => x.name === "artifact_delete");
    expect(JSON.stringify(await del?.execute("d1", { slug: saved.item.id }))).toContain("no expiry");
    expect(rows("SELECT removed_at FROM audio_items")).toEqual([{ removed_at: w.clock.now }]);
    expect(a.list().map((x) => x.id)).not.toContain(saved.item.id);
    expect(a.trashed().map((x) => x.id)).not.toContain(saved.item.id);
  });

  it("starts no build while a delete is under way, and says an artifact already in the trash is there, and until when", async () => {
    const { w, a, b, chatId } = await world();
    // The delete is held in its first wait, ending the page's links.
    const links = w.host(sam.email).links;
    const end = links.endArtifactShares.bind(links);
    let release: () => void = () => {};
    const held = new Promise<void>((r) => {
      release = r;
    });
    links.endArtifactShares = async (id) => {
      await held;
      return end(id);
    };
    const armed = w.buildPort.armed.length;
    const deleting = b.call({ op: "delete", ref: "tides" }, sam.email, "agent");
    expect(await b.call({ op: "revise", ref: "tides", request: "p4 test: make it blue", chatId }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    release();
    expect(await deleting).toMatchObject({ ok: true });
    expect(w.buildPort.armed).toHaveLength(armed);
    const again = await b.call({ op: "delete", ref: "tides" }, sam.email, "agent");
    expect(again).toMatchObject({ ok: false, code: "ARTIFACT_DELETED" });
    expect(!again.ok && again.reason).toContain(`in the trash until ${new Date(w.clock.now + TRASH_MS).toISOString()}`);
    // A create that would finish a stopped first build's record waits for that record's delete too.
    await b.call({ op: "create", name: "Moon", kind: "web_static", request: "p4 test: moon", chatId }, sam.email, "agent");
    await b.call({ op: "stop", ref: "moon" }, sam.email, "agent");
    let free: () => void = () => {};
    const hold = new Promise<void>((r) => {
      free = r;
    });
    links.endArtifactShares = async (id) => {
      await hold;
      return end(id);
    };
    const going = b.call({ op: "delete", ref: "moon" }, sam.email, "agent");
    expect(await b.call({ op: "create", name: "Moon", kind: "web_static", request: "p4 test: moon", chatId }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    free();
    expect(await going).toMatchObject({ ok: true });
  });

  it("marks a delete before the trash's due purge of another artifact waits, so no build starts in that wait", async () => {
    const { w, a, b, chatId } = await world();
    await b.call({ op: "delete", ref: "tally" }, sam.email, "agent");
    w.clock.now += TRASH_MS + 60_000;
    // The due purge of the tally waits on its chat; the tides page's delete must not wait behind it unmarked.
    let release: () => void = () => {};
    const held = new Promise<void>((r) => {
      release = r;
    });
    const forget = a.forget;
    a.forget = async (...x) => (await held, forget ? forget(...x) : { ok: true });
    const deleting = b.call({ op: "delete", ref: "tides" }, sam.email, "agent");
    expect(await b.call({ op: "revise", ref: "tides", request: "p4 test: make it blue", chatId }, sam.email, "agent")).toMatchObject({ ok: false });
    release();
    expect(await deleting).toMatchObject({ ok: true });
    expect(await b.call({ op: "status", ref: "tides" }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_DELETED" });
  });

  it("says deleted on every path, holds an untrash and a restore off a delete still closing, and ends a late link at the untrash", async () => {
    const { w, a, b, chatId } = await world();
    const links = w.host(sam.email).links;
    const end = links.endArtifactShares.bind(links);
    // A restore that lands while a delete is closing changes nothing, and an untrash waits for the last delete to end.
    let ends = 0;
    let release: () => void = () => {};
    const held = new Promise<void>((r) => {
      release = r;
    });
    links.endArtifactShares = async (id) => {
      ends += 1;
      if (ends === 2) await held;
      return end(id);
    };
    const first = b.call({ op: "delete", ref: "tides" }, sam.email, "agent");
    const second = b.call({ op: "delete", ref: "tides" }, sam.email, "agent");
    const restoring = a.call({ op: "restore", ref: "tides", n: 1 }, sam.email, "person");
    expect(await first).toMatchObject({ ok: true });
    expect(await restoring).toMatchObject({ ok: false, code: "ARTIFACT_DELETED" });
    expect(await a.call({ op: "untrash", ref: "tides" }, sam.email, "person")).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    release();
    expect(await second).toMatchObject({ ok: true });
    links.endArtifactShares = end;
    // In the trash, every call by its name says it was deleted, so nothing is made again beside it.
    const said = [
      await b.call({ op: "revise", ref: "tides", request: "p4 test: blue", chatId }, sam.email, "agent"),
      await b.call({ op: "steer", ref: "tides", direction: "p4 test: blue" }, sam.email, "agent"),
      await b.call({ op: "stop", ref: "tides" }, sam.email, "agent"),
      await b.call({ op: "restore", ref: "tides", n: 1 }, sam.email, "person"),
      await a.call({ op: "share", ref: "tides" }, sam.email, "person"),
      await a.call({ op: "inspect", ref: "tides" }, sam.email, "agent"),
      await a.call({ op: "rename", ref: "tides", name: "p4 test" }, sam.email, "person"),
    ];
    expect(said.map((x) => (x.ok ? "ok" : x.code))).toEqual(Array(7).fill("ARTIFACT_DELETED"));
    expect(await a.call({ op: "untrash", ref: "tides" }, sam.email, "person")).toMatchObject({ ok: true, record: { liveVersion: 2 } });

    // A link that lands after the delete, whose own ending then fails, is ended at the untrash, never served again.
    const make = links.shareArtifact.bind(links);
    let open: () => void = () => {};
    const gate = new Promise<void>((r) => {
      open = r;
    });
    links.shareArtifact = async (...x) => {
      await gate;
      return make(...x);
    };
    const sharing = a.call({ op: "share", ref: "tides", n: 2 }, sam.email, "person");
    expect(await b.call({ op: "delete", ref: "tides" }, sam.email, "agent")).toMatchObject({ ok: true });
    links.endArtifactShares = async () => {
      throw new Error("p4 test: r2 down");
    };
    open();
    expect(await sharing).toMatchObject({ ok: false, code: "ARTIFACT_DELETED" });
    const tides = a.trashed().find((x) => x.slug === "tides")?.id as string;
    expect(links.artifactShared(tides)).toBe(true);
    expect(await a.call({ op: "untrash", ref: "tides" }, sam.email, "person")).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    links.endArtifactShares = end;
    expect(await a.call({ op: "untrash", ref: "tides" }, sam.email, "person")).toMatchObject({ ok: true });
    expect(links.artifactShared(tides)).toBe(false);
  });

  it("keeps an artifact whole in the trash while its refresh job cannot be removed, and the next empty purges it", async () => {
    const { w, a, b } = await world();
    await a.call({ op: "schedule", ref: "tally", job: "tally-job" }, sam.email, "agent");
    a.jobs = { disable: async () => ({ ok: true }), remove: async () => { throw new Error("job object down"); } };
    await b.call({ op: "delete", ref: "tally" }, sam.email, "agent");
    await b.call({ op: "delete", ref: "tides" }, sam.email, "agent");
    const refused = await a.call({ op: "empty" }, sam.email, "person");
    expect(refused).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    expect(!refused.ok && refused.reason).toMatch(/^1 purged; tally were not, because a refresh job/);
    const rows = (q: string) => w.personHarness(sam.email)?.rows(q) ?? [];
    expect(rows("SELECT a.slug FROM artifact_versions v JOIN artifacts a ON a.id = v.artifact").map((r) => r.slug)).toEqual(["tally"]);
    expect(rows("SELECT job FROM artifact_schedules").map((r) => r.job)).toEqual(["tally-job"]);
    expect(await a.call({ op: "status", ref: "tally" }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_DELETED" });
    // A job already gone counts as removed.
    a.jobs = { disable: async () => ({ ok: true }), remove: async () => ({ ok: false, code: "JOB_UNKNOWN" }) };
    expect(await a.call({ op: "empty" }, sam.email, "person")).toEqual({ ok: true, purged: 1 });
    expect(await a.call({ op: "status", ref: "tally" }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_PURGED" });
    expect(rows("SELECT COUNT(*) AS n FROM artifact_schedules")[0]?.n).toBe(0);
  });

  it("refuses a delete while the build runs, and leaves nothing in the trash after 30 days to bring back", async () => {
    const { w, a, b, chatId } = await world();
    await b.call({ op: "create", name: "Draft", kind: "web_static", request: "p4 test: a draft", chatId }, sam.email, "agent");
    expect(await b.call({ op: "delete", ref: "draft" }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_BUILDING" });
    expect(a.get("draft")).toBeDefined();
    await b.call({ op: "delete", ref: "tides" }, sam.email, "agent");
    w.clock.now += TRASH_MS;
    expect(await b.call({ op: "untrash", ref: "tides" }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_PURGED" });
    expect(await a.call({ op: "list" }, sam.email, "agent")).not.toHaveProperty("trash");
  });
});

describe("[P4 B-P4-18] the purge", () => {
  const rows = (w: ReturnType<typeof authorityWorld>, q: string) => (w.personHarness(sam.email)?.rows(q) ?? []) as Array<Record<string, unknown>>;

  it("leaves no name or slug in the tombstone or the chat's card and notice, and the old address still says purged", async () => {
    const { w, a, b, chatId } = await world();
    w.buildPort.builder = async () => ({ status: "verified", bytes: page("Secret"), mediaType: "text/html" });
    await b.call({ op: "create", name: "Harbour walk p4canary", kind: "web_static", request: "p4 test: a page", chatId }, sam.email, "agent");
    await b.step(w.buildPort.armed.at(-1) as string);
    const chat = w.chats.harness(chatId);
    await chat.instance.settled();
    const id = String(rows(w, "SELECT id FROM artifacts WHERE slug = 'harbour-walk-p4canary'")[0]?.id);
    expect(JSON.stringify(chat.rows("SELECT card FROM links"))).toContain("p4canary");
    await b.call({ op: "delete", ref: "harbour-walk-p4canary" }, sam.email, "agent");
    expect(await a.call({ op: "empty" }, sam.email, "person")).toEqual({ ok: true, purged: 1 });
    expect(JSON.stringify(rows(w, "SELECT * FROM artifacts"))).not.toMatch(/p4canary/i);
    for (const t of ["links", "notices", "messages", "chat_meta"]) expect(JSON.stringify(chat.rows(`SELECT * FROM ${t}`))).not.toMatch(/p4canary/i);
    // The card stays, pointing at the artifact's id, and says a deleted artifact.
    expect(chat.rows("SELECT card FROM links").map((r) => JSON.parse(String(r.card)))).toEqual([expect.objectContaining({ title: "An artifact since deleted", href: `/library/artifacts/${id}` })]);
    for (const ref of ["harbour-walk-p4canary", id]) expect(await a.call({ op: "status", ref }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_PURGED" });
    expect(await a.call({ op: "status", ref: "harbour-run-p4canary" }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_NOT_FOUND" });
  });

  it("keeps the artifact whole, its refresh jobs with it, while its chat cannot be cleared", async () => {
    const { w, a, b, chatId } = await world();
    w.buildPort.builder = async () => ({ status: "verified", bytes: page("Draft"), mediaType: "text/html", app: TALLY });
    await b.call({ op: "create", name: "Draft", kind: "web_fullstack", request: "p4 test: a draft", chatId }, sam.email, "agent");
    await b.step(w.buildPort.armed.at(-1) as string);
    await a.call({ op: "schedule", ref: "draft", job: "draft-job" }, sam.email, "agent");
    await b.call({ op: "delete", ref: "draft" }, sam.email, "agent");
    const removed: string[] = [];
    a.jobs = { disable: async () => ({ ok: true }), remove: async (id) => (removed.push(id), { ok: true }) };
    a.forget = async () => { throw new Error("chat down"); };
    expect(await a.call({ op: "empty" }, sam.email, "person")).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    expect(removed).toEqual([]);
    expect(await a.call({ op: "untrash", ref: "draft" }, sam.email, "person")).toMatchObject({ ok: true, trash: { schedules: ["draft-job"] } });
  });

  it("purges nothing while a build's end is still on its way to its chat, then purges it once it lands", async () => {
    const { w, a, b, chatId } = await world();
    w.buildPort.builder = async () => ({ status: "verified", bytes: page("Draft"), mediaType: "text/html" });
    await b.call({ op: "create", name: "Draft", kind: "web_static", request: "p4 test: a draft", chatId }, sam.email, "agent");
    w.buildPort.unreachable = 1;
    await b.step(w.buildPort.armed.at(-1) as string);
    await b.call({ op: "delete", ref: "draft" }, sam.email, "agent");
    expect(await a.call({ op: "empty" }, sam.email, "person")).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    await b.step(w.buildPort.armed.at(-1) as string);
    expect(await a.call({ op: "empty" }, sam.email, "person")).toEqual({ ok: true, purged: 1 });
    expect(JSON.stringify(w.chats.harness(chatId).rows("SELECT * FROM notices"))).not.toContain("Draft");
  });

  it("brings nothing back that an empty took hold of while the untrash ended its link, and removes refresh jobs at offboarding", async () => {
    const { w, a, b } = await world();
    await a.call({ op: "schedule", ref: "tally", job: "tally-job" }, sam.email, "agent");
    await b.call({ op: "delete", ref: "tally" }, sam.email, "agent");
    let release: () => void = () => {};
    const held = new Promise<void>((r) => {
      release = r;
    });
    const shares = a.shares as NonNullable<typeof a.shares>;
    const end = shares.endArtifactShares.bind(shares);
    shares.endArtifactShares = async (id) => (await held, end(id));
    const untrashing = b.call({ op: "untrash", ref: "tally" }, sam.email, "person");
    shares.endArtifactShares = end;
    expect(await a.call({ op: "empty" }, sam.email, "person")).toEqual({ ok: true, purged: 1 });
    release();
    expect(await untrashing).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    expect(rows(w, "SELECT purged_at FROM artifacts WHERE purged_at IS NOT NULL")).toHaveLength(1);
    // Offboarding removes each refresh job before the record goes.
    const more = a.create({ name: "Tally two", kind: "web_fullstack" });
    if (!("id" in more)) throw new Error(more.code);
    await a.saveVersion(more.id, { request: "p4 test: another tally", build: "b9", verifiedAt: w.clock.now, bytes: page("Tally two"), mediaType: "text/html", app: TALLY }, "agent");
    expect(await a.call({ op: "schedule", ref: "tally-two", job: "tides-job" }, sam.email, "agent")).toMatchObject({ ok: true });
    const removed: string[] = [];
    a.jobs = { disable: async () => ({ ok: true }), remove: async (id) => (removed.push(id), { ok: true }) };
    await a.purgeAll();
    expect(removed).toEqual(["tides-job"]);
  });

  it("holds an artifact it is purging, so a restore asked meanwhile is refused and nothing comes back half gone", async () => {
    const { a, b } = await world();
    await a.call({ op: "schedule", ref: "tally", job: "tally-job" }, sam.email, "agent");
    await b.call({ op: "delete", ref: "tally" }, sam.email, "agent");
    let release: () => void = () => {};
    const held = new Promise<void>((r) => {
      release = r;
    });
    a.jobs = { disable: async () => ({ ok: true }), remove: async () => held.then(() => ({ ok: true })) };
    const emptying = a.call({ op: "empty" }, sam.email, "person");
    expect(await b.call({ op: "untrash", ref: "tally" }, sam.email, "person")).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    // A second empty meanwhile does not report the first one's artifact as done: it names it as not purged by it.
    expect(await a.call({ op: "empty" }, sam.email, "person")).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE", reason: expect.stringContaining("0 purged; tally were not") });
    release();
    expect(await emptying).toEqual({ ok: true, purged: 1 });
    expect(await b.call({ op: "untrash", ref: "tally" }, sam.email, "person")).toMatchObject({ ok: false, code: "ARTIFACT_PURGED" });
    expect(a.get("tally")).toBeUndefined();
    // A new artifact of the same name gets another address: the old one still says it was purged, never opens the new.
    expect(a.create({ name: "Tally", kind: "web_fullstack" })).toMatchObject({ slug: "tally-2" });
    expect(await a.call({ op: "status", ref: "tally" }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_PURGED" });
  });

  it("deletes a purged version's bytes still listed when the person is offboarded, before the list goes", async () => {
    const { w, a, b } = await world();
    await b.call({ op: "delete", ref: "tides" }, sam.email, "agent");
    const bucket = (a as unknown as { bucket: { delete: (k: string) => Promise<void> } }).bucket;
    const del = bucket.delete;
    bucket.delete = async () => {
      throw new Error("r2 down");
    };
    expect(await a.call({ op: "empty" }, sam.email, "person")).toEqual({ ok: true, purged: 1 });
    const listed = rows(w, "SELECT key FROM artifact_purge_keys").map((k) => String(k.key));
    expect(listed.filter((k) => w.r2.objects.has(k)).length).toBeGreaterThan(0);
    // Still down, offboarding fails rather than clearing the only list of those bytes.
    await expect(a.purgeAll()).rejects.toThrow("r2 down");
    expect(rows(w, "SELECT key FROM artifact_purge_keys")).toHaveLength(listed.length);
    bucket.delete = del;
    await a.purgeAll();
    expect(listed.some((k) => w.r2.objects.has(k))).toBe(false);
    expect(rows(w, "SELECT key FROM artifact_purge_keys")).toEqual([]);
  });

  it("clears the chat before the refresh jobs, each schedule with its job, and the trash route says what stayed", async () => {
    const { w, a, b, chatId } = await world();
    w.buildPort.builder = async () => ({ status: "verified", bytes: page("Count"), mediaType: "text/html", app: TALLY });
    await b.call({ op: "create", name: "Counter", kind: "web_fullstack", request: "p4 test: a counter", chatId }, sam.email, "agent");
    await b.step(w.buildPort.armed.at(-1) as string);
    for (const job of ["job-one", "job-two"]) await a.call({ op: "schedule", ref: "counter", job }, sam.email, "agent");
    await b.call({ op: "delete", ref: "counter" }, sam.email, "agent");
    const forgot: string[] = [];
    const forget = a.forget;
    a.forget = async (...x) => {
      forgot.push(x[1]);
      return forget ? forget(...x) : { ok: true };
    };
    a.jobs = { disable: async () => ({ ok: true }), remove: async (id) => (id === "job-two" ? { ok: false, code: "JOB_UNAVAILABLE" } : { ok: true }) };
    expect(await a.call({ op: "empty" }, sam.email, "person")).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    // The chat was cleared first; the job that went took its schedule row, and the one that would not go kept it.
    expect(rows(w, "SELECT job FROM artifact_schedules")).toEqual([{ job: "job-two" }]);
    expect(forgot).toHaveLength(1);
    expect(JSON.stringify(w.chats.harness(chatId).rows("SELECT card FROM links"))).not.toContain("Counter");
    // The one trash lists the artifact it would purge beside the files, and emptying it says an artifact stayed.
    expect((await w.http(sam.email, "GET", "/app/trash")).body).toMatchObject({ ok: true, artifacts: [expect.objectContaining({ slug: "counter" })] });
    const r = await w.http(sam.email, "POST", "/app/trash/empty", {});
    expect(r.body).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    a.jobs = { disable: async () => ({ ok: true }), remove: async () => ({ ok: true }) };
    expect(await a.call({ op: "empty" }, sam.email, "person")).toEqual({ ok: true, purged: 1 });
    // Each empty cleared the chat again before its jobs: the first, the trash route's, and this one.
    expect(forgot).toHaveLength(3);
    expect(rows(w, "SELECT job FROM artifact_schedules")).toEqual([]);
  });

  it("empties only what the trash shows, and an R2 failure leaves its keys for the next sweep and never fails the call", async () => {
    const { w, a, b } = await world();
    const errors: string[] = [];
    vi.spyOn(console, "error").mockImplementation((...x: unknown[]) => void errors.push(x.map(String).join(" ")));
    await a.call({ op: "schedule", ref: "tally", job: "tally-job" }, sam.email, "agent");
    a.jobs = { disable: async () => ({ ok: true }), remove: async () => ({ ok: false, code: "JOB_UNAVAILABLE" }) };
    await b.call({ op: "delete", ref: "tally" }, sam.email, "agent");
    w.clock.now += TRASH_MS;
    await b.call({ op: "delete", ref: "tides" }, sam.email, "agent");
    // The tally's time ran out but its job would not go: the trash no longer shows it, so emptying it leaves it alone.
    expect(await a.call({ op: "empty" }, sam.email, "person")).toEqual({ ok: true, purged: 1 });
    expect(errors.join("\n")).toContain('"event":"artifacts.sweep_left"');
    // Its time ended, so nothing promises a restore date already past.
    const gone = await a.call({ op: "status", ref: "tally" }, sam.email, "agent");
    expect(gone).toMatchObject({ ok: false, code: "ARTIFACT_PURGED" });
    expect(!gone.ok && gone.reason).not.toMatch(/until/);
    // Its content is still there, so it does not claim to be gone: it says its removal is not finished.
    expect(!gone.ok && gone.reason).toMatch(/not finished yet/);
    expect(await a.call({ op: "untrash", ref: "tally" }, sam.email, "person")).toMatchObject({ ok: false, code: "ARTIFACT_PURGED" });
    // With R2 down, the sweep still ends the record at once and lists the keys it could not delete; the call answers.
    a.jobs = { disable: async () => ({ ok: true }), remove: async () => ({ ok: true }) };
    const bucket = (a as unknown as { bucket: { delete: (k: string) => Promise<void> } }).bucket;
    const del = bucket.delete;
    bucket.delete = async () => {
      throw new Error("r2 down");
    };
    expect(await a.call({ op: "list" }, sam.email, "agent")).toMatchObject({ ok: true });
    expect(rows(w, "SELECT COUNT(*) AS n FROM artifact_versions")[0]?.n).toBe(0);
    expect(await a.call({ op: "status", ref: "tally" }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_PURGED", reason: "it was deleted, and the trash no longer holds it" });
    const listed = rows(w, "SELECT key FROM artifact_purge_keys").map((k) => String(k.key));
    // Each version's bytes are still in R2 and listed (its preview's key is listed too, though none was made).
    expect(listed.filter((k) => w.r2.objects.has(k))).toHaveLength(1);
    bucket.delete = del;
    await a.call({ op: "list" }, sam.email, "agent");
    expect(rows(w, "SELECT key FROM artifact_purge_keys")).toEqual([]);
    expect(listed.some((k) => w.r2.objects.has(k))).toBe(false);
    vi.restoreAllMocks();
  });
});
