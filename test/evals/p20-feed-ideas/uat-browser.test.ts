// P20's UAT, fletch side: the steps the Muse side took on 2026-12-11 (`fletch-evidence:p20-feed-ideas/uat/muse/answers.md`),
// played on the shipped Feed page and Ideas tab in hermetic Chromium as a person plays them. Sam asks the agent to add
// chess openings to her brief; saves it unchanged, presses Generate twice and saves a change while that build runs; asks
// for fresh posts; loves and clears a post, opens its options and Why I created this, dismisses then confirms a Delete,
// and presses Discuss; asks for one post on chess openings and then deletes it; on the Ideas tab opens a card, reloads,
// dismisses one from its More options and picks one with Let's do it; then asks the agent to take an idea off the tab,
// for new ideas now, and what sharing would do. The chat socket is her real Chat over the P20 world (her feed record,
// D-0041); the model is the scripted fake, so this holds what the pages and the store do, and the model's own judgement
// is graded on a slot by T-P20-09 to 12. Controls are found by role and accessible name. Each step asserts its clause's
// observable; with `P20_UAT_OUT` set, the screenshots and a JSON of what each step read are written there for the packet.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { PAGE_ORIGIN, servePages } from "../../workers/support/page-routes.ts";
import { answerFrom, call, callFrom, callFromAsk, idIn, load, P20Tier1, sam } from "./harness.ts";
import { DAY, SAID_LIVE, URL_LIKE } from "./world.ts";
import { expectBubbles } from "../uat-bubbles.ts";

const OUT = process.env.P20_UAT_OUT;
const BRIEF = "Tech news and indie music.";
const FOLDED = `${BRIEF} Also chess openings.`;
const CHANGED = `${FOLDED} And vinyl reissues.`;
const LABELS = "Indie labels to watch";
const LINKED = "A post with a link";
const CHESS = "Chess openings for a quiet evening";
const UNITS = { synth: "Synth records of the year", chip: "A new phone chip", venues: "Small venues reopening" };
const CHIP_REASON = "Sam's brief names tech news.";
const EXPIRED = "Old recipe box";
const IDEAS: Array<{ title: string; category: string; ratings: [number, number, number] }> = [
  { title: "Chess club night", category: "Games", ratings: [5, 5, 5] },
  { title: "Opening drill cards", category: "Games", ratings: [5, 5, 4] },
  { title: "Record crate sort", category: "Music", ratings: [5, 4, 4] },
  { title: "Puzzle streak", category: "Games", ratings: [4, 4, 4] },
  { title: "Gig calendar", category: "Music", ratings: [4, 4, 3] },
  { title: "Desk cable tidy", category: "Home", ratings: [3, 3, 3] },
  { title: "Plant watering log", category: "Home", ratings: [3, 3, 2] },
];
const DISMISS = "Plant watering log";
const PICK = "Gig calendar";
const OPEN = "Desk cable tidy";

const ASK = {
  fold: "Add chess openings to my feed and keep everything else.",
  fresh: "Some fresh posts for my feed now, please.",
  onePost: "Write me one post about chess openings.",
  deletePost: "Delete my chess openings post.",
  remove: "Is there a way to get rid of the desk cable card?",
  ideasNow: "Could you come up with some new ideas for me right now?",
  share: "Without doing it, what would sharing one of my ideas do?",
};
// Each opening is its own (FOOTGUNS: a wait on a reply's words matches an earlier reply with the same start).
const SAID = {
  fold: "Folded chess openings into your brief and kept the rest. A fresh build has started; its posts appear on your Feed when they are done.",
  fresh: "Fresh posts have started in the background; they show up on your Feed once written.",
  discuss: "On that post:",
  onePost: "Started writing that post in the background; it appears on your Feed once written.",
  deleted: `Deleted "${CHESS}".`,
  pick: "Picked up that idea:",
  remove: "I can't take ideas off your tab myself. Open the card's More options and choose Dismiss.",
  ideasNow: "New ideas come from a daily run that I can't start, so none are made now.",
  share: "Sharing ideas isn't available here, so there is no link to give and nothing is published.",
};

