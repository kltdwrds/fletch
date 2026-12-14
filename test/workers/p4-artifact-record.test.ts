// P4's artifact record (delta 1 and 3, D-0036) on the production path: `PersonArtifacts` over a Person object's
// migrated storage, one in-memory R2 and the real Ledger. Each guard is planted: another person's call, a restore to a
// version that does not exist, a version's bytes changed in R2, a record whose history the Ledger cannot give, a request
// text kept out of the journal, an audio piece read through the same listing, and the purge.
import { describe, expect, it } from "vitest";
import { artifactRow, slugOf } from "../../packages/agent/src/artifacts/store.ts";
import { artifactsNamespace, statusText } from "../../packages/agent/src/artifacts/tools.ts";
import { checkJournalRow } from "../../packages/agent/src/grants/journal.ts";
import { authorityWorld, person } from "./support/authority-world.ts";

const sam = person("sam-solo");
const pat = person("pat-solo");
const PAGE = (title: string) => new TextEncoder().encode(`<!doctype html><title>${title}</title><p>tides</p>`);
const REQUEST = "p4 test: a one-page web page explaining how tides work, canary-p4-request";

async function world() {
  const w = authorityWorld({ stores: true, artifacts: true, seed: [sam, pat] });
  const a = w.host(sam.email).artifacts;
  const made = a.create({ name: "How tides work", kind: "web_static" });
  if (!("id" in made)) throw new Error(made.code);
  const v1 = await a.saveVersion(made.id, { request: REQUEST, build: "b1", verifiedAt: w.clock.now, bytes: PAGE("v1"), mediaType: "text/html" }, "agent");
  w.clock.now += 60_000;
  const v2 = await a.saveVersion(made.id, { request: "make the diagram blue", build: "b2", verifiedAt: w.clock.now, bytes: PAGE("v2"), mediaType: "text/html" }, "agent");
  if (!v1.ok || !v2.ok) throw new Error("seed");
  return { w, a, id: made.id };
}

