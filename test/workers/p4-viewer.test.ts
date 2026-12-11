// P4's viewer routes (B-P4-05, B-P4-06, delta 4, 6, 10) on the production path: a verified build through `PersonBuilds`
// over a Person's migrated storage, then the app's `/app/artifacts/<slug>` routes as the person's own session reads
// them. Each guard is planted: the page is served sandboxed by its own header, another person reads nothing, a deploy
// with no browser leaves no preview, and a restore from the viewer moves the live pointer with no new version.

import { describe, expect, it } from "vitest";
import { framedForShot, PAGE_CSP, snapshotWith, underCsp } from "../../packages/agent/src/artifacts/builder.ts";
import type { BuildOutcome } from "../../packages/agent/src/artifacts/builds.ts";
import { authorityWorld, person } from "./support/authority-world.ts";

const sam = person("sam-solo");
const pat = person("pat-solo");
const page = (h: string): BuildOutcome => ({ status: "verified", bytes: new TextEncoder().encode(`<!doctype html><html><head></head><body><h1>${h}</h1></body></html>`), mediaType: "text/html" });
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

async function built(o: { snapshot?: boolean } = {}) {
  const w = authorityWorld({ stores: true, artifacts: true, seed: [sam, pat] });
  const { chatId } = (await w.host(sam.email).chats.open(w.clock.now)) as { chatId: string };
  const b = w.host(sam.email).builds;
  const shot: Uint8Array[] = [];
  if (o.snapshot)
    w.buildPort.snapshot = async (bytes) => {
      shot.push(bytes);
      return PNG;
    };
  w.buildPort.builder = async () => page("Tides one");
  await b.call({ op: "create", name: "How tides work", kind: "web_static", request: "p4 test: a page on tides", chatId }, sam.email, "agent");
  await b.step(w.buildPort.armed.at(-1) as string);
  return { w, b, chatId, shot };
}