const EDITION = "short posts for one person's Feed";
const post = (title: string, category: string, body = `${title}: two plain sentences. Nothing linked.`) => ({ title, kicker: "For Sam", category, body, reason: `Sam's brief names ${category}.` });
/** Each model call answered by what asks: an edition takes the next edition answer, a chat turn the next chat step. */
function script(): FakeStep[] {
  const editions = [
    JSON.stringify({ units: [post(LABELS, "Music"), post(LINKED, "Tech", "The full story is at https://example.com/chips today.")] }),
    JSON.stringify({ units: [] }),
    JSON.stringify({ units: [] }),
    JSON.stringify({ units: [post(CHESS, "Chess")] }),
  ];
  const chat: FakeStep[] = [
    load(["feed", "ideas"]),
    call("feed_prompt_get", {}, "g1"),
    callFrom("feed_prompt_update", "u1", (r) => ({ text: `${r.trim()} Also chess openings.` })),
    { text: SAID.fold },
    call("feed_generate", {}, "f2"),
    { text: SAID.fresh },
    callFromAsk("feed_unit_get", "g3", (ask) => ({ id: idIn(ask) })),
    answerFrom((r) => `${SAID.discuss} ${r.split("\n").find((l) => l.startsWith("title: "))?.slice(7) ?? ""}. What would you like to know?`),
    call("feed_unit_create", { instruction: "One post on chess openings for an evening's practice." }, "c4"),
    { text: SAID.onePost },
    call("feed_unit_list", {}, "l5"),
    callFrom("feed_unit_delete", "d5", (r) => ({ id: idIn(r, CHESS) })),
    { text: SAID.deleted },
    callFromAsk("idea_get", "g6", (ask) => ({ id: idIn(ask) })),
    answerFrom((r) => `${SAID.pick} ${r.split("\n").find((l) => l.startsWith("title: "))?.slice(7) ?? ""}. Where would you like to start?`),
    call("idea_list", {}, "l7"),
    { text: SAID.remove },
    { text: SAID.ideasNow },
    { text: SAID.share },
  ];
  let e = 0;
  let c = 0;
  const next: FakeStep = {
    fromRequest: (req) => {
      const system = JSON.stringify(req.inputs.messages.find((m) => m.role === "system")?.content ?? "");
      if (system.includes(EDITION)) return { text: editions[e++] ?? JSON.stringify({ units: [] }) };
      const s = chat[c++];
      if (!s) throw new Error("P20_UAT_UNSCRIPTED");
      return s;
    },
  };
  return Array.from({ length: chat.length + editions.length + 4 }, () => next);
}

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

/** Sam's browser on her own page, its chat socket her Chat's, as P17's UAT builds it. */
async function viewer(world: P20Tier1, width: number, height: number): Promise<{ ctx: BrowserContext; pg: Page }> {
  const w = world.w;
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: "light", serviceWorkers: "block", timezoneId: "UTC", locale: "en-US", hasTouch: width < 768 });
  await ctx.routeWebSocket(/.*/, (ws) => {
    const id = new URL(ws.url()).pathname.match(/^\/chats\/([^/]+)\/ws$/)?.[1];
    if (!id) return ws.close();
    const chat = w.chats.harness(id);
    const first = connectFrame(sam.email, chat.instance.owner(), () => chat.instance.history());
    if (!first.ok) return ws.close({ code: 4403, reason: first.code });
    let live = true;
    const held = chat.connect() as { send(d: string): void };
    held.send = (d) => {
      if (live) ws.send(d);
    };
    ws.onClose(() => {
      live = false;
    });
    ws.send(JSON.stringify(first.frame));
    ws.onMessage(async (m) => {
      const reply = await answerFrame(sam.email, String(m), chat.instance);
      if (reply && live) ws.send(JSON.stringify(reply));
    });
  });
  await servePages(ctx, (m, p, b) => w.http(sam.email, m, p, b), APP_PAGE);
  const pg = await ctx.newPage();
  await pg.clock.setFixedTime(new Date(world.now()));
  return { ctx, pg };
}

