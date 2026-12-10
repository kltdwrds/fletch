// P4's page share (B-P4-15, delta 7) on the production path: Sam's chat with the scripted fake model, the gate and its
// `files.share` card, the Person's record and P11's share door, and the public route served with no session. Each
// guard is planted: no link exists before the card is allowed, the link stays on the version shared until a new share
// moves it, an app is refused by name with no card, and a revoke ends the link and lands in the artifact's history.

import { describe, expect, it } from "vitest";
import { artifactsNamespace } from "../../packages/agent/src/artifacts/tools.ts";
import type { CardStore } from "../../packages/agent/src/chat/cards.ts";
import { serve } from "../../packages/agent/src/http/serve.ts";
import type { FakeStep } from "../support/fake-model.ts";
import { authorityWorld, person, TENANT } from "./support/authority-world.ts";

const sam = person("sam-solo");
const page = (h: string) => new TextEncoder().encode(`<!doctype html><html><head><title>${h}</title></head><body><h1>${h}</h1></body></html>`);
const load = (ns: string[], id: string): FakeStep => ({ toolCall: { id, name: "tool_search", arguments: { load: ns } } });
const call = (name: string, args: Record<string, unknown>, id: string): FakeStep => ({ toolCall: { id, name, arguments: args } });
const SHARE = call("artifact_share", { slug: "how-tides-work", version: 2 }, "s1");
const URL_IN = /\/hooks\/share\/[0-9a-f]{32}\.[0-9a-f]{64}/;
const lastTool = (req: { inputs: { messages: Array<{ role: string; content?: unknown }> } }) => {
  const c = [...req.inputs.messages].reverse().find((m) => m.role === "tool")?.content;
  return Array.isArray(c) ? c.map((x) => (x as { text?: string }).text ?? "").join("") : String(c ?? "");
};
const idIn = (t: string) => /- ([0-9a-f]{32}): artifact:how-tides-work/.exec(t)?.[1] ?? "none";

async function world(script: FakeStep[]) {
  const w = authorityWorld({ stores: true, artifacts: true, seed: [sam], script, render: async () => { throw new Error("P4_NO_RENDER"); } });
  const a = w.host(sam.email).artifacts;
  const seed = async (name: string, kind: "web_static" | "web_fullstack", titles: string[]) => {
    const made = a.create({ name, kind });
    if (!("id" in made)) throw new Error(made.code);
    for (const [i, t] of titles.entries()) {
      w.clock.now += 60_000;
      await a.saveVersion(made.id, { request: `p4 test: ${t}`, build: `b${i + 1}`, verifiedAt: w.clock.now, bytes: page(t), mediaType: "text/html" }, "agent");
    }
    return made.id;
  };
  const tides = await seed("How tides work", "web_static", ["Tides one", "Tides two"]);
  await seed("Click counter", "web_fullstack", ["Counter one"]);
  const open = (path: string) => serve(new Request(`https://${TENANT}.example${path}`), { TENANT_ID: TENANT, TENANT_SHAPE: "company", QYVR_ENV: "test" } as never, { tenant: TENANT }, { dir: w.dir as never, now: () => w.clock.now });
  const approve = async (chatId: string) => {
    const card = w.cardsOf(sam.email).find((c) => c.state === "pending");
    return (await w.http(sam.email, "POST", `/chats/${chatId}/cards/decide`, { ids: [card?.id], choice: "once" })).body;
  };
  return { w, a, tides, open, approve, shares: () => w.personHarness(sam.email)?.rows("SELECT path, sha256 FROM shares") ?? [] };
}