describe("[P4] the viewer's routes (delta 4, 6, 10)", () => {
  it("serves the live page sandboxed by its own header, opaque-origin and off the network", async () => {
    const { w } = await built();
    const r = await w.http(sam.email, "GET", "/app/artifacts/how-tides-work/frame?v=1");
    expect(r.status).toBe(200);
    expect(r.body.html).toContain("<h1>Tides one</h1>");
    const csp = r.headers.get("content-security-policy") ?? "";
    expect(csp).toMatch(/^sandbox allow-scripts;/);
    expect(csp).not.toContain("allow-same-origin");
    expect(csp).toContain("default-src 'none'");
    // form-action does not fall back to default-src: a form the page submits is held by its own rule.
    expect(csp).toContain("form-action 'none'");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect((await w.http(sam.email, "GET", "/app/artifacts/how-tides-work")).body).toMatchObject({ ok: true, status: { slug: "how-tides-work", liveVersion: 1 } });
  });

  it("answers another person's session with nothing of Sam's", async () => {
    const { w } = await built({ snapshot: true });
    for (const path of ["/app/artifacts/how-tides-work", "/app/artifacts/how-tides-work/frame", "/app/artifacts/how-tides-work/preview"]) {
      const r = await w.http(pat.email, "GET", path);
      expect(r.status, path).toBe(404);
      expect(JSON.stringify(r.body)).not.toContain("Tides one");
    }
  });

  it("keeps a picture of the verified page for its card, and none where the deploy has no browser", async () => {
    const withShot = await built({ snapshot: true });
    expect(new TextDecoder().decode(withShot.shot[0])).toContain("Tides one");
    const r = await withShot.w.http(sam.email, "GET", "/app/artifacts/how-tides-work/preview");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/png");
    const none = await built();
    expect((await none.w.http(sam.email, "GET", "/app/artifacts/how-tides-work/preview")).body).toMatchObject({ ok: false, code: "ARTIFACT_VERSION_NOT_FOUND" });
  });

  it("puts the preview's CSP ahead of everything a page could run, with a <head> or none", () => {
    const enc = (h: string) => new TextEncoder().encode(h);
    for (const page of ["<!doctype html><script>fetch('https://x.test')</script><header>Tides</header>", "<!DOCTYPE html>\n<html><body><header>Tides</header><script>1</script></body></html>", "<script>fetch('https://x.test')</script><html><head></head><body></body></html>"]) {
      const out = underCsp(enc(page));
      for (const tag of ["<script", "<header"]) if (page.includes(tag)) expect(out.indexOf("Content-Security-Policy"), `${tag} in ${page}`).toBeLessThan(out.indexOf(tag));
      expect(out.replace(/^<!doctype html>\n?/i, ""), page).toMatch(/^<meta http-equiv="Content-Security-Policy"/);
    }
  });

  it("takes the preview with every network request refused, and goes without one that takes too long", async () => {
    const asked: Array<Record<string, unknown>> = [];
    const png = await snapshotWith({ quickAction: async (_n, o) => (asked.push(o), new Response(PNG)) })(new TextEncoder().encode("<p>Tides</p>"));
    expect(png).toEqual(PNG);
    const refused = (url: string) => ((asked[0]?.rejectRequestPattern ?? []) as string[]).some((p) => new RegExp(p.slice(1, -1)).test(url));
    for (const url of ["https://x.test/a.png", "http://x.test", "wss://x.test", "//x.test/a.js"]) expect(refused(url), url).toBe(true);
    for (const url of ["data:image/png;base64,AA==", "blob:null/1"]) expect(refused(url), url).toBe(false);
    expect(await snapshotWith({ quickAction: () => new Promise<Response>(() => {}) }, 10)(new TextEncoder().encode("<p>Tides</p>"))).toBeNull();
    // Drawn inside a frame sandboxed for scripts alone, the page under its CSP first.
    const html = String(asked[0]?.html);
    expect(html).toMatch(/<iframe sandbox="allow-scripts" srcdoc="/);
    const doc = /srcdoc="([^"]*)"/.exec(html)?.[1]?.replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    expect(doc).toBe(`<meta http-equiv="Content-Security-Policy" content="${PAGE_CSP}"><p>Tides</p>`);
  });

  it("keeps a verified version and its card when the preview could not be stored", async () => {
    const w = authorityWorld({ stores: true, artifacts: true, seed: [sam] });
    const { chatId } = (await w.host(sam.email).chats.open(w.clock.now)) as { chatId: string };
    const b = w.host(sam.email).builds;
    w.buildPort.snapshot = async () => PNG;
    w.host(sam.email).artifacts.savePreview = async () => {
      throw new Error("the bucket could not be reached");
    };
    w.buildPort.builder = async () => page("Tides one");
    await b.call({ op: "create", name: "How tides work", kind: "web_static", request: "p4 test: a page on tides", chatId }, sam.email, "agent");
    await b.step(w.buildPort.armed.at(-1) as string);
    expect(await b.call({ op: "status", ref: "how-tides-work" }, sam.email, "agent")).toMatchObject({ status: { liveVersion: 1, build: { state: "verified" } } });
    expect(w.chats.harness(chatId).instance.linksFor(sam.email)?.map((c) => c.href)).toEqual(["/library/artifacts/how-tides-work"]);
  });

  it("lists the records in the Library's read, and pins and renames one from its card menu as the person's change", async () => {
    const { w } = await built();
    const lib = (await w.http(sam.email, "GET", "/app/library")).body as { artifacts: { artifacts: Array<{ slug: string; name: string; kind: string; pinned: boolean }> } };
    expect(lib.artifacts.artifacts).toMatchObject([{ slug: "how-tides-work", name: "How tides work", kind: "web_static", pinned: false }]);
    expect((await w.http(sam.email, "POST", "/app/artifacts/how-tides-work/pin", { pinned: true })).body).toMatchObject({ ok: true, changed: true, record: { pinned: true } });
    expect((await w.http(sam.email, "POST", "/app/artifacts/how-tides-work/rename", { name: "Why the sea moves" })).body).toMatchObject({ ok: true, record: { name: "Why the sea moves", slug: "how-tides-work" } });
    const s = (await w.http(sam.email, "GET", "/app/artifacts/how-tides-work")).body as { status: { history: Array<{ action: string; actor: string }> } };
    expect(s.status.history.slice(-2)).toMatchObject([{ action: "pin", actor: "person" }, { action: "rename", actor: "person" }]);
    expect((await w.http(pat.email, "POST", "/app/artifacts/how-tides-work/pin", { pinned: false })).status).toBe(404);
    expect(((await w.http(pat.email, "GET", "/app/library")).body as typeof lib).artifacts.artifacts).toEqual([]);
  });

  it("restores an older version from the viewer: the frame shows it and no version is added", async () => {
    const { w, b, chatId } = await built();
    w.buildPort.builder = async () => page("Tides two");
    await b.call({ op: "revise", ref: "how-tides-work", request: "p4 test: make it green", chatId }, sam.email, "agent");
    await b.step(w.buildPort.armed.at(-1) as string);
    expect((await w.http(sam.email, "GET", "/app/artifacts/how-tides-work/frame")).body.html).toContain("Tides two");
    expect((await w.http(sam.email, "POST", "/app/artifacts/how-tides-work/restore", { n: 1 })).body).toMatchObject({ ok: true, changed: true, record: { liveVersion: 1 } });
    expect((await w.http(sam.email, "GET", "/app/artifacts/how-tides-work/frame")).body.html).toContain("Tides one");
    const s = (await w.http(sam.email, "GET", "/app/artifacts/how-tides-work")).body as { status: { versions: unknown[]; history: Array<{ action: string; actor: string }> } };
    expect(s.status.versions).toHaveLength(2);
    expect(s.status.history.at(-1)).toMatchObject({ action: "restore", actor: "person" });
    expect((await w.http(pat.email, "POST", "/app/artifacts/how-tides-work/restore", { n: 2 })).status).toBe(404);
    expect((await w.http(sam.email, "POST", "/app/artifacts/how-tides-work/restore", { n: 9 })).body).toMatchObject({ ok: false, code: "ARTIFACT_VERSION_NOT_FOUND" });
  });
});
