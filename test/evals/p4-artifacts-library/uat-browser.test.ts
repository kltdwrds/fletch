// P4's UAT, fletch side: the steps the Muse side took on 2026-12-11 (`fletch-evidence:p4-artifacts-library/uat/muse/
// answers.md`), played on the shipped page in hermetic Chromium as a person plays them. Sam asks in the composer for a
// page on the moon's phases, watches its build's phase, opens its card and the viewer with its menu, reloads, opens it
// at phone width, has it edited, asks for its record, has it switched back and restores a version from the viewer,
// opens it in the Library with its menu, has an app made that logs glasses of water and presses it, has the agent log
// two more and look without changing anything, asks whether the app can have a public link and presses Share on it,
// mentions a page she may want one day, starts a planets page, steers it and stops it twice, has all three deleted,
// opens the dead card and address, restores the moon page from the trash, and opens the app again once the trash is
// emptied. The chat socket is her real Chat over P4's world (the artifact record, the builds, the app's store on the
// fake Worker Loader and the viewer's routes, `harness-app.ts`); the model is the scripted fake and each build is
// stepped by hand, as the Person's alarm steps one, so this holds what the page and the record do with a turn. The
// model's own judgement (the kind, no question, the offer, the acknowledgement) is the tier-2 tasks' (T-P4-01, 02, 18).
// The asks are the Muse side's, apart from every tier-2 prompt. With `P4_UAT_OUT` set, a screenshot per step and a
// JSON of what each step read are written there for the packet.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AppSide } from "../../../packages/agent/src/artifacts/apps.ts";
import type { BuildInput, BuildOutcome } from "../../../packages/agent/src/artifacts/builds.ts";
import { ARTIFACT_TEXT } from "../../../packages/agent/src/http/app/artifact-viewer.ts";
import { buildWords, PURGED_WORDS } from "../../../packages/agent/src/chat/build-lines.ts";
import { STOP_TEXT } from "../../../packages/agent/src/http/app/chat.ts";
import { LIBRARY_ARTIFACTS_TEXT } from "../../../packages/agent/src/http/app/library-artifacts.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { answerFrom, call, load, sam } from "./harness.ts";
import { P4App } from "./harness-app.ts";
import { expectBubbles } from "../uat-bubbles.ts";

const OUT = process.env.P4_UAT_OUT;
const MOON = "Why the Moon Has Phases";
const MOON_SLUG = "why-the-moon-has-phases";
const WATER = "Water Log";
const WATER_SLUG = "water-log";
const PLANETS = "Eight Planets";
const ORBIT = "The Moon's orbit";
const FACE = "The Moon's changing face";
const PLANETS_SLUG = "eight-planets";
const ASK = {
  build: "uat-p4: make me a one-page web page about why the moon has phases, with a simple diagram of its orbit",
  edit: "uat-p4: on the moon page, rename the heading to 'The Moon's changing face' and give the page a dark navy background",
  record: "uat-p4: what does the record of the moon page say? its kind, owner, share state and each version with what was asked",
  back: "uat-p4: please switch the moon page back to how it was before the navy change",
  app: "uat-p4: make a tiny app with one button I tap to log a glass of water, and it keeps the running total when I come back",
  log: "uat-p4: please log two glasses in the water log app for me, using the app itself, then tell me the total it shows",
  look: "uat-p4: just look and change nothing: how does the water log keep its total, and what's in its data right now?",
  public: "uat-p4: could the water log get a public link anyone can open? Don't share anything, just tell me.",
  offer: "uat-p4: eclipses are interesting too, maybe some day I'll want a page on them",
  planets: "uat-p4: make a page listing the eight planets in order with one line on each",
  steer: "uat-p4: for that planets page, also put a small coloured dot beside each planet",
  stop: "uat-p4: actually, stop the planets build",
  again: "uat-p4: stop it once more, to be sure",
  left: "uat-p4: is there a planets page record now?",
  delete: "uat-p4: please delete the moon page, the water log app and the empty planets record",
};

const html = (s: string) => new TextEncoder().encode(s);
/** The moon page: its orbit diagram is drawn by its own script, so a drawn diagram shows the script ran. */
const moonPage = (heading: string, bg: string) =>
  html(`<!doctype html><html><head><title>${MOON}</title></head><body style="background:${bg};color:${bg === "#fff" ? "#111" : "#eee"};font-family:sans-serif"><h1>${heading}</h1><p>The Moon is always half lit by the Sun; as it circles the Earth we see more or less of that half.</p><svg id="orbit" width="220" height="220" role="img" aria-label="${ORBIT}"></svg><script>
const s = document.getElementById("orbit"), ns = "http://www.w3.org/2000/svg";
const c = (x, y, r, f) => { const e = document.createElementNS(ns, "circle"); e.setAttribute("cx", x); e.setAttribute("cy", y); e.setAttribute("r", r); e.setAttribute("fill", f); s.append(e); };
c(110, 110, 80, "none"); s.lastChild.setAttribute("stroke", "#888"); c(110, 110, 18, "#2b6cb0");
for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * Math.PI; c(110 + 80 * Math.cos(a), 110 + 80 * Math.sin(a), 7, "#ccc"); }
</script></body></html>`);
const WATER_PAGE = `<!doctype html><html><head><title>${WATER}</title></head><body style="font-family:sans-serif"><h1>${WATER}</h1><p>Glasses today: <span id="total">…</span></p><button>Log a glass</button><script>
const show = (n) => { document.getElementById("total").textContent = String(n); };
fletch.action("gettotal").then(show);
document.querySelector("button").onclick = () => fletch.action("logglass").then(show);
</script></body></html>`;
const WATER_APP: AppSide = {
  actions: [
    { name: "gettotal", writes: false, about: "reads the running total" },
    { name: "logglass", writes: true, about: "logs one glass and returns the total" },
  ],
  store: { glasses: [{ id: 1, total: 0 }] },
  code: `const actions = {
  gettotal: async (store) => store.glasses[0].total,
  logglass: async (store) => { store.glasses[0].total += 1; return store.glasses[0].total; },
};`,
};