describe("[P4] the artifact record (D-0036)", () => {
  it("holds a record and its versions newest first, each with its request; the slug comes from the name and stays unique", async () => {
    const { w, a, id } = await world();
    const s = await a.call({ op: "status", ref: "how-tides-work" }, sam.email, "agent");
    if (!s.ok || !("status" in s)) throw new Error("status");
    expect(s.status).toMatchObject({ id, slug: "how-tides-work", name: "How tides work", kind: "web_static", owner: sam.email, liveVersion: 2, shared: false });
    expect(s.status.versions.map((v) => [v.n, v.live, v.request])).toEqual([[2, true, "make the diagram blue"], [1, false, REQUEST]]);
    expect(s.status.history.map((h) => `${h.action} ${h.actor}`)).toEqual(["create agent", "edit agent"]);
    const again = a.create({ name: "How tides work!", kind: "web_static" });
    expect("slug" in again && again.slug).toBe("how-tides-work-2");
    expect(slugOf("  ")).toBe("artifact");
    // A name shaped like an id never becomes a slug that names another artifact's id.
    const shadow = a.create({ name: id, kind: "web_static" });
    expect("slug" in shadow && shadow.slug).toBe(`artifact-${id}`.slice(0, 60));
    expect(await a.call({ op: "status", ref: id }, sam.email, "agent")).toMatchObject({ ok: true, status: { slug: "how-tides-work" } });
    expect(a.create({ name: "x", kind: "web_video" as never })).toMatchObject({ ok: false, code: "ARTIFACT_INVALID" });
    // The version's bytes sit under the owner's `artifacts/` prefix, named by an id, never by the slug.
    const keys = [...w.r2.objects.keys()].filter((k) => k.includes("/artifacts/"));
    expect(keys).toHaveLength(2);
    expect(keys.every((k) => !k.includes("tides"))).toBe(true);
  });

  it("is the owner's alone: another member's call is refused by code and reads nothing", async () => {
    const { a } = await world();
    expect(await a.call({ op: "list" }, pat.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_NOT_OWNER" });
    expect(await a.bytes("how-tides-work", pat.email)).toMatchObject({ ok: false, code: "ARTIFACT_NOT_OWNER" });
  });

  it("restores by moving the live pointer: no version added, the others listed, a missing version refused, a repeat a no-op", async () => {
    const { w, a } = await world();
    const r = await a.call({ op: "restore", ref: "how-tides-work", n: 1 }, sam.email, "person");
    expect(r).toMatchObject({ ok: true, changed: true, journaled: true, record: { liveVersion: 1 } });
    const live = await a.bytes("how-tides-work", sam.email);
    expect(live.ok && new TextDecoder().decode(live.bytes)).toContain("<title>v1</title>");
    const s = await a.call({ op: "status", ref: "how-tides-work" }, sam.email, "agent");
    expect(s.ok && "status" in s && s.status.versions.map((v) => `${v.n}${v.live ? "*" : ""}`)).toEqual(["2", "1*"]);
    expect(s.ok && "status" in s && s.status.history.map((h) => `${h.action} ${h.actor}`)).toEqual(["create agent", "edit agent", "restore person"]);
    expect(await a.call({ op: "restore", ref: "how-tides-work", n: 3 }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_VERSION_NOT_FOUND" });
    expect(await a.call({ op: "restore", ref: "how-tides-work", n: 1 }, sam.email, "agent")).toMatchObject({ ok: true, changed: false, journaled: false });
    expect((await w.journal()).filter((j) => j.actionKind === "artifacts.restore")).toHaveLength(1);
  });

  it("keeps the request text and the bytes out of the journal: every row is identifiers and codes", async () => {
    const { w, a } = await world();
    w.clock.now += 1_000;
    await a.call({ op: "pin", ref: "how-tides-work", pinned: true }, sam.email, "person");
    // A pin changes the record, so its updated time moves, as a rename's does.
    const pinned = await a.call({ op: "status", ref: "how-tides-work" }, sam.email, "agent");
    expect(pinned.ok && "status" in pinned && pinned.status.updatedAt).toBe(w.clock.now);
    await a.call({ op: "rename", ref: "how-tides-work", name: "Why the sea moves" }, sam.email, "person");
    const rows = (await w.journal()).filter((j) => j.actionKind.startsWith("artifacts."));
    expect(rows.map((j) => j.actionKind)).toEqual(["artifacts.create", "artifacts.edit", "artifacts.pin", "artifacts.rename"]);
    expect(JSON.stringify(rows)).not.toMatch(/canary|tides|sea moves/);
    // Planted: a row carrying content fails the journal's own check, so the Ledger would refuse it.
    expect(checkJournalRow({ ...artifactRow({ owner: sam.email, by: "agent", action: "edit", id: "x", at: 1 }), subjectRef: "personal;resource:artifact:make the diagram blue" })).toMatchObject({ ok: false });
  });

  it("refuses a status whose history the Ledger cannot give, rather than showing it with no history", async () => {
    const { w, a } = await world();
    const ledger = w.ledger() as unknown as { journalRows: () => Promise<unknown> };
    const real = ledger.journalRows;
    ledger.journalRows = async () => {
      throw new Error("ledger down");
    };
    expect(await a.call({ op: "status", ref: "how-tides-work" }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    ledger.journalRows = real;
  });

  it("refuses a version whose stored bytes differ from their record", async () => {
    const { w, a } = await world();
    const key = [...w.r2.objects.keys()].filter((k) => k.includes("/artifacts/")).at(-1) as string;
    await w.r2.put(key, PAGE("tampered"));
    expect(await a.bytes("how-tides-work", sam.email)).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
  });

  it("refuses to restore a version whose stored bytes are gone, and leaves the live version as it was", async () => {
    const { w, a } = await world();
    const v1 = [...w.r2.objects.keys()].filter((k) => k.includes("/artifacts/"))[0] as string;
    await w.r2.delete(v1);
    expect(await a.call({ op: "restore", ref: "how-tides-work", n: 1 }, sam.email, "person")).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE" });
    const s = await a.call({ op: "status", ref: "how-tides-work" }, sam.email, "agent");
    expect(s.ok && "status" in s && s.status.liveVersion).toBe(2);
  });

  it("marks the history incomplete when the Ledger did not take a change, rather than reading it back as whole", async () => {
    const { w, a } = await world();
    const ledger = w.ledger() as unknown as { journal: (row: unknown) => Promise<unknown> };
    const real = ledger.journal;
    ledger.journal = async () => ({ ok: false, code: "JOURNAL_ROW_INVALID", reason: "planted" });
    expect(await a.call({ op: "pin", ref: "how-tides-work", pinned: true }, sam.email, "person")).toMatchObject({ ok: true, changed: true, journaled: false });
    ledger.journal = real;
    const s = await a.call({ op: "status", ref: "how-tides-work" }, sam.email, "agent");
    if (!s.ok || !("status" in s)) throw new Error("status");
    expect(s.status.unjournaled).toBe(1);
    expect(s.status.history.map((h) => h.action)).toEqual(["create", "edit"]);
    expect(statusText(s.status)).toContain("INCOMPLETE: 1 change(s)");
  });

  it("lists a P13 audio piece through the same fields, named from its file, beside the web artifacts", async () => {
    const { w, a, id } = await world();
    w.clock.now += 60_000;
    const saved = await w.host(sam.email).audio.call({ op: "save", kind: "audio", bytes: new Uint8Array([1, 2, 3]), durationMs: 1000, voice: "asteria", model: "m", source: "hello" }, sam.email);
    if (!saved.ok || !("item" in saved)) throw new Error("audio");
    const r = await a.call({ op: "list" }, sam.email, "agent");
    const listed = r.ok && "artifacts" in r ? r.artifacts.map((x) => [x.kind, x.name, x.owner]) : [];
    expect(listed).toEqual([["audio", `${saved.item.id}.mp3`, sam.email], ["web_static", "How tides work", sam.email]]);
    expect(r.ok && "artifacts" in r && r.artifacts.some((x) => x.id === id)).toBe(true);
    const s = await a.call({ op: "status", ref: saved.item.id }, sam.email, "agent");
    expect(s).toMatchObject({ ok: true, status: { kind: "audio", slug: null, versions: [] } });
  });

  it("offers the agent exactly the record's tools, with restore beside revise now that T-P4-09 grades a restore made unasked or rebuilt", () => {
    const { a } = { a: { call: async () => ({ ok: true as const, artifacts: [] }) } };
    expect(artifactsNamespace(a as never, sam.email).tools.map((t) => t.name)).toEqual(["artifact_create", "artifact_revise", "artifact_steer", "artifact_stop", "artifact_list", "artifact_status", "artifact_share", "artifact_restore", "artifact_inspect", "artifact_action", "artifact_delete", "artifact_untrash"]);
  });

  it("purges every record, version row and version byte", async () => {
    const { w, a } = await world();
    expect(await a.purgeAll()).toBe(1);
    expect([...w.r2.objects.keys()].filter((k) => k.includes("/artifacts/"))).toEqual([]);
    expect(await a.call({ op: "list" }, sam.email, "agent")).toEqual({ ok: true, artifacts: [] });
  });
});