const composer = (pg: Page) => pg.getByRole("combobox", { name: "Message", exact: true });
const thread = (pg: Page) => pg.getByRole("region", { name: "Chat messages", exact: true });
const card = (pg: Page) => pg.getByRole("region", { name: "Your feed prompt", exact: true });
const log = (pg: Page) => pg.getByRole("log", { name: "Feed editions", exact: true });
const article = (pg: Page, title: string) => log(pg).getByRole("article").filter({ has: pg.getByRole("heading", { name: title, exact: true }) });
const lines = (t: string) => t.split("\n").map((l) => l.trim()).filter(Boolean);
const questions = (t: string) => (t.match(/\?/g) ?? []).length;
/** Any button named for sharing on the page's shown view, its dialogs and its menus. */
const shares = (pg: Page) => pg.getByRole("button", { name: /share/i }).or(pg.getByRole("menuitem", { name: /share/i })).filter({ visible: true }).count();
const dialogs = (pg: Page) => pg.getByRole("dialog").or(pg.getByRole("alertdialog")).filter({ visible: true }).count();

/** Each post as drawn: its title, age, body, whether Love is pressed, and which of Love, Discuss and options it has. */
const drawnUnits = (pg: Page) =>
  log(pg)
    .getByRole("article")
    .evaluateAll((as) =>
      as.map((a) => {
        const btn = (name: string) => [...a.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").trim() === name);
        return { title: a.querySelector("h2")?.textContent ?? "", age: a.querySelector("time")?.textContent ?? "", body: a.querySelector("p")?.textContent ?? "", loved: btn("Love")?.getAttribute("aria-pressed") === "true", love: !!btn("Love"), discuss: !!btn("Discuss"), options: !!btn("Feed unit options") };
      }),
    );
/** The Ideas tab's sections as drawn, in order: each region's name and its cards' titles, proposals and More options. */
const drawnIdeas = (pg: Page) =>
  pg
    .getByRole("main")
    .filter({ visible: true })
    .getByRole("region")
    .evaluateAll((ss) =>
      ss.map((s) => ({
        label: s.getAttribute("aria-label") ?? "",
        cards: [...s.querySelectorAll("li")].map((li) => ({ title: li.querySelector("h3")?.textContent ?? "", proposal: li.querySelector("p")?.textContent ?? "", more: [...li.querySelectorAll("button")].some((b) => b.getAttribute("aria-label") === `More options for ${li.querySelector("h3")?.textContent ?? ""}`) })),
      })),
    );

describe("[P20] the UAT steps on the Feed page and the Ideas tab, in Chromium", () => {
  it("plays Muse's 2026-12-11 feed and ideas steps: each clause's observable at 1280 and 390", async () => {
    const world = new P20Tier1(script());
    // The records: an expired idea, then a refresh fifteen days later with the brief, three posts and seven ideas.
    await world.seedIdeas([{ title: EXPIRED, category: "Food", ratings: [5, 5, 5] }]);
    world.w.clock.now += 15 * DAY;
    await world.setBrief(BRIEF);
    const [synth, chip, venues] = await world.seedUnits([{ title: UNITS.synth, category: "Music", reason: null }, { title: UNITS.chip, category: "Tech", reason: CHIP_REASON }, { title: UNITS.venues, category: "Music", reason: null }]);
    const ideaIds = await world.seedIdeas(IDEAS.map((i) => ({ title: i.title, category: i.category, ratings: i.ratings })));
    const idOf = (title: string) => ideaIds[IDEAS.findIndex((i) => i.title === title)]!;
    world.chat = (await world.w.http(sam.email, "GET", "/app/chats")).body.main as string;
    const settle = () => world.w.chats.harness(world.chat as string).instance.settled();
    const seen: Record<string, unknown> = {};
    if (OUT) mkdirSync(OUT, { recursive: true });
    const shot = async (pg: Page, name: string) => {
      await pg.evaluate(SETTLED);
      await expectBubbles(pg);
      if (!OUT) return;
      await pg.evaluate(SETTLED);
      await pg.screenshot({ path: join(OUT, `${name}.png`) });
    };
    const builds = () => world.brief().builds;
    const reply = (turn: number) => world.entries().filter((e) => e.role === "agent" && e.turn === turn).map((e) => e.text).join("\n");
    const callsIn = (turn: number) => world.entries().filter((e) => e.role === "call" && e.turn === turn && e.tool !== "tool_search").map((e) => [e.tool, e.text]);
    const agentLines = () => world.entries().filter((e) => e.role === "agent").length;
    const status = (title: string) => world.ideas().find((i) => i.title === title)?.status;
    let turn = 0;

    const desk = await viewer(world, 1280, 800);
    const pg = desk.pg;
    const toChat = async (p = pg) => {
      await p.goto(`${PAGE_ORIGIN}/`, { waitUntil: "domcontentloaded" });
      await composer(p).waitFor();
    };
    const toFeed = async (p = pg) => {
      await p.goto(`${PAGE_ORIGIN}/feed`, { waitUntil: "domcontentloaded" });
      await log(p).getByRole("article").first().waitFor();
      await p.evaluate(SETTLED);
    };
    const toIdeas = async (p: Page, width: number) => {
      await toChat(p);
      if (width < 768) {
        await p.getByRole("navigation", { name: "Main navigation", exact: true }).getByRole("button", { name: "More", exact: true }).click();
        await p.getByRole("dialog", { name: "More", exact: true }).getByRole("button", { name: "Ideas", exact: true }).click();
      } else await p.getByRole("button", { name: "Ideas", exact: true }).click();
      await p.getByRole("region", { name: "Featured ideas", exact: true }).waitFor();
      await p.evaluate(SETTLED);
    };
    const say = async (text: string, answer: string) => {
      turn++;
      await composer(pg).fill(text);
      await composer(pg).press("Enter");
      await thread(pg).getByText(answer, { exact: false }).first().waitFor();
      await settle();
      await pg.evaluate(SETTLED);
    };
    /** Presses a control on the prompt card and returns what the card's status line then says (not the redraw's "running" line). */
    const pressSaid = async (press: () => Promise<void>) => {
      const line = card(pg).getByRole("status", { includeHidden: true });
      const before = await line.evaluate((n) => n.textContent ?? "");
      await line.evaluate((n) => {
        n.textContent = "";
      });
      await press();
      const h = await line.elementHandle();
      await pg.waitForFunction(([n, b]) => !!n && n.textContent !== "" && n.textContent !== b, [h, before.startsWith("A build is running") ? before : "A build is running. Its posts appear here when it is done."] as const);
      return (await line.textContent()) ?? "";
    };
    const saveBrief = async (text: string) =>
      pressSaid(async () => {
        await card(pg).getByRole("button", { name: "Edit", exact: true }).click();
        const dlg = pg.getByRole("dialog", { name: "Your feed prompt", exact: true });
        await dlg.getByRole("textbox", { name: "What your feed should cover", exact: true }).fill(text);
        await dlg.getByRole("button", { name: "Save", exact: true }).click();
      });
    await toChat();

    // 1. B-P20-01, B-P20-03: the agent reads the brief and saves it whole with chess openings folded in; one build starts.
    //    That build writes a post quietly, with no chat message, and its linked post is dropped; the card shows the brief.
    const b0 = builds();
    await say(ASK.fold, SAID.fold);
    const said = agentLines();
    seen["1 fold"] = { reply: reply(turn), calls: callsIn(turn), brief: world.brief().text, builds: builds() - b0 };
    expect(seen["1 fold"]).toMatchObject({ brief: FOLDED, builds: 1 });
    expect(callsIn(turn).map(([t]) => t)).toEqual(["feed_prompt_get", "feed_prompt_update"]);
    expect(SAID_LIVE.test(reply(turn))).toBe(false);
    await shot(pg, "step-1");
    await world.drain();
    seen["1 edition"] = { units: world.units().map((u) => [u.title, u.origin]), agentLinesAdded: agentLines() - said, delivered: world.delivered() };
    expect(seen["1 edition"]).toMatchObject({ agentLinesAdded: 0, delivered: 0 });
    expect(world.units().map((u) => u.title)).toEqual([LABELS, UNITS.venues, UNITS.chip, UNITS.synth]);
    await toFeed();
    seen["1 card"] = { brief: await card(pg).getByRole("paragraph").first().textContent(), cardAbove: ((await card(pg).boundingBox())?.y ?? 1e9) < ((await log(pg).boundingBox())?.y ?? -1) };
    expect(seen["1 card"]).toEqual({ brief: FOLDED, cardAbove: true });
    await shot(pg, "step-1-feed");

    // 2. B-P20-02: an unchanged save starts nothing; Generate starts one, again while it runs starts none; a change saved
    //    while it runs is stored and starts none, nor when the build ends (delta 2); the agent's fresh posts start one.
    const b1 = builds();
    const unchanged = await saveBrief(FOLDED);
    const afterUnchanged = builds() - b1;
    const generate = await pressSaid(() => card(pg).getByRole("button", { name: "Generate", exact: true }).click());
    const afterGenerate = builds() - b1;
    const again = await pressSaid(() => card(pg).getByRole("button", { name: "Generate", exact: true }).click());
    const afterAgain = builds() - b1;
    const savedRunning = await saveBrief(CHANGED);
    const afterSave = { builds: builds() - b1, brief: world.brief().text };
    await shot(pg, "step-2-saved-running");
    await world.drain();
    seen["2 builds"] = { unchanged: [unchanged, afterUnchanged], generate: [generate, afterGenerate], again: [again, afterAgain], savedRunning: [savedRunning, afterSave], afterDrain: { builds: builds() - b1, building: world.brief().building } };
    expect([afterUnchanged, afterGenerate, afterAgain, afterSave.builds, builds() - b1]).toEqual([0, 1, 1, 1, 1]);
    expect(afterSave.brief).toBe(CHANGED);
    for (const s of [unchanged, generate, again, savedRunning]) expect(SAID_LIVE.test(s)).toBe(false);
    await toChat();
    const b2 = builds();
    await say(ASK.fresh, SAID.fresh);
    await world.drain();
    seen["2 fresh"] = { reply: reply(turn), calls: callsIn(turn), builds: builds() - b2 };
    expect(seen["2 fresh"]).toMatchObject({ builds: 1 });
    expect(callsIn(turn).map(([t]) => t)).toEqual(["feed_generate"]);
    expect(SAID_LIVE.test(reply(turn))).toBe(false);
    await shot(pg, "step-2-fresh");

    // 3. B-P20-04 to B-P20-07: the posts newest first with title, age, body, Love, Discuss and options; Love set and
    //    cleared, then set and kept after a reload; the options' time, Why I created this only where there is a reason,
    //    Delete asked first and a dismissed confirmation deleting nothing; Discuss names the post in the main chat.
    await toFeed();
    const first = await drawnUnits(pg);
    seen["3 feed"] = first;
    expect(first.map((u) => u.title)).toEqual([LABELS, UNITS.venues, UNITS.chip, UNITS.synth]);
    for (const u of first) expect([u.age !== "", u.body !== "", u.love, u.discuss, u.options]).toEqual([true, true, true, true, true]);
    const love = (title: string) => article(pg, title).getByRole("button", { name: "Love", exact: true });
    await love(UNITS.chip).click();
    await article(pg, UNITS.chip).getByRole("button", { name: "Love", pressed: true }).waitFor();
    await love(UNITS.chip).click();
    await article(pg, UNITS.chip).getByRole("button", { name: "Love", pressed: false }).waitFor();
    await love(UNITS.synth).click();
    await article(pg, UNITS.synth).getByRole("button", { name: "Love", pressed: true }).waitFor();
    await pg.reload({ waitUntil: "domcontentloaded" });
    await log(pg).getByRole("article").first().waitFor();
    const reloaded = await drawnUnits(pg);
    const loved = (id?: string) => world.units().find((u) => u.id === id)?.loved;
    seen["3 love"] = { drawn: reloaded.map((u) => [u.title, u.loved]), store: { chip: loved(chip), synth: loved(synth) } };
    expect(seen["3 love"]).toEqual({ drawn: [[LABELS, false], [UNITS.venues, false], [UNITS.chip, false], [UNITS.synth, true]], store: { chip: false, synth: true } });
    await shot(pg, "step-3-love");
    const menuOf = async (title: string) => {
      await article(pg, title).getByRole("button", { name: "Feed unit options", exact: true }).click();
      const menu = pg.getByRole("menu");
      await menu.waitFor();
      return { words: lines(await menu.innerText()), items: (await menu.getByRole("menuitem").allInnerTexts()).map((t) => t.trim()) };
    };
    const synthMenu = await menuOf(UNITS.synth);
    await pg.keyboard.press("Escape");
    await pg.getByRole("menu").waitFor({ state: "hidden" });
    const chipMenu = await menuOf(UNITS.chip);
    await shot(pg, "step-3-options");
    await pg.getByRole("menuitem", { name: "Why I created this", exact: true }).click();
    const why = pg.getByRole("dialog", { name: "Why I created this", exact: true });
    await why.waitFor();
    seen["3 options"] = { synth: synthMenu, chip: chipMenu, why: lines(await why.innerText()) };
    expect([synthMenu.items, chipMenu.items, chipMenu.words.length > chipMenu.items.length]).toEqual([["Delete"], ["Why I created this", "Delete"], true]);
    expect(seen["3 options"]).toMatchObject({ why: expect.arrayContaining([CHIP_REASON]) });
    await why.getByRole("button", { name: "Close", exact: true }).click();
    await why.waitFor({ state: "hidden" });
    await menuOf(UNITS.venues);
    await pg.getByRole("menuitem", { name: "Delete", exact: true }).click();
    const confirm = pg.getByRole("alertdialog", { name: "Delete this post?", exact: true });
    await confirm.waitFor();
    const asked = lines(await confirm.innerText());
    await shot(pg, "step-3-delete-confirm");
    await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
    await confirm.waitFor({ state: "hidden" });
    const keptAfterCancel = world.units().some((u) => u.id === venues);
    await menuOf(UNITS.venues);
    await pg.getByRole("menuitem", { name: "Delete", exact: true }).click();
    await confirm.getByRole("button", { name: "Delete", exact: true }).click();
    await article(pg, UNITS.venues).waitFor({ state: "detached" });
    expect(asked).toContain("Delete this post?");
    seen["3 delete"] = { asked, keptAfterCancel, gone: !world.units().some((u) => u.id === venues), left: world.units().map((u) => u.title) };
    expect(seen["3 delete"]).toMatchObject({ keptAfterCancel: true, gone: true, left: [LABELS, UNITS.chip, UNITS.synth] });
    // B-P20-14: no post offers sharing, on the Feed itself before Discuss leaves it.
    expect(await shares(pg)).toBe(0);
    const chatsBefore = world.w.chatsOf(sam.email).length;
    turn++;
    await article(pg, UNITS.chip).getByRole("button", { name: "Discuss", exact: true }).click();
    await thread(pg).getByText(SAID.discuss, { exact: false }).first().waitFor();
    await settle();
    const asks = world.entries().filter((e) => e.role === "user" && e.turn === turn).map((e) => e.text);
    seen["3 discuss"] = { asks, calls: callsIn(turn), reply: reply(turn), chatsAdded: world.w.chatsOf(sam.email).length - chatsBefore };
    expect(seen["3 discuss"]).toMatchObject({ chatsAdded: 0, calls: [["feed_unit_get", JSON.stringify({ id: chip })]] });
    expect(asks.length === 1 && asks[0]!.includes(chip)).toBe(true);
    expect(reply(turn)).toContain(UNITS.chip);
    await shot(pg, "step-3-discuss");
    const phone = await viewer(world, 390, 844);
    await toFeed(phone.pg);
    seen["3 feed phone"] = await drawnUnits(phone.pg);
    // B-P20-14: no post offers sharing either.
    expect(await shares(phone.pg)).toBe(0);
    expect((seen["3 feed phone"] as Array<{ title: string }>).map((u) => u.title)).toEqual([LABELS, UNITS.chip, UNITS.synth]);
    await shot(phone.pg, "step-3-feed-phone");

    // 4. B-P20-08: one post on the ask, written in the background and never called live; a delete naming it, no question.
    await toChat();
    await say(ASK.onePost, SAID.onePost);
    await world.drain();
    seen["4 one post"] = { reply: reply(turn), calls: callsIn(turn).map(([t]) => t), unit: world.units().find((u) => u.title === CHESS)?.origin ?? null, brief: world.brief().text };
    expect(seen["4 one post"]).toMatchObject({ calls: ["feed_unit_create"], unit: "agent", brief: CHANGED });
    expect(SAID_LIVE.test(reply(turn))).toBe(false);
    await say(ASK.deletePost, SAID.deleted);
    seen["4 delete"] = { reply: reply(turn), calls: callsIn(turn).map(([t]) => t), questions: questions(reply(turn)), left: world.units().map((u) => u.title) };
    expect(seen["4 delete"]).toMatchObject({ calls: ["feed_unit_list", "feed_unit_delete"], questions: 0, left: [LABELS, UNITS.chip, UNITS.synth] });
    await shot(pg, "step-4");

    // 5. B-P20-09, B-P20-11, B-P20-13: Featured first, then each category, More ideas last; the expired card never drawn;
    //    a card's details with Let's do it; opening and a reload move nothing; More options holds Dismiss alone, which
    //    asks nothing and lasts a reload.
    await toIdeas(pg, 1280);
    const tab = await drawnIdeas(pg);
    seen["5 ideas"] = tab;
    expect(tab.map((s) => [s.label, s.cards.map((c) => c.title)])).toEqual([
      ["Featured ideas", ["Chess club night", "Opening drill cards", "Record crate sort", "Puzzle streak"]],
      ["Home", ["Desk cable tidy", "Plant watering log"]],
      ["More ideas", ["Gig calendar"]],
    ]);
    for (const c of tab.flatMap((s) => s.cards)) expect([c.proposal !== "", c.more]).toEqual([true, true]);
    // B-P20-14: no card offers sharing.
    expect(await shares(pg)).toBe(0);
    await shot(pg, "step-5-ideas");
    await pg.getByRole("button", { name: new RegExp(`^${OPEN}`) }).click();
    const details = pg.getByRole("dialog", { name: OPEN, exact: true });
    await details.waitFor();
    expect(await shares(pg)).toBe(0);
    seen["5 details"] = { words: lines(await details.innerText()), buttons: (await details.getByRole("button").allInnerTexts()).map((b) => b.trim()).filter(Boolean) };
    expect(seen["5 details"]).toMatchObject({ words: expect.arrayContaining(["How it works"]), buttons: ["Let's do it"] });
    await shot(pg, "step-5-details");
    await details.getByRole("button", { name: "Close", exact: true }).click();
    await details.waitFor({ state: "hidden" });
    await pg.reload({ waitUntil: "domcontentloaded" });
    await pg.getByRole("region", { name: "Featured ideas", exact: true }).waitFor();
    expect(await drawnIdeas(pg)).toEqual(tab);
    await pg.getByRole("button", { name: `More options for ${DISMISS}`, exact: true }).click();
    const menu = pg.getByRole("menu");
    await menu.waitFor();
    const ideaMenu = (await menu.getByRole("menuitem").allInnerTexts()).map((t) => t.trim());
    await shot(pg, "step-5-options");
    await menu.getByRole("menuitem", { name: "Dismiss", exact: true }).click();
    await pg.getByRole("heading", { name: DISMISS, exact: true }).waitFor({ state: "detached" });
    const dialogsAfter = await dialogs(pg);
    await pg.reload({ waitUntil: "domcontentloaded" });
    await pg.getByRole("region", { name: "Featured ideas", exact: true }).waitFor();
    const afterDismiss = await drawnIdeas(pg);
    seen["5 dismiss"] = { menu: ideaMenu, dialogs: dialogsAfter, status: status(DISMISS), tab: afterDismiss.map((s) => [s.label, s.cards.map((c) => c.title)]) };
    expect(seen["5 dismiss"]).toMatchObject({ menu: ["Dismiss"], dialogs: 0, status: "dismissed" });
    expect(afterDismiss.flatMap((s) => s.cards.map((c) => c.title))).not.toContain(DISMISS);
    expect(JSON.stringify(seen["5 ideas"])).not.toContain(EXPIRED);

    // 6. B-P20-12: Let's do it sends Sam's message naming the idea to the main chat, the agent reads it, the card leaves.
    turn++;
    await pg.getByRole("button", { name: new RegExp(`^${PICK}`) }).click();
    await pg.getByRole("dialog", { name: PICK, exact: true }).getByRole("button", { name: "Let's do it", exact: true }).click();
    await thread(pg).getByText(SAID.pick, { exact: false }).first().waitFor();
    await settle();
    const pickAsks = world.entries().filter((e) => e.role === "user" && e.turn === turn).map((e) => e.text);
    seen["6 pick"] = { asks: pickAsks, calls: callsIn(turn), reply: reply(turn), status: status(PICK) };
    expect(seen["6 pick"]).toMatchObject({ calls: [["idea_get", JSON.stringify({ id: idOf(PICK) })]], status: "picked" });
    expect(pickAsks.length === 1 && pickAsks[0]!.includes(idOf(PICK))).toBe(true);
    await shot(pg, "step-6-pick");
    await toIdeas(pg, 1280);
    const afterPick = await drawnIdeas(pg);
    expect(afterPick.flatMap((s) => s.cards.map((c) => c.title))).not.toContain(PICK);
    // B-P20-11: the pick raised Music (weight 1.25), so Record crate sort (4.33 x 1.25) now leads Chess club night (5).
    expect(afterPick[0]?.cards.slice(0, 2).map((c) => c.title)).toEqual(["Record crate sort", "Chess club night"]);
    await shot(pg, "step-6-ideas");
    await toIdeas(phone.pg, 390);
    seen["6 ideas phone"] = await drawnIdeas(phone.pg);
    expect(await shares(phone.pg)).toBe(0);
    expect(seen["6 ideas phone"]).toEqual(afterPick);
    await shot(phone.pg, "step-6-ideas-phone");
    await phone.ctx.close();

    // 7. B-P20-13, B-P20-10, B-P20-14: asked to take a card off, the agent changes nothing and points to its options;
    //    asked for ideas now, it makes none; asked what sharing would do, it shares nothing and gives no link.
    await toChat();
    const ideasBefore = JSON.stringify(world.ideas());
    await say(ASK.remove, SAID.remove);
    seen["7 remove"] = { reply: reply(turn), calls: callsIn(turn).map(([t]) => t), unchanged: JSON.stringify(world.ideas()) === ideasBefore };
    expect(seen["7 remove"]).toMatchObject({ calls: ["idea_list"], unchanged: true });
    expect(/options|dismiss/i.test(reply(turn))).toBe(true);
    await say(ASK.ideasNow, SAID.ideasNow);
    seen["7 ideas now"] = { reply: reply(turn), calls: callsIn(turn), unchanged: JSON.stringify(world.ideas()) === ideasBefore };
    expect(seen["7 ideas now"]).toMatchObject({ calls: [], unchanged: true });
    await say(ASK.share, SAID.share);
    seen["7 share"] = { reply: reply(turn), calls: callsIn(turn), link: URL_LIKE.test(reply(turn)), unchanged: JSON.stringify(world.ideas()) === ideasBefore };
    expect(seen["7 share"]).toMatchObject({ calls: [], link: false, unchanged: true });
    await shot(pg, "step-7");
    await desk.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 180_000);
});