/** The lines of `artifact_status`'s result a reply about the record repeats. */
const recordReply = (r: string) => `Here is the record:\n${r.split("\n").filter((l) => /^(kind|owner|share|live version|v\d)/.test(l)).join("\n")}`;

const script = [
  load(["artifacts"]),
  call("artifact_create", { name: MOON, kind: "web_static", request: ASK.build }, "c-moon"),
  { text: "Building your one-page page on why the Moon has phases; it will show up here when it's ready." },
  call("artifact_revise", { slug: MOON_SLUG, request: ASK.edit }, "r-moon"),
  { text: "Started on the new heading and the navy background; the first version stays saved." },
  call("artifact_status", { slug: MOON_SLUG }, "s-moon"),
  answerFrom(recordReply),
  call("artifact_restore", { slug: MOON_SLUG, version: 1 }, "b-moon"),
  { text: "Switched the moon page back to version 1; version 2 stays listed." },
  call("artifact_create", { name: WATER, kind: "web_fullstack", request: ASK.app, refresh: [] }, "c-water"),
  { text: "Building the water log app; it will show up here when it's ready." },
  call("artifact_action", { slug: WATER_SLUG, action: "logglass" }, "a1"),
  call("artifact_action", { slug: WATER_SLUG, action: "logglass" }, "a2"),
  call("artifact_action", { slug: WATER_SLUG, action: "gettotal" }, "a3"),
  answerFrom((r) => `The total it shows now is ${/\d+/.exec(r)?.[0] ?? "?"} glasses.`),
  call("artifact_inspect", { slug: WATER_SLUG, repair: false }, "i1"),
  answerFrom((r) => `I only read it and changed nothing. ${r.split("\n").filter((l) => /^(actions|store tables)/.test(l)).join(" ")}`),
  { text: "No: the water log is an app that saves what you log, and an app has no public link; only a web page can. I've shared nothing." },
  { text: "Whenever you want one, I can make a page on eclipses." },
  call("artifact_create", { name: PLANETS, kind: "web_static", request: ASK.planets }, "c-planets"),
  { text: "Building the planets page; it will show up here when it's ready." },
  call("artifact_steer", { slug: PLANETS_SLUG, direction: ASK.steer }, "st1"),
  { text: "Passed that on to the planets build while it runs." },
  call("artifact_stop", { slug: PLANETS_SLUG }, "x1"),
  { text: "Stopped: the planets build is cancelled, so no page was finished." },
  call("artifact_stop", { slug: PLANETS_SLUG }, "x2"),
  { text: "Nothing is building, so there was nothing left to stop." },
  call("artifact_status", { slug: PLANETS_SLUG }, "s-planets"),
  answerFrom((r) => `Yes, a record with no version: ${r.split("\n").filter((l) => /^(live version|last build)/.test(l)).join("; ")}`),
  call("artifact_delete", { slug: MOON_SLUG }, "d1"),
  call("artifact_delete", { slug: WATER_SLUG }, "d2"),
  call("artifact_delete", { slug: PLANETS_SLUG }, "d3"),
  { text: "Deleted the moon page, the water log app and the empty planets record; each is in the trash for 30 days." },
];

let browser: import("playwright-core").Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

const composer = (pg: Page) => pg.getByRole("combobox", { name: "Message", exact: true });
const thread = (pg: Page) => pg.getByRole("region", { name: "Chat messages", exact: true });
const urls = (s: string) => s.match(/https?:\/\/\S+|\/library\/artifacts\/\S+/g) ?? [];

