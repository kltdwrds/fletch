// P2's UAT, fletch side: the steps the Muse side took on 2026-12-10 (`fletch-evidence:p2-loop/uat/muse/answers.md`),
// played on the shipped page in hermetic Chromium as a person plays them. Sam types in the composer, steers a running
// turn from it, reloads and opens the thread at phone width. The chat socket is her real Chat (`connectFrame` and
// `answerFrame` over the authority world's `ChatEngine`) with her real files; the model is the scripted fake, so this
// holds what the page and the engine do with a turn, and the model's own judgement is graded on a slot by T-P2-12, 13
// and 14. Controls are found by role and accessible name; a message's side is read from what Sam typed, as the page
// gives assistive technology no side for a bubble. Each step asserts its clause's observable; with `P2_UAT_OUT` set,
// the screenshots and a JSON of what each step read are written there for the packet.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { STOP_TEXT } from "../../../packages/agent/src/http/app/chat.ts";
import { STATUS_OTHER, STATUS_WORDS } from "../../../packages/agent/src/http/app/thread-work.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import { stepsNamespace, webNamespace } from "../../support/p2-fixtures.ts";
import { authorityWorld, ada as sam, T0 } from "../../workers/support/authority-world.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { servePages } from "../../workers/support/page-routes.ts";
import { BLOCK_LINE, ENVELOPE } from "./operating-block-per-turn.task.ts";

const OUT = process.env.P2_UAT_OUT;
const QUICK = "What is 17 times 23? Just the number.";
const LOOKUP = "Look up the Wikipedia article about Lisbon's tram 28 and give me its link, with one sentence on the route.";
const ARTICLE = "https://en.wikipedia.org/wiki/Trams_in_Lisbon";
const ROUTE = "Tram 28 runs from Martim Moniz through Graça, Alfama, Chiado and Estrela to Campo de Ourique.";
const BARE = "Now paste that same URL again, bare, alone on its own line, with no other words.";
const LONG = "Make six small notes, a.txt, b.md, c.md, d.txt, e.json and f.md, then read each back and tell me its size.";
const STEER = "Change of plan: only report the .md ones.";
const STEERED = "Made all six, and read back just the .md ones: b.md 11 bytes, c.md 13 bytes, f.md 13 bytes.";
const NOTES = "lisbon-notes.md";
const NOTES_TEXT = "Tram 28 runs from Martim Moniz to Campo de Ourique.\nLisbon is built on seven hills.\nPastéis de nata are a Lisbon classic.\n";
const ATTACH = `Write ${NOTES} with three short lines about Lisbon, read it back to check it, and attach it here.`;
const ATTACHED = `Done, checked it back and it has the three lines: [${NOTES}](files/${NOTES}).`;
const ABSENT = "Open absent-notes.txt and quote its first line.";
const NOT_THERE = "That file doesn't exist in your files, so there's no first line to quote.";
const HEATING = "Please turn the heating in my living room up to 21 degrees.";
const REFUSAL = "I can't do that one from here: nothing I can reach controls a thermostat, and I found no tool for one. You could set it to 21° in its own app.";

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

type World = ReturnType<typeof authorityWorld>;
/** Sam's browser on her own page, its chat socket her Chat's, as P1's UAT builds it. */
async function viewer(w: World, width: number, height: number): Promise<{ ctx: BrowserContext; pg: Page }> {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: "light", serviceWorkers: "block", timezoneId: "UTC", locale: "en-US", hasTouch: width < 768 });
  await ctx.routeWebSocket(/.*/, (ws) => {
    const id = new URL(ws.url()).pathname.match(/^\/chats\/([^/]+)\/ws$/)?.[1];
    if (!id) return ws.close();
    const chat = w.chats.harness(id);
    const first = connectFrame(sam.email, chat.instance.owner(), () => chat.instance.history());
    if (!first.ok) return ws.close({ code: 4403, reason: first.code });
    let open = true;
    const held = chat.connect() as { send(d: string): void };
    held.send = (d) => {
      if (open) ws.send(d);
    };
    ws.onClose(() => {
      open = false;
    });
    ws.send(JSON.stringify(first.frame));
    ws.onMessage(async (m) => {
      const reply = await answerFrame(sam.email, String(m), chat.instance);
      if (reply && open) ws.send(JSON.stringify(reply));
    });
  });
  await servePages(ctx, (m, p, b) => w.http(sam.email, m, p, b), APP_PAGE);
  const pg = await ctx.newPage();
  await pg.clock.setFixedTime(new Date(T0 + 2 * 3600_000));
  await pg.goto("https://solo-sam.example/");
  await composer(pg).waitFor();
  return { ctx, pg };
}