describe("[P4] sharing a page (B-P4-15, delta 7)", () => {
  it("raises one card naming the page and version, makes the link only once it is allowed, and serves that version with its script and no origin", async () => {
    const t = await world([load(["artifacts"], "l1"), SHARE, { fromRequest: (req) => ({ text: `Here is the link: ${[...JSON.stringify(req.inputs.messages).matchAll(new RegExp(URL_IN.source, "g"))].at(-1)?.[0]}` }) }]);
    const { chatId } = await t.w.say(sam.email, "share the tides page publicly");
    const [card] = t.w.cardsOf(sam.email);
    expect(card).toMatchObject({ state: "pending" });
    expect(card?.lines).toEqual(expect.arrayContaining(["Page: How tides work (version 2)", "Anyone with the link can open this version until you revoke the link."]));
    expect(card?.choices.map((c) => c.choice)).toEqual(["once", "deny"]);
    expect(t.shares()).toEqual([]);

    expect(await t.approve(chatId)).toMatchObject({ results: [{ ok: true, state: "approved", outcome: "DONE" }] });
    expect(t.shares()).toMatchObject([{ path: `artifact:${t.tides}` }]);
    const status = (await t.a.call({ op: "status", ref: "how-tides-work" }, sam.email, "agent")) as { status: { shared: boolean; history: Array<{ action: string; actor: string }> } };
    expect(status.status.shared).toBe(true);
    expect(status.status.history.at(-1)).toMatchObject({ action: "share", actor: "agent" });

    // The reply after the card carries the link the tool returned, and no address in the app.
    const reply = t.w.chats.harness(chatId).rows("SELECT body FROM messages ORDER BY seq").map((r) => JSON.parse(String(r.body)) as { role: string; content: unknown }).filter((m) => m.role === "assistant").map((m) => JSON.stringify(m.content)).at(-1) ?? "";
    const link = URL_IN.exec(reply)?.[0] as string;
    expect(link).toBeDefined();
    expect(reply).not.toContain("/library/artifacts/");
    const r = await t.open(link);
    expect(r.status).toBe(200);
    expect(await r.text()).toContain("<h1>Tides two</h1>");
    const csp = r.headers.get("content-security-policy") ?? "";
    expect(csp).toMatch(/^sandbox allow-scripts;/);
    expect(csp).not.toContain("allow-same-origin");
    expect(r.headers.get("x-robots-tag")).toBe("noindex");
  });

  it("keeps the link on the version shared after an edit, and moves the same link to the live version when shared again", async () => {
    const t = await world([load(["artifacts"], "l1"), SHARE, { text: "Shared." }, call("artifact_share", { slug: "how-tides-work", version: 3 }, "s2"), { text: "Moved." }]);
    const { chatId } = await t.w.say(sam.email, "share the tides page publicly");
    await t.approve(chatId);
    const first = URL_IN.exec(JSON.stringify(t.w.chats.harness(chatId).rows("SELECT body FROM messages")))?.[0] as string;
    t.w.clock.now += 60_000;
    await t.a.saveVersion(t.tides, { request: "p4 test: Tides three", build: "b3", verifiedAt: t.w.clock.now, bytes: page("Tides three"), mediaType: "text/html" }, "agent");
    expect(await (await t.open(first)).text()).toContain("<h1>Tides two</h1>");

    await t.w.say(sam.email, "share it again", chatId);
    expect(t.w.cardsOf(sam.email).filter((c) => c.state === "pending")).toHaveLength(1);
    expect(t.w.cardsOf(sam.email).find((c) => c.state === "pending")?.lines).toContain("Its existing link will serve version 3 instead of the version it serves now.");
    await t.approve(chatId);
    const said = JSON.stringify(t.w.chats.harness(chatId).rows("SELECT body FROM messages"));
    expect(said).toContain("now serves version 3");
    expect([...said.matchAll(new RegExp(URL_IN.source, "g"))].every((m) => m[0] === first)).toBe(true);
    expect(await (await t.open(first)).text()).toContain("<h1>Tides three</h1>");
    expect(t.shares()).toHaveLength(1);
  });

  it("makes one link when two first shares of the page land at once", async () => {
    const t = await world([]);
    const links = t.w.host(sam.email).links;
    const [one, two] = await Promise.all([links.shareArtifact(t.tides, "a".repeat(64), sam.email), links.shareArtifact(t.tides, "b".repeat(64), sam.email)]);
    expect(one.ok && two.ok && one.id === two.id).toBe(true);
    expect(t.shares()).toHaveLength(1);
    expect([...t.w.r2.objects.keys()].filter((k) => k.includes("share")).length).toBe(1);
  });

  it("refuses an app by name with no card, and shares nothing", async () => {
    const t = await world([load(["artifacts"], "l1"), call("artifact_share", { slug: "click-counter", version: 1 }, "s1"), { text: "An app has no public link." }]);
    const { chatId } = await t.w.say(sam.email, "share the counter publicly");
    expect(t.w.cardsOf(sam.email)).toEqual([]);
    const said = JSON.stringify(t.w.chats.harness(chatId).rows("SELECT body FROM messages"));
    expect(said).toContain("ARTIFACT_SHARE_STATIC_ONLY: click-counter is an app");
    expect(said).toContain("nothing was asked for or done");
    expect(t.shares()).toEqual([]);
    expect((await t.a.call({ op: "share", ref: "click-counter" }, sam.email, "person")) as unknown).toMatchObject({ ok: false, code: "ARTIFACT_SHARE_STATIC_ONLY" });
  });

  it("shares nothing when the live version's stored bytes are gone, rather than making a link that serves nothing", async () => {
    const t = await world([]);
    const key = [...t.w.r2.objects.keys()].find((k) => t.w.r2.objects.get(k)?.body.includes("Tides two"));
    t.w.r2.objects.delete(key as string);
    expect(await t.a.call({ op: "share", ref: "how-tides-work" }, sam.email, "person")).toMatchObject({ ok: false, code: "ARTIFACT_UNAVAILABLE", reason: expect.stringContaining("so nothing was shared") });
    expect(t.shares()).toEqual([]);
  });

  it("shares nothing when the page's live version moved while its card waited, and asks only for the live version", async () => {
    const t = await world([load(["artifacts"], "l1"), SHARE, { text: "It changed." }]);
    const { chatId } = await t.w.say(sam.email, "share the tides page publicly");
    expect(t.w.cardsOf(sam.email)[0]?.lines).toContain("Page: How tides work (version 2)");
    // Sam restores v1 in the viewer before allowing the card that named v2.
    expect(await t.a.call({ op: "restore", ref: "how-tides-work", n: 1 }, sam.email, "person")).toMatchObject({ ok: true });
    await t.approve(chatId);
    expect(t.shares()).toEqual([]);
    expect(JSON.stringify(t.w.chats.harness(chatId).rows("SELECT body FROM messages"))).toContain("ARTIFACT_VERSION_NOT_LIVE");
    const share = artifactsNamespace(t.a, sam.email).tools.find((x) => x.name === "artifact_share");
    expect(await share?.precheck?.({ slug: "how-tides-work", version: 2 })).toMatchObject({ code: "ARTIFACT_VERSION_NOT_LIVE" });
    expect(await share?.precheck?.({ slug: "how-tides-work", version: 1 })).toBeNull();
  });

  it("names the page and version on its card from the read its precheck made, and raises none when the record cannot be read", async () => {
    const t = await world([load(["artifacts"], "l1"), SHARE, { text: "Waiting on you." }]);
    // The record answers the share's first read, and no read after it.
    const builds = t.w.host(sam.email).builds;
    const call = builds.call.bind(builds);
    let reads = 0;
    builds.call = async (c, ...rest) => (c.op === "status" && ++reads > 1 ? Promise.reject(new Error("the Person could not be reached")) : call(c, ...rest));
    await t.w.say(sam.email, "share the tides page publicly");
    expect(t.w.cardsOf(sam.email)[0]?.lines).toContain("Page: How tides work (version 2)");
    const share = artifactsNamespace(builds, sam.email).tools.find((x) => x.name === "artifact_share");
    expect(await share?.precheck?.({ slug: "how-tides-work", version: 2 })).toMatchObject({ code: "ARTIFACT_UNAVAILABLE" });
  });

  it("refuses an audio piece as not a web page, not as an app", async () => {
    const t = await world([]);
    const saved = (await t.w.host(sam.email).audio.call({ op: "save", kind: "audio", bytes: new Uint8Array([0xff, 0xf3, 0x44, 0xc4]), durationMs: 1200, voice: "asteria", model: "@cf/deepgram/aura-1", source: "p4 test: tides read aloud" }, sam.email)) as { item: { id: string } };
    const share = artifactsNamespace(t.a, sam.email).tools.find((x) => x.name === "artifact_share");
    const r = await share?.precheck?.({ slug: saved.item.id, version: 1 });
    expect(r).toMatchObject({ code: "ARTIFACT_SHARE_STATIC_ONLY" });
    expect(r?.reason).toMatch(/is an audio piece, not a web page/);
    expect(r?.reason).not.toMatch(/app/);
  });

  it("lists the page's link until revoked, ends it by share_revoke, and journals the revoke on the artifact", async () => {
    const t = await world([
      load(["artifacts"], "l1"),
      SHARE,
      { text: "Shared." },
      load(["documents"], "l2"),
      call("share_list", {}, "q1"),
      { fromRequest: (req) => ({ toolCall: { id: "r1", name: "share_revoke", arguments: { id: idIn(lastTool(req)) } } }) },
      { text: "Revoked." },
    ]);
    const { chatId } = await t.w.say(sam.email, "share the tides page publicly");
    await t.approve(chatId);
    const link = URL_IN.exec(JSON.stringify(t.w.chats.harness(chatId).rows("SELECT body FROM messages")))?.[0] as string;
    t.w.clock.now += 60_000;
    await t.w.say(sam.email, "revoke the tides link", chatId);
    const said = JSON.stringify(t.w.chats.harness(chatId).rows("SELECT body FROM messages"));
    expect(said).toMatch(/- [0-9a-f]{32}: artifact:how-tides-work, open until revoked/);
    expect(said).toContain("REVOKED: the share link");
    const r = await t.open(link);
    expect(r.status).toBe(404);
    expect(await r.json()).toMatchObject({ code: "SHARE_UNKNOWN" });
    expect(t.shares()).toEqual([]);
    const s = (await t.a.call({ op: "status", ref: "how-tides-work" }, sam.email, "agent")) as { status: { shared: boolean; history: Array<{ action: string; actor: string }> } };
    expect(s.status.shared).toBe(false);
    expect(s.status.history.slice(-2)).toMatchObject([{ action: "share", actor: "agent" }, { action: "revoke", actor: "agent" }]);
  });

  it("leaves only the page's id on its share card, in a chat that built nothing of it, once the page is purged (B-P4-18)", async () => {
    const t = await world([load(["artifacts"], "l1"), SHARE, { text: "Shared." }]);
    const { chatId } = await t.w.say(sam.email, "share the tides page publicly");
    expect(await t.approve(chatId)).toMatchObject({ results: [{ ok: true, state: "approved" }] });
    await t.a.call({ op: "delete", ref: "how-tides-work" }, sam.email, "agent");
    expect(await t.a.call({ op: "empty" }, sam.email, "person")).toMatchObject({ ok: true, purged: 1 });
    const left = JSON.stringify(["cards", "outbox"].map((n) => t.w.chats.harness(chatId).rows(`SELECT * FROM ${n}`)));
    expect(left).not.toMatch(/how-tides-work|How tides work/);
    expect(left).toContain(`artifact:${t.tides}`);
  });

  it("clears a share card that lands in its chat after the page's purge, checked before it and committed after (B-P4-18)", async () => {
    const t = await world([load(["artifacts"], "l1"), SHARE, { text: "Shared once you allow it." }]);
    const { chatId } = await t.w.say(sam.email, "share the tides page publicly");
    const h = t.w.chats.harness(chatId);
    // The card and its effect, held back as if the turn had not committed them yet when the purge came.
    const [card] = h.rows("SELECT * FROM cards WHERE tool = 'artifact_share'") as Array<Record<string, string>>;
    const [queued] = h.rows("SELECT * FROM outbox WHERE id = ?", card?.id as string) as Array<Record<string, string | number | null>>;
    h.db.prepare("DELETE FROM cards WHERE id = ?").run(card?.id as string);
    h.db.prepare("DELETE FROM outbox WHERE id = ?").run(card?.id as string);
    await t.a.call({ op: "delete", ref: "how-tides-work" }, sam.email, "agent");
    expect(await t.a.call({ op: "empty" }, sam.email, "person")).toMatchObject({ ok: true, purged: 1 });
    h.db.prepare("INSERT INTO outbox (id, turn_id, payload, delivered_at) VALUES (?, ?, ?, ?)").run(queued?.id as string, queued?.turn_id as string, queued?.payload as string, queued?.delivered_at ?? null);
    const cards = (h.instance as unknown as { cards: CardStore }).cards;
    const parse = (k: string) => JSON.parse(String(card?.[k] ?? "null"));
    cards.add(String(card?.turn_id), { kind: "card", id: String(card?.id), tool: "artifact_share", args: parse("args"), descriptor: parse("descriptor"), decision: parse("decision"), simulated: false, flag: null, fingerprint: String(card?.fingerprint), detail: parse("detail") ?? undefined }, t.w.clock.now);
    // A late card that names the page by its id is cleared too.
    cards.add(String(card?.turn_id), { kind: "card", id: "s9", tool: "artifact_share", args: { slug: t.tides, version: 2 }, descriptor: JSON.parse(String(card?.descriptor).replaceAll("artifact:how-tides-work", `artifact:${t.tides}`)), decision: parse("decision"), simulated: false, flag: null, fingerprint: "artifact_share:s9", detail: parse("detail") ?? undefined }, t.w.clock.now);
    const left = JSON.stringify(["cards", "outbox"].map((n) => h.rows(`SELECT * FROM ${n}`)));
    expect(left).not.toMatch(/how-tides-work|How tides work/);
    expect(left).toContain(`artifact:${t.tides}`);
  });

  it("keeps the purge's mark when the page is purged while the share's check waits on its record (B-P4-18)", async () => {
    const t = await world([load(["artifacts"], "l1"), SHARE, { text: "Shared once you allow it." }]);
    const builds = t.w.host(sam.email).builds;
    const call = builds.call.bind(builds);
    let reached: () => void = () => {};
    let release: () => void = () => {};
    const atCard = new Promise<void>((r) => {
      reached = r;
    });
    const held = new Promise<void>((r) => {
      release = r;
    });
    // The record notes the chat and answers; the answer comes back only after the page is purged.
    builds.call = async (c, ...rest) => {
      const r = await call(c, ...rest);
      if (c.op === "card") {
        reached();
        await held;
      }
      return r;
    };
    const said = t.w.say(sam.email, "share the tides page publicly");
    await atCard;
    builds.call = call;
    await t.a.call({ op: "delete", ref: "how-tides-work" }, sam.email, "agent");
    expect(await t.a.call({ op: "empty" }, sam.email, "person")).toMatchObject({ ok: true, purged: 1 });
    release();
    const { chatId } = await said;
    const left = JSON.stringify(["cards", "outbox"].map((n) => t.w.chats.harness(chatId).rows(`SELECT * FROM ${n}`)));
    expect(left).not.toMatch(/how-tides-work|How tides work/);
  });

  it("names a page brought back from the trash on its next share card, after a purge that cleared its chat and then failed (B-P4-18)", async () => {
    const t = await world([load(["artifacts"], "l1"), SHARE, { text: "Shared." }, call("artifact_share", { slug: "how-tides-work", version: 2 }, "s2"), { text: "Shared again once you allow it." }]);
    const { chatId } = await t.w.say(sam.email, "share the tides page publicly");
    await t.approve(chatId);
    const h = t.w.chats.harness(chatId);
    // A second chat noted on the record that the purge cannot reach: this chat is cleared, then the purge fails.
    expect(await t.a.call({ op: "card", ref: t.tides, chatId: "zzzz-chat-b" }, sam.email, "agent")).toMatchObject({ ok: true });
    const forget = t.a.forget as NonNullable<typeof t.a.forget>;
    t.a.forget = async (chat, artifact, builds, slug) => {
      if (chat === "zzzz-chat-b") throw new Error("p4 test: chat down");
      return forget(chat, artifact, builds, slug);
    };
    await t.a.call({ op: "delete", ref: "how-tides-work" }, sam.email, "agent");
    await t.a.call({ op: "empty" }, sam.email, "person");
    expect(JSON.stringify(h.rows("SELECT * FROM cards"))).not.toMatch(/How tides work/);
    t.a.forget = forget;
    expect(await t.a.call({ op: "untrash", ref: "how-tides-work" }, sam.email, "person")).toMatchObject({ ok: true });
    await t.w.say(sam.email, "share the tides page again", chatId);
    const [again] = h.rows("SELECT args, detail FROM cards WHERE id = 's2'");
    expect(String(again?.args)).toContain("how-tides-work");
    expect(String(again?.detail)).toMatch(/How tides work.*Anyone with the link/);
  });
});