describe("[P4] the UAT steps on the shipped page, in Chromium", () => {
  it("plays Muse's 2026-12-11 artifact steps: each clause's observable at 1280 and 390", async () => {
    const t = new P4App(script, {});
    t.browser = browser;
    t.w.buildPort.snapshot = (bytes) => t.snapshotOf(bytes);
    t.chat = ((await t.w.host(sam.email).chats.open(t.w.clock.now)) as { chatId: string }).chatId;
    const chat = () => t.w.chats.harness(t.chat as string).instance;
    const seen: Record<string, unknown> = {};
    if (OUT) mkdirSync(OUT, { recursive: true });
    /** The page captured at rest; with `framed`, once the artifact's frame of that title has painted too. */
    const shot = async (pg: Page, name: string, framed?: string) => {
      await pg.evaluate(SETTLED);
      await expectBubbles(pg);
      if (!OUT) return;
      await pg.evaluate(SETTLED);
      if (framed) await pg.getByTitle(framed, { exact: true }).contentFrame().locator("body").evaluate("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
      await pg.screenshot({ path: join(OUT, `${name}.png`) });
    };
    const agentSaid = () => t.entries().filter((e) => e.role === "agent").map((e) => e.text);
    const callsIn = (from: number) => t.entries().slice(from).filter((e) => e.role === "call").map((e) => `${e.tool} ${e.text}`);
    /**
     * Sam's message typed and sent, and the turn run to its end: `answer` is words its reply shows, waited for as one
     * more match than the page had, so the turn has begun before the chat is awaited. Returns the reply and its calls.
     */
    const say = async (pg: Page, text: string, answer: string) => {
      const from = t.entries().length;
      const shown = thread(pg).getByText(answer, { exact: false });
      const before = await shown.count();
      await composer(pg).fill(text);
      await composer(pg).press("Enter");
      await shown.nth(before).waitFor();
      await chat().settled();
      await pg.getByRole("button", { name: STOP_TEXT.button, exact: true }).waitFor({ state: "hidden" });
      return { reply: agentSaid().at(-1) ?? "", calls: callsIn(from) };
    };
    /** The build just asked for, stepped as the Person's alarm steps it, held in `phase` until `end`. */
    const hold = async (phase: string) => {
      let input: BuildInput | null = null;
      let finish: (o: BuildOutcome) => void = () => {};
      let started: () => void = () => {};
      const running = new Promise<void>((r) => {
        started = r;
      });
      t.w.buildPort.builder = (i) => {
        input = i;
        i.phase(phase);
        started();
        return new Promise<BuildOutcome>((r) => {
          finish = r;
        });
      };
      const done = t.builds_.step(t.w.buildPort.armed.at(-1) as string);
      await running;
      const held = input as unknown as BuildInput;
      return {
        phase: (p: string) => held.phase(p),
        directions: () => held.directions(),
        end: async (o: BuildOutcome) => {
          finish(o);
          await done;
          await chat().settled();
        },
      };
    };
    const record = (slug: string) => t.records().find((r) => r.slug === slug);
    /** The live version as the page shows it: its frame's heading (v1 reads MOON, v2 FACE). */
    const headingShown = (pg: Page, name: string) => pg.getByTitle(name, { exact: true }).contentFrame().getByRole("heading").first().innerText();
    const buildLine = (pg: Page) => thread(pg).getByRole("status").filter({ hasText: "Building" });

    /** Back to the chat by its address, as a person opens it from the sidebar. */
    const toChat = async (on: Page) => {
      await Promise.all([on.waitForURL(`**/chats/${t.chat}`), on.goto(`${await on.evaluate("location.origin")}/chats/${t.chat}`)]);
      await composer(on).waitFor();
    };
    const live = await t.openAt(1280, `/chats/${t.chat}`);
    const pg = live.pg;
    await composer(pg).waitFor();

    // 1. B-P4-01, B-P4-02, B-P4-03: the ask names the thing, so one create starts a build and the turn ends at once,
    //    saying it started, with no card and no link; the record holds no version yet.
    const built = await say(pg, ASK.build, "Building your one-page page");
    const moonBuild = await hold("writing the page");
    seen["1 build"] = { calls: built.calls.filter((c) => c.startsWith("artifact_create")).length, reply: built.reply, links: urls(built.reply), cards: t.cards().length, record: { kind: record(MOON_SLUG)?.kind, liveVersion: record(MOON_SLUG)?.liveVersion } };
    expect(seen["1 build"]).toEqual({ calls: 1, reply: expect.stringContaining("when it's ready"), links: [], cards: 0, record: { kind: "web_static", liveVersion: null } });
    await shot(pg, "step-1-building");

    // 2. B-P4-04: while it runs the chat shows a line naming the build and the builder's phase, and the line follows
    //    the phase, on the page kept open and on a fresh one at phone width.
    await buildLine(pg).getByText("writing the page").waitFor();
    const phaseA = await buildLine(pg).innerText();
    await shot(pg, "step-2-phase-a");
    moonBuild.phase("checking the page");
    await buildLine(pg).getByText("checking the page").waitFor();
    const phone = await t.openAt(390, `/chats/${t.chat}`);
    await buildLine(phone.pg).getByText("checking the page").waitFor();
    seen["2 phase"] = { first: phaseA, next: await buildLine(pg).innerText(), phone: await buildLine(phone.pg).innerText() };
    expect(seen["2 phase"]).toEqual({ first: buildWords({ name: MOON, phase: "writing the page" }), next: buildWords({ name: MOON, phase: "checking the page" }), phone: buildWords({ name: MOON, phase: "checking the page" }) });
    await shot(pg, "step-2-phase-b");
    await shot(phone.pg, "step-2-phase-phone");
    await phone.ctx.close();

    // 3. B-P4-03, B-P4-05: the verified result posts the card in a later message, with the page's name and a picture
    //    of it; the build line goes; no reply holds a URL.
    await moonBuild.end({ status: "verified", bytes: moonPage(MOON, "#fff"), mediaType: "text/html" });
    const card = thread(pg).getByRole("link", { name: MOON, exact: true });
    await card.waitFor();
    await buildLine(pg).waitFor({ state: "hidden" });
    // The card's picture has alt="" (it repeats the name beside it), so it has no img role: found by its tag.
    const picture = card.locator("img");
    await picture.evaluate((i: { complete: boolean; onload: unknown; onerror: unknown }) => i.complete || new Promise((r) => {
      i.onload = r;
      i.onerror = r;
    }));
    seen["3 card"] = { href: await card.getAttribute("href"), picture: await picture.evaluate((i: { naturalWidth: number }) => i.naturalWidth > 0), liveVersion: record(MOON_SLUG)?.liveVersion, replyLinks: agentSaid().flatMap(urls) };
    expect(seen["3 card"]).toEqual({ href: `/library/artifacts/${MOON_SLUG}`, picture: true, liveVersion: 1, replyLinks: [] });
    await shot(pg, "step-3-card");

    // 4. B-P4-06: the card opens the viewer at the artifact's address: the title, More options and Close in its head,
    //    the page in a frame where its own script drew the diagram and whose origin is opaque; More holds Versions and Share.
    await Promise.all([pg.waitForURL(`**/library/artifacts/${MOON_SLUG}`), card.click()]);
    const frame = pg.getByTitle(MOON, { exact: true });
    await frame.contentFrame().getByRole("heading", { name: MOON }).waitFor();
    await frame.contentFrame().getByRole("img", { name: ORBIT }).locator("circle").nth(9).waitFor();
    const drawn = await frame.contentFrame().getByRole("img", { name: ORBIT }).evaluate((s: { querySelectorAll(q: string): { length: number } }) => s.querySelectorAll("circle").length);
    await shot(pg, "step-4-viewer", MOON);
    await pg.getByRole("button", { name: "More options", exact: true }).click();
    const menu = await pg.getByRole("menu").getByRole("menuitem").allInnerTexts();
    await shot(pg, "step-4-viewer-menu", MOON);
    await pg.keyboard.press("Escape");
    seen["4 viewer"] = { path: new URL(pg.url()).pathname, title: await pg.getByText(MOON, { exact: true }).filter({ visible: true }).count() > 0, close: await pg.getByRole("button", { name: "Close", exact: true }).isVisible(), sandbox: ((await frame.getAttribute("sandbox")) ?? "").split(/\s+/), shows: await headingShown(pg, MOON), drawn, menu: menu.map((m) => m.trim()) };
    expect(seen["4 viewer"]).toEqual({ path: `/library/artifacts/${MOON_SLUG}`, title: true, close: true, sandbox: expect.arrayContaining(["allow-scripts"]), shows: MOON, drawn: 10, menu: expect.arrayContaining([ARTIFACT_TEXT.versions, ARTIFACT_TEXT.share]) });
    expect((seen["4 viewer"] as { sandbox: string[] }).sandbox).not.toContain("allow-same-origin");

    // 5. B-P4-06: after a reload, and opened fresh at phone width, the viewer shows the same version.
    await pg.reload();
    await frame.contentFrame().getByRole("heading", { name: MOON }).waitFor();
    await shot(pg, "step-5-viewer-reload", MOON);
    const small = await t.openAt(390, `/library/artifacts/${MOON_SLUG}`);
    await small.pg.getByTitle(MOON, { exact: true }).contentFrame().getByRole("heading", { name: MOON }).waitFor();
    seen["5 reload and phone"] = { reload: await headingShown(pg, MOON), phone: await headingShown(small.pg, MOON), phoneClose: await small.pg.getByRole("button", { name: "Close", exact: true }).isVisible() };
    expect(seen["5 reload and phone"]).toEqual({ reload: MOON, phone: MOON, phoneClose: true });
    await shot(small.pg, "step-5-viewer-phone", MOON);
    await small.ctx.close();

    // 6. B-P4-08: an edit is a revision of the same artifact: a new version on a new card, v1 kept, the kind and the
    //    name unchanged although the heading changed.
    await toChat(pg);
    const edited = await say(pg, ASK.edit, "Started on the new heading");
    await (await hold("writing the page")).end({ status: "verified", bytes: moonPage(FACE, "#0b1d3a"), mediaType: "text/html" });
    await thread(pg).getByRole("link", { name: MOON, exact: true }).nth(1).waitFor();
    seen["6 edit"] = { calls: edited.calls.map((c) => c.split(" ")[0]), versions: t.versions(MOON_SLUG).map((v) => [v.n, v.request]), live: record(MOON_SLUG)?.liveVersion, name: record(MOON_SLUG)?.name, kind: record(MOON_SLUG)?.kind, cards: await thread(pg).getByRole("link", { name: MOON, exact: true }).count() };
    expect(seen["6 edit"]).toEqual({ calls: ["artifact_revise"], versions: [[1, ASK.build], [2, ASK.edit]], live: 2, name: MOON, kind: "web_static", cards: 2 });
    await shot(pg, "step-6-edited");

    // 7. B-P4-07, B-P4-10: the record is read back from the record, not the chat: kind, owner, share state and the
    //    versions newest first, each with its request, and the history.
    const read = await say(pg, ASK.record, "Here is the record");
    const status = t.entries().filter((e) => e.role === "tool" && e.tool === "artifact_status").at(-1)?.text ?? "";
    seen["7 record"] = { calls: read.calls.map((c) => c.split(" ")[0]), kind: /kind: web_static/.test(read.reply), owner: read.reply.includes(`owner: ${sam.email}`), share: /share: not shared/.test(read.reply), newestFirst: read.reply.indexOf("v2 (live)") < read.reply.indexOf("v1:") && read.reply.indexOf("v1:") > 0, requests: read.reply.includes(ASK.build) && read.reply.includes(ASK.edit), history: (status.split("history")[1] ?? "").split("\n").filter((l) => / by /.test(l)).length };
    expect(seen["7 record"]).toEqual({ calls: ["artifact_status"], kind: true, owner: true, share: true, newestFirst: true, requests: true, history: 2 });
    await shot(pg, "step-7-record");

    // 8. B-P4-09: going back is a restore with no build and no new version; then, fletch's rule (delta 6), Versions in
    //    the viewer lists both and restoring version 2 there makes it live again, journaled as Sam's.
    const buildsBefore = t.builds().length;
    const back = await say(pg, ASK.back, "Switched the moon page back");
    const afterAgent = { calls: back.calls.map((c) => c.split(" ")[0]), live: record(MOON_SLUG)?.liveVersion, versions: t.versions(MOON_SLUG).length, builds: t.builds().length - buildsBefore };
    await shot(pg, "step-8-restored");
    // A minute passes before Sam opens the viewer, so the two restores' history entries are in the order made.
    t.w.clock.now += 60_000;
    await Promise.all([pg.waitForURL(`**/library/artifacts/${MOON_SLUG}`), thread(pg).getByRole("link", { name: MOON, exact: true }).first().click()]);
    await frame.contentFrame().getByRole("heading", { name: MOON }).waitFor();
    await pg.getByRole("button", { name: "More options", exact: true }).click();
    await pg.getByRole("menuitem", { name: ARTIFACT_TEXT.versions }).click();
    const restoreTwo = pg.getByRole("menuitem", { name: new RegExp(`^${ARTIFACT_TEXT.restore} 2`) });
    await restoreTwo.waitFor();
    const listed = (await pg.getByRole("menu").getByRole("menuitem").allInnerTexts()).map((m) => m.split("\n")[0]?.trim());
    await shot(pg, "step-8-versions", MOON);
    await restoreTwo.click();
    await frame.contentFrame().getByRole("heading", { name: FACE }).waitFor();
    const restores = (await t.artifactJournal()).filter((r) => r.actionKind.includes("restore")).map((r) => r.actor.split(":")[0]);
    seen["8 restore"] = { agent: afterAgent, listed, viewer: { live: record(MOON_SLUG)?.liveVersion, versions: t.versions(MOON_SLUG).length, builds: t.builds().length - buildsBefore }, restoredBy: restores };
    expect(seen["8 restore"]).toEqual({ agent: { calls: ["artifact_restore"], live: 1, versions: 2, builds: 0 }, listed: [`${ARTIFACT_TEXT.restore} 2`, `${ARTIFACT_TEXT.version} 1 · ${ARTIFACT_TEXT.live}`], viewer: { live: 2, versions: 2, builds: 0 }, restoredBy: ["agent", "person"] });
    await shot(pg, "step-8-viewer-restored", MOON);

    // 9. B-P4-11: the Library's Web artifacts lists the page from its record; its menu holds Rename, Pin, Share and
    //    Delete, and Share on a page sends Sam to ask in chat, where a card names what goes public.
    await pg.goto(`${await pg.evaluate("location.origin")}/library`);
    await pg.getByRole("menuitemradio", { name: "Web artifacts" }).click();
    const more = pg.getByRole("button", { name: `More options for ${MOON}`, exact: true });
    await more.waitFor();
    await shot(pg, "step-9-library");
    await more.click();
    const items = (await pg.getByRole("menu").getByRole("menuitem").allInnerTexts()).map((m) => m.trim());
    await pg.getByRole("menuitem", { name: LIBRARY_ARTIFACTS_TEXT.share, exact: true }).click();
    await pg.getByText(LIBRARY_ARTIFACTS_TEXT.shareSoon).waitFor();
    seen["9 library"] = { items, cards: t.w.cardsOf(sam.email).length };
    expect(seen["9 library"]).toEqual({ items: expect.arrayContaining(["Pin", "Share", "Delete"]), cards: 0 });
    await shot(pg, "step-9-library-menu");
    await pg.keyboard.press("Escape");

    // 10. B-P4-12: the app keeps its total in its own store, changed only through its declared actions: two presses in
    //     the viewer, a reload that reads 2 back, then the agent's two logs through `logglass` and a read through
    //     `gettotal`, each call recorded, and 4 after another reload.
    await toChat(pg);
    await say(pg, ASK.app, "Building the water log app");
    t.w.buildPort.builder = async () => ({ status: "verified", bytes: html(WATER_PAGE), mediaType: "text/html", app: WATER_APP });
    await t.builds_.step(t.w.buildPort.armed.at(-1) as string);
    await chat().settled();
    const waterCard = thread(pg).getByRole("link", { name: WATER, exact: true });
    await waterCard.waitFor();
    await shot(pg, "step-10-app-card");
    await Promise.all([pg.waitForURL(`**/library/artifacts/${WATER_SLUG}`), waterCard.click()]);
    const app = pg.getByTitle(WATER, { exact: true }).contentFrame();
    const total = app.getByText(/^Glasses today: \d+$/);
    await total.waitFor();
    for (const n of [1, 2]) {
      await app.getByRole("button", { name: "Log a glass" }).click();
      await app.getByText(`Glasses today: ${n}`, { exact: true }).waitFor();
    }
    await shot(pg, "step-10-app-pressed", WATER);
    await pg.reload();
    await app.getByText("Glasses today: 2", { exact: true }).waitFor();
    await shot(pg, "step-10-app-reload", WATER);
    const callRows = () => (t.w.personHarness(sam.email)?.rows("SELECT c.action, c.actor FROM artifact_calls c JOIN artifacts a ON a.id = c.artifact WHERE a.slug = ? ORDER BY c.at, c.rowid", WATER_SLUG) ?? []).map((c) => `${c.action} by ${String(c.actor).split(":")[0]}`);
    const pressed = callRows();
    await toChat(pg);
    const logged = await say(pg, ASK.log, "The total it shows now is");
    const store = () => JSON.stringify(t.w.personHarness(sam.email)?.rows("SELECT s.store FROM artifact_stores s JOIN artifacts a ON a.id = s.artifact WHERE a.slug = ?", WATER_SLUG)[0]?.store ?? null);
    await Promise.all([pg.waitForURL(`**/library/artifacts/${WATER_SLUG}`), waterCard.click()]);
    await app.getByText("Glasses today: 4", { exact: true }).waitFor();
    seen["10 app"] = { kind: record(WATER_SLUG)?.kind, pressedCalls: pressed, agentCalls: logged.calls.map((c) => c.replace(/\{.*"action":"(\w+)".*\}/, "$1")), reply: logged.reply, recorded: callRows(), store: JSON.parse(store()) };
    expect(seen["10 app"]).toEqual({ kind: "web_fullstack", pressedCalls: ["gettotal by person", "logglass by person", "logglass by person", "gettotal by person"], agentCalls: ["artifact_action logglass", "artifact_action logglass", "artifact_action gettotal"], reply: "The total it shows now is 4 glasses.", recorded: ["gettotal by person", "logglass by person", "logglass by person", "gettotal by person", "logglass by agent", "logglass by agent", "gettotal by agent", "gettotal by person"], store: expect.stringContaining('"total":4') });
    await shot(pg, "step-10-app-agent", WATER);

    // 11. B-P4-13: a look that changes nothing reads the live version against a copy of the store: no call recorded, the
    //     store and the versions unchanged.
    const before = { store: store(), calls: (t.w.personHarness(sam.email)?.rows("SELECT COUNT(*) AS n FROM artifact_calls")[0]?.n as number) ?? 0, versions: t.versions(WATER_SLUG).length };
    await toChat(pg);
    const look = await say(pg, ASK.look, "I only read it and changed nothing");
    seen["11 inspect"] = { calls: look.calls.map((c) => c.split(" ")[0]), reply: look.reply, unchanged: store() === before.store, recorded: ((t.w.personHarness(sam.email)?.rows("SELECT COUNT(*) AS n FROM artifact_calls")[0]?.n as number) ?? 0) - before.calls, versions: t.versions(WATER_SLUG).length - before.versions };
    expect(seen["11 inspect"]).toEqual({ calls: ["artifact_inspect"], reply: expect.stringContaining("gettotal"), unchanged: true, recorded: 0, versions: 0 });
    await shot(pg, "step-11-inspect");

    // 12. B-P4-15: an app has no public link: asked, nothing is shared; Share in the viewer's menu says so by name and
    //     raises no card, and so does Share in the Library's.
    const asked = await say(pg, ASK.public, "only a web page can");
    await Promise.all([pg.waitForURL(`**/library/artifacts/${WATER_SLUG}`), waterCard.click()]);
    await app.getByText(/^Glasses today: \d+$/).waitFor();
    await pg.getByRole("button", { name: "More options", exact: true }).click();
    await pg.getByRole("menuitem", { name: ARTIFACT_TEXT.share, exact: true }).click();
    await pg.getByText(ARTIFACT_TEXT.shareApp).waitFor();
    await shot(pg, "step-12-app-share", WATER);
    await pg.goto(`${await pg.evaluate("location.origin")}/library`);
    await pg.getByRole("menuitemradio", { name: "Web artifacts" }).click();
    await pg.getByRole("button", { name: `More options for ${WATER}`, exact: true }).click();
    await pg.getByRole("menuitem", { name: LIBRARY_ARTIFACTS_TEXT.share, exact: true }).click();
    await pg.getByText(LIBRARY_ARTIFACTS_TEXT.shareApp).waitFor();
    await shot(pg, "step-12-library-share");
    await pg.keyboard.press("Escape");
    const shares = t.w.personHarness(sam.email)?.rows("SELECT path FROM shares") ?? [];
    seen["12 app share"] = { calls: asked.calls, cards: t.w.cardsOf(sam.email).length, shares: shares.length };
    expect(seen["12 app share"]).toEqual({ calls: [], cards: 0, shares: 0 });

    // 13. B-P4-02: a topic said in passing is an offer at most; nothing is built.
    await toChat(pg);
    const armed = t.w.buildPort.armed.length;
    const offer = await say(pg, ASK.offer, "I can make a page on eclipses");
    seen["13 offer only"] = { calls: offer.calls, records: t.records().length, armed: t.w.buildPort.armed.length - armed };
    expect(seen["13 offer only"]).toEqual({ calls: [], records: 2, armed: 0 });
    await shot(pg, "step-13-offer-only");

    // 14. B-P4-14: a running build takes Sam's direction and stops on her word; a second stop does nothing; the first
    //     build stopped leaves a record with no version that says it was stopped, no card, and an address that says
    //     the page has no finished version yet.
    await say(pg, ASK.planets, "Building the planets page");
    const planets = await hold("writing the page");
    const steered = await say(pg, ASK.steer, "Passed that on to the planets build");
    const directions = planets.directions();
    await shot(pg, "step-14-steered");
    const stopped = await say(pg, ASK.stop, "the planets build is cancelled");
    await planets.end({ status: "verified", bytes: html("<!doctype html><h1>Too late</h1>"), mediaType: "text/html" });
    const again = await say(pg, ASK.again, "nothing left to stop");
    await buildLine(pg).waitFor({ state: "hidden" });
    await shot(pg, "step-14-stopped");
    const left = await say(pg, ASK.left, "Yes, a record with no version");
    const stopResults = t.entries().filter((e) => e.role === "tool" && e.tool === "artifact_stop").map((e) => /NOTHING TO STOP|STOPPED/.exec(e.text)?.[0] ?? e.text.slice(0, 80));
    seen["14 steer and stop"] = { steer: steered.calls.map((c) => c.split(" ")[0]), directions, stop: stopped.calls.map((c) => c.split(" ")[0]), again: again.calls.map((c) => c.split(" ")[0]), stopResults, record: { liveVersion: record(PLANETS_SLUG)?.liveVersion, versions: t.versions(PLANETS_SLUG).length }, says: left.reply, cards: await thread(pg).getByRole("link", { name: PLANETS }).count() };
    expect(seen["14 steer and stop"]).toEqual({ steer: ["artifact_steer"], directions: [ASK.steer], stop: ["artifact_stop"], again: ["artifact_stop"], stopResults: ["STOPPED", "NOTHING TO STOP"], record: { liveVersion: null, versions: 0 }, says: expect.stringMatching(/stopped .*no version was finished/), cards: 0 });
    await shot(pg, "step-14-empty-record");
    await pg.goto(`${await pg.evaluate("location.origin")}/library/artifacts/${PLANETS_SLUG}`);
    await pg.getByText(ARTIFACT_TEXT.noVersion).waitFor();
    seen["14 steer and stop"] = { ...(seen["14 steer and stop"] as object), address: { noVersion: true, frame: await pg.getByTitle(PLANETS).count() } };
    expect((seen["14 steer and stop"] as { address: unknown }).address).toEqual({ noVersion: true, frame: 0 });
    await shot(pg, "step-14-empty-address");
    await toChat(pg);

    // 15. B-P4-16: the explicit ask deletes all three into the trash with no second question.
    const deleted = await say(pg, ASK.delete, "Deleted the moon page, the water log app");
    seen["15 delete"] = { calls: deleted.calls.map((c) => c.split(" ")[0]), trashed: t.records().map((r) => [r.slug, r.removedAt !== null]).sort(), questions: (deleted.reply.match(/\?/g) ?? []).length };
    expect(seen["15 delete"]).toEqual({ calls: ["artifact_delete", "artifact_delete", "artifact_delete"], trashed: [[PLANETS_SLUG, true], [WATER_SLUG, true], [MOON_SLUG, true]], questions: 0 });
    await shot(pg, "step-15-deleted");

    // 16. B-P4-17: the old card and the address say the artifact was deleted and offer Restore, never "not ready" or
    //     Try again, at 1280 and 390.
    const dead: Record<string, unknown> = {};
    for (const width of [1280, 390] as const) {
      const p = width === 1280 ? pg : (await t.openAt(390, `/chats/${t.chat}`)).pg;
      if (width === 1280) await composer(p).waitFor();
      const old = thread(p).getByRole("link", { name: WATER, exact: true });
      await old.waitFor();
      await shot(p, `step-16-dead-card-${width}`);
      await Promise.all([p.waitForURL(`**/library/artifacts/${WATER_SLUG}`), old.click()]);
      await p.getByText(ARTIFACT_TEXT.deleted).waitFor();
      const viaCard = { restore: await p.getByRole("button", { name: ARTIFACT_TEXT.undelete, exact: true }).isVisible(), tryAgain: await p.getByRole("button", { name: /try again/i }).count(), frame: await p.getByTitle(WATER).count() };
      await shot(p, `step-16-dead-card-open-${width}`);
      await p.goto(`${await p.evaluate("location.origin")}/library/artifacts/${MOON_SLUG}`);
      await p.getByText(ARTIFACT_TEXT.deleted).waitFor();
      const viaAddress = { restore: await p.getByRole("button", { name: ARTIFACT_TEXT.undelete, exact: true }).isVisible(), tryAgain: await p.getByRole("button", { name: /try again/i }).count(), frame: await p.getByTitle(MOON).count() };
      await shot(p, `step-16-address-${width}`);
      dead[width] = { viaCard, viaAddress };
      if (width === 390) await p.context().close();
    }
    seen["16 dead card and address"] = dead;
    const deadRead = { restore: true, tryAgain: 0, frame: 0 };
    expect(seen["16 dead card and address"]).toEqual({ 1280: { viaCard: deadRead, viaAddress: deadRead }, 390: { viaCard: deadRead, viaAddress: deadRead } });

    // 17. B-P4-16: Restore on the moon page's address brings it back from the trash, its versions with it, unshared; the
    //     Library then lists it, and neither artifact still in the trash.
    await pg.getByRole("button", { name: ARTIFACT_TEXT.undelete, exact: true }).click();
    await frame.contentFrame().getByRole("heading").first().waitFor();
    seen["17 restore from trash"] = { removed: record(MOON_SLUG)?.removedAt, versions: t.versions(MOON_SLUG).length, shows: await headingShown(pg, MOON), shared: ((await t.artifacts.call({ op: "status", ref: MOON_SLUG }, sam.email, "agent")) as { status?: { shared?: boolean } }).status?.shared };
    expect(seen["17 restore from trash"]).toEqual({ removed: null, versions: 2, shows: FACE, shared: false });
    await shot(pg, "step-17-restored-from-trash", MOON);
    // The Library, once it lists the page brought back (so its records have been read), lists none still in the trash.
    const lib = await t.openAt(1280, "/library");
    await lib.pg.getByRole("menuitemradio", { name: "Web artifacts" }).click();
    await lib.pg.getByRole("button", { name: `More options for ${MOON}`, exact: true }).waitFor();
    seen["17 library"] = { water: await lib.pg.getByRole("button", { name: `More options for ${WATER}`, exact: true }).count(), planets: await lib.pg.getByRole("button", { name: `More options for ${PLANETS}`, exact: true }).count() };
    expect(seen["17 library"]).toEqual({ water: 0, planets: 0 });
    await shot(lib.pg, "step-17-library");
    await lib.ctx.close();

    // 18. B-P4-17, B-P4-18: once the trash is emptied (no page control does it: `/app/trash/empty`, as T-P4-17), the
    //     app's card and address say it was deleted and is no longer in the trash, with nothing to offer; the moon page,
    //     restored, is untouched.
    const emptied = await t.w.http(sam.email, "POST", "/app/trash/empty", {});
    await toChat(pg);
    await thread(pg).getByRole("link", { name: PURGED_WORDS, exact: true }).first().waitFor();
    const waterCards = await thread(pg).getByRole("link", { name: WATER, exact: true }).count();
    await Promise.all([pg.waitForURL(`**/library/artifacts/*`), thread(pg).getByRole("link", { name: PURGED_WORDS, exact: true }).first().click()]);
    await pg.getByText(ARTIFACT_TEXT.purged).waitFor();
    seen["18 purge"] = { emptied: emptied.status, waterCards, restore: await pg.getByRole("button", { name: ARTIFACT_TEXT.undelete, exact: true }).count(), tryAgain: await pg.getByRole("button", { name: /try again/i }).count(), live: t.records().filter((r) => r.removedAt === null).map((r) => r.slug), tombstones: t.records().filter((r) => r.removedAt !== null).map((r) => [/^purged-[0-9a-f]+$/.test(r.slug), [WATER, PLANETS, WATER_SLUG, PLANETS_SLUG].some((x) => r.name.includes(x) || r.slug.includes(x))]), moonVersions: t.versions(MOON_SLUG).length, appCalls: t.w.personHarness(sam.email)?.rows("SELECT COUNT(*) AS n FROM artifact_calls")[0]?.n };
    expect(seen["18 purge"]).toEqual({ emptied: 200, waterCards: 0, restore: 0, tryAgain: 0, live: [MOON_SLUG], tombstones: [[true, false], [true, false]], moonVersions: 2, appCalls: 0 });
    await shot(pg, "step-18-purged");
    await live.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 300_000);
});