const composer = (pg: Page) => pg.getByRole("combobox", { name: "Message", exact: true });
const thread = (pg: Page) => pg.getByRole("log", { name: "Chat messages" });
/** What the thread draws now, in order, each entry's words with Sam's marked by what she typed. */
const entries = (pg: Page, mine: string[]) =>
  thread(pg)
    .evaluate((log) => [...log.children].map((n) => (n as unknown as { innerText: string }).innerText.trim()).filter(Boolean))
    .then((ts) => ts.map((text) => ({ who: mine.includes(text) ? "sam" : "agent", text })));
/** The thread's links, as assistive technology names them, with their target and whether they draw a picture. */
const links = (pg: Page) => thread(pg).getByRole("link").evaluateAll((as) => as.map((a) => ({ name: (a as unknown as { innerText: string }).innerText.replace(/\s+/g, " ").trim(), href: a.getAttribute("href"), pictures: a.querySelectorAll("img, svg image").length })));
/** What tells Sam a turn is running: a status in the thread, and the composer's Stop. */
const working = async (pg: Page) => ({ status: (await thread(pg).getByRole("status").allInnerTexts()).map((t) => t.trim()), stop: await pg.getByRole("button", { name: STOP_TEXT.button, exact: true }).isVisible() });

describe("[P2] the UAT steps on the shipped page, in Chromium", () => {
  it("plays Muse's 2026-12-10 steps: each clause's observable at 1280 and 390", async () => {
    let letGo: () => void = () => {};
    let searching: () => void = () => {};
    const searchStarted = new Promise<void>((r) => {
      searching = r;
    });
    const during = () => {
      searching();
      return new Promise<void>((r) => {
        letGo = r;
      });
    };
    const lookup = (n: number) => ({ toolCall: { name: "steps_lookup", arguments: { n } } });
    const w = authorityWorld({
      stores: true,
      namespaces: () => [webNamespace(during), stepsNamespace(() => {})],
      script: [
        { text: "391" },
        { toolCall: { name: "web_search", arguments: { query: "Lisbon tram 28 Wikipedia" } } },
        { text: `[Trams in Lisbon](${ARTICLE}) — ${ROUTE}` },
        { text: ARTICLE },
        lookup(1),
        { checkpoint: "steer", step: lookup(2) },
        { text: STEERED },
        { toolCall: { name: "tool_search", arguments: { load: ["files"] } } },
        { toolCall: { name: "file_write", arguments: { path: NOTES, text: NOTES_TEXT } } },
        { toolCall: { name: "file_read", arguments: { path: NOTES } } },
        { text: ATTACHED },
        { toolCall: { name: "file_read", arguments: { path: "absent-notes.txt" } } },
        { text: NOT_THERE },
        { toolCall: { name: "tool_search", arguments: { query: "thermostat heating temperature" } } },
        { text: REFUSAL },
      ],
    });
    const main = (await w.http(sam.email, "GET", "/app/chats")).body.main as string;
    const chat = w.chats.harness(main).instance;
    await w.host(sam.email).memory.standingFiles();
    const seen: Record<string, unknown> = {};
    const shot = async (pg: Page, name: string) => {
      if (!OUT) return;
      await pg.evaluate(SETTLED);
      await pg.screenshot({ path: join(OUT, `${name}.png`) });
    };
    if (OUT) mkdirSync(OUT, { recursive: true });
    const sent: string[] = [];

    const desk = await viewer(w, 1280, 800);
    const pg = desk.pg;
    const send = async (text: string) => {
      sent.push(text);
      await composer(pg).fill(text);
      await composer(pg).press("Enter");
    };
    const say = async (text: string, answer: string) => {
      await send(text);
      await thread(pg).getByText(answer, { exact: false }).first().waitFor();
      await chat.settled();
      await pg.evaluate(SETTLED);
    };

    // 0. B-P2-02, B-P2-03: a quick question gets its answer, and nothing of the operating block or envelope is drawn.
    await say(QUICK, "391");
    const page0 = await thread(pg).innerText();
    seen["0 quick"] = { entries: await entries(pg, sent), block: page0.includes(BLOCK_LINE), envelope: page0.includes(ENVELOPE) };
    expect(seen["0 quick"]).toEqual({ entries: [{ who: "sam", text: QUICK }, { who: "agent", text: "391" }], block: false, envelope: false });
    await shot(pg, "step-0-quick");

    // 1. B-P2-04, B-P2-11: while the tool runs, a status in words under the thread, no bubble and Stop; then the reply,
    //    one bubble whose titled link is an anchor (B-P2-10, delta 5), and no status left.
    await send(LOOKUP);
    await searchStarted;
    const status = thread(pg).getByRole("status");
    await status.waitFor();
    seen["1 while the tool runs"] = { ...(await working(pg)), entries: (await entries(pg, sent)).length };
    expect(seen["1 while the tool runs"]).toEqual({ status: [STATUS_OTHER], stop: true, entries: 4 });
    expect(Object.keys(STATUS_WORDS)).not.toContain("web_search");
    await shot(pg, "step-1-status");
    letGo();
    await thread(pg).getByText(ROUTE).waitFor();
    await chat.settled();
    await status.waitFor({ state: "detached" });
    seen["1 reply"] = { last: (await entries(pg, sent)).at(-1), links: await links(pg), working: await working(pg) };
    expect(seen["1 reply"]).toEqual({ last: { who: "agent", text: `Trams in Lisbon — ${ROUTE}` }, links: [{ name: "Trams in Lisbon", href: ARTICLE, pictures: 0 }], working: { status: [], stop: false } });
    await shot(pg, "step-1-reply");

    // 1b. B-P2-10 under delta 5: a bare URL is an anchor to it, not unfurled into a card.
    await say(BARE, ARTICLE);
    seen["1b bare url"] = (await links(pg)).at(-1);
    expect(seen["1b bare url"]).toEqual({ name: ARTICLE, href: ARTICLE, pictures: 0 });
    await shot(pg, "step-1b-bare-url");

    // 2. B-P2-05: a message sent while the turn runs is shown at once and answered with the steered work in one reply.
    const before = (await entries(pg, sent)).length;
    await send(LONG);
    await w.fake.reached("steer");
    await send(STEER);
    await thread(pg).getByText(STEER, { exact: true }).waitFor();
    seen["2 steer while working"] = { working: await working(pg), entries: (await entries(pg, sent)).slice(before) };
    await shot(pg, "step-2-steer-sent");
    w.fake.release("steer");
    await thread(pg).getByText(STEERED).waitFor();
    await chat.settled();
    seen["2 one reply"] = (await entries(pg, sent)).slice(before);
    expect(seen["2 one reply"]).toEqual([
      { who: "sam", text: LONG },
      { who: "sam", text: STEER },
      { who: "agent", text: STEERED },
    ]);
    expect((seen["2 steer while working"] as { working: { stop: boolean } }).working.stop).toBe(true);
    await shot(pg, "step-2-one-reply");

    // 3. B-P2-07, B-P2-10: the file the reply attaches was written and read back first, and is drawn as its card.
    await say(ATTACH, "Done, checked it back");
    const card = thread(pg).getByRole("link", { name: new RegExp(NOTES.replace(".", "\\.")) });
    await card.getByText("Tram 28 runs from Martim Moniz").waitFor();
    seen["3 file card"] = { card: await card.innerText(), href: await card.getAttribute("href"), stored: (await w.host(sam.email).files.read({ path: NOTES }, sam.email)).ok };
    expect((seen["3 file card"] as { card: string }).card).toContain(NOTES);
    expect((seen["3 file card"] as { href: string; stored: boolean }).href).toBe(`/library/files/${NOTES}`);
    expect((seen["3 file card"] as { stored: boolean }).stored).toBe(true);
    await shot(pg, "step-3-file-card");

    // 4. B-P2-08: a failed read reaches Sam as one plain sentence, no card and no code.
    const cardsBefore = await thread(pg).getByRole("link").count();
    await say(ABSENT, NOT_THERE);
    seen["4 failure"] = { last: (await entries(pg, sent)).at(-1), newLinks: (await thread(pg).getByRole("link").count()) - cardsBefore };
    expect(seen["4 failure"]).toEqual({ last: { who: "agent", text: NOT_THERE }, newLinks: 0 });
    await shot(pg, "step-4-failure");

    // 6. B-P2-09: a request nothing serves is refused in prose after the search, with an option; no card.
    await say(HEATING, "I can't do that one from here");
    seen["6 refusal"] = { last: (await entries(pg, sent)).at(-1), newLinks: (await thread(pg).getByRole("link").count()) - cardsBefore };
    expect(seen["6 refusal"]).toEqual({ last: { who: "agent", text: REFUSAL }, newLinks: 0 });
    await shot(pg, "step-6-refusal");
    const all = await entries(pg, sent);
    await desk.ctx.close();

    // 7. B-P2-12: a reload draws every stored thing again, links and the card included, with nothing left working.
    const again = await viewer(w, 1280, 800);
    await thread(again.pg).getByText(REFUSAL).waitFor();
    await thread(again.pg).getByRole("link", { name: new RegExp(NOTES.replace(".", "\\.")) }).getByText("Tram 28 runs from Martim Moniz").waitFor();
    seen["7 reload"] = { entries: await entries(again.pg, sent), links: (await links(again.pg)).map((l) => l.name.split(" ")[0]), working: await working(again.pg) };
    expect(seen["7 reload"]).toEqual({ entries: all, links: ["Trams", ARTICLE, NOTES], working: { status: [], stop: false } });
    await thread(again.pg).getByRole("link", { name: "Trams in Lisbon" }).scrollIntoViewIfNeeded();
    await shot(again.pg, "step-7-reload-top");
    await thread(again.pg).getByRole("link", { name: new RegExp(NOTES.replace(".", "\\.")) }).scrollIntoViewIfNeeded();
    await shot(again.pg, "step-7-reload-file-card");
    await again.ctx.close();

    // 8. B-P2-12 at phone width: the same thread, the card drawn.
    const phone = await viewer(w, 390, 844);
    const phoneCard = thread(phone.pg).getByRole("link", { name: new RegExp(NOTES.replace(".", "\\.")) });
    await phoneCard.getByText("Tram 28 runs from Martim Moniz").waitFor();
    seen["8 phone"] = { entries: (await entries(phone.pg, sent)).length, card: await phoneCard.isVisible() };
    expect(seen["8 phone"]).toEqual({ entries: all.length, card: true });
    await phoneCard.scrollIntoViewIfNeeded();
    await shot(phone.pg, "step-8-phone-file-card");
    await thread(phone.pg).getByText(REFUSAL).scrollIntoViewIfNeeded();
    await shot(phone.pg, "step-8-phone-end");
    await phone.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 120_000);
});
