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
const thread = (pg: Page) => pg.getByRole("region", { name: "Chat messages", exact: true });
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
    // Which words the status says is recorded, not asserted: fletch words it by tool where Muse words it for the task
    // (delta 6, held), and closing that difference must not need this file changed.
    const busy = await working(pg);
    seen["1 while the tool runs"] = { ...busy, entries: (await entries(pg, sent)).length };
    expect({ statuses: busy.status.length, worded: busy.status.every((t) => t.length > 0), stop: busy.stop, entries: (seen["1 while the tool runs"] as { entries: number }).entries }).toEqual({ statuses: 1, worded: true, stop: true, entries: 4 });
    await shot(pg, "step-1-status");
    letGo();
    await thread(pg).getByText(ROUTE).waitFor();
    await chat.settled();
    await status.waitFor({ state: "detached" });
    // A reply's anchors are drawn when its turn ends, a little after its words.
    await thread(pg).getByRole("link", { name: "Trams in Lisbon" }).waitFor();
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
    // The chat has taken the steer (queued for the running turn) before the held step goes on: the page names its
    // bubble with the stored message's id when the chat's queued frame arrives.
    await pg.waitForFunction((t) => [...(globalThis as unknown as { document: { querySelectorAll(s: string): Iterable<{ innerText: string; dataset: Record<string, string> }> } }).document.querySelectorAll('[role="region"][aria-label="Chat messages"] > *')].some((n) => !!n.dataset.mid && n.innerText.includes(t)), STEER);
    expect(w.chats.harness(main).rows("SELECT body FROM mailbox WHERE state = 'queued'").map((r) => String(r.body)).some((b) => b.includes(STEER))).toBe(true);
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
    // The steer reached the model in the running turn: the request after the held step carries it.
    expect(JSON.stringify(w.fake.requests.at(-1))).toContain(STEER);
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
    seen["8 phone"] = { entries: await entries(phone.pg, sent), links: (await links(phone.pg)).map((l) => l.name.split(" ")[0]), working: await working(phone.pg) };
    expect(seen["8 phone"]).toEqual({ entries: all, links: ["Trams", ARTICLE, NOTES], working: { status: [], stop: false } });
    await phoneCard.scrollIntoViewIfNeeded();
    await shot(phone.pg, "step-8-phone-file-card");
    await thread(phone.pg).getByText(REFUSAL).scrollIntoViewIfNeeded();
    await shot(phone.pg, "step-8-phone-end");
    await phone.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 120_000);
  it("plays Muse's 2026-12-10 slash commands (G-02): each clause's observable at 1280 and 390", async () => {
    const BOILER = "Book the boiler service.";
    const GUTTERS = "When are the gutters done?";
    const FENCE = "Note the fence on Friday.";
    const SHED = "Note the shed on Sunday.";
    const ASK_BACK = "What did I last ask you to note?";
    const READ_BACK = "Before you cleared the context, you asked me to note the shed on Sunday.";
    const LONG_ASK = "List my files.";
    const w = authorityWorld({
      stores: true,
      script: [
        { text: "The boiler is booked." },
        { text: "The gutters are next week." },
        { text: "Noted: the fence on Friday." },
        { text: "Noted: the shed on Sunday." },
        { text: "Sam booked the boiler, asked about the gutters, and noted the fence and the shed." },
        { toolCall: { name: "tool_search", arguments: { load: ["chat"] } } },
        { toolCall: { name: "chat_history", arguments: {} } },
        { text: READ_BACK },
        { checkpoint: "held", step: { toolCall: { name: "file_list", arguments: {} } } },
        { text: "Your files are listed above." },
      ],
    });
    const main = (await w.http(sam.email, "GET", "/app/chats")).body.main as string;
    const chat = w.chats.harness(main).instance;
    await w.host(sam.email).memory.standingFiles();
    const turns = () => w.chats.harness(main).rows("SELECT id FROM turns").length;
    const seen: Record<string, unknown> = {};
    const shot = async (pg: Page, name: string) => {
      if (!OUT) return;
      await pg.evaluate(SETTLED);
      await pg.screenshot({ path: join(OUT, `${name}.png`) });
    };
    if (OUT) mkdirSync(OUT, { recursive: true });
    const desk = await viewer(w, 1280, 800);
    const pg = desk.pg;
    const say = async (text: string, answer: string) => {
      await composer(pg).fill(text);
      await composer(pg).press("Enter");
      await thread(pg).getByText(answer, { exact: false }).first().waitFor();
      await chat.settled();
      await pg.evaluate(SETTLED);
    };
    /** Sam types a command whole and presses Enter, as she would after reading the list. */
    const command = async (text: string) => {
      await composer(pg).fill(text);
      await composer(pg).press("Enter");
    };
    const list = () => pg.getByRole("listbox", { name: "Commands" });
    const options = async () => (await list().getByRole("option").allInnerTexts()).map((t) => t.trim().match(/^\/(status|compact|clear|usage|stop|latest|activity)/)?.[0]);
    await say(BOILER, "The boiler is booked.");
    await say(GUTTERS, "The gutters are next week.");

    // 1. B-P2-14: "/" lists the seven commands, the list filters as Sam types and follows the arrow keys, Escape closes it.
    await composer(pg).fill("/");
    await list().waitFor();
    seen["1 list"] = { options: await options(), expanded: await composer(pg).getAttribute("aria-expanded") };
    expect(seen["1 list"]).toEqual({ options: ["/status", "/compact", "/clear", "/usage", "/stop", "/latest", "/activity"], expanded: "true" });
    await shot(pg, "slash-1-list");
    await composer(pg).press("ArrowDown");
    seen["1 arrow"] = await list().getByRole("option", { selected: true }).innerText();
    expect(String(seen["1 arrow"]).startsWith("/compact")).toBe(true);
    await composer(pg).fill("/st");
    seen["1 filtered"] = await options();
    expect(seen["1 filtered"]).toEqual(["/status", "/stop"]);
    await composer(pg).press("Escape");
    await list().waitFor({ state: "hidden" });

    // 2. B-P2-19: /status draws a card at once, with no turn and no cost.
    const before = turns();
    await command("/status");
    const card = thread(pg).getByRole("region", { name: "Chat status" });
    await card.waitFor();
    const cardText = await card.innerText();
    const terms = await card.getByRole("term").allInnerTexts();
    seen["2 status"] = { rows: ["Model", "Session input tokens", "Session output tokens", "Model calls", "Context used", "Context window", "Context usage", "Usage display"].filter((k) => terms.includes(k)).length, cost: /cost|\$|USD/i.test(cardText), newTurns: turns() - before };
    expect(seen["2 status"]).toEqual({ rows: 8, cost: false, newTurns: 0 });
    await shot(pg, "slash-2-status");

    // 3. B-P2-20: /usage on says so in one line; the next reply shows its tokens in and out, never a cost; off stops it.
    const tokenLine = /^Tokens: \d+ context in, \d+ response out$/;
    const tokens = () => thread(pg).getByRole("img", { name: tokenLine });
    await command("/usage on");
    await thread(pg).getByText("Usage display is on", { exact: false }).waitFor();
    await say(FENCE, "Noted: the fence on Friday.");
    await tokens().first().waitFor();
    seen["3 usage on"] = { lines: await tokens().count(), text: await tokens().last().innerText() };
    expect((seen["3 usage on"] as { lines: number }).lines).toBe(1);
    expect((seen["3 usage on"] as { text: string }).text).toMatch(/^[\d.]+k? in \/ [\d.]+k? out$/);
    await shot(pg, "slash-3-usage-on");
    await command("/usage off");
    await thread(pg).getByText("Usage display is off", { exact: false }).waitFor();
    await say(SHED, "Noted: the shed on Sunday.");
    seen["3 usage off"] = { lines: await tokens().count(), under: await thread(pg).locator(".m", { has: pg.getByRole("img", { name: tokenLine }) }).innerText() };
    expect(seen["3 usage off"]).toEqual({ lines: 1, under: expect.stringContaining("Noted: the fence on Friday.") });

    // 4. B-P2-16: /compact says it was done and folds the turns before the last message; the open page keeps drawing them.
    await command("/compact");
    await thread(pg).getByText("Context compacted", { exact: false }).waitFor();
    const drawnAfter = await thread(pg).innerText();
    seen["4 compact"] = { kept: [BOILER, GUTTERS, FENCE, SHED].every((t) => drawnAfter.includes(t)), folded: w.chats.harness(main).rows("SELECT seq FROM messages WHERE compacted = 1").length > 0 };
    expect(seen["4 compact"]).toEqual({ kept: true, folded: true });
    await shot(pg, "slash-4-compact");

    // 5. B-P2-17, B-P2-18: /clear's note at once with no turn, every message kept; the next turn starts with nothing said
    //    before it, and the history tool reads back what the thread draws: the shed, not the folded boiler (delta 12).
    const beforeClear = turns();
    await command("/clear");
    const cleared = thread(pg).getByText(/context.*cleared|cleared.*context/i).last();
    await cleared.waitFor();
    const drawnNow = await thread(pg).innerText();
    seen["5 clear"] = { note: await cleared.innerText(), newTurns: turns() - beforeClear, kept: [BOILER, GUTTERS, FENCE, SHED].filter((t) => !drawnNow.includes(t)) };
    expect((seen["5 clear"] as { newTurns: number }).newTurns).toBe(0);
    expect((seen["5 clear"] as { kept: string[] }).kept).toEqual([]);
    await shot(pg, "slash-5-clear");
    const firstAsk = w.fake.requests.length;
    await say(ASK_BACK, READ_BACK);
    const asked = w.fake.requests.slice(firstAsk).map((r) => JSON.stringify(r));
    const has = (r: string | undefined) => ({ shed: !!r?.includes(SHED), boiler: !!r?.includes(BOILER) });
    // Whether the last request carries the compacted boiler is recorded, not asserted: it is delta 9's gap (Muse's agent
    // reads turns from before a compaction), and closing it must not need this file changed.
    seen["5 after clear"] = { firstRequest: has(asked[0]), lastRequest: has(asked.at(-1)) };
    expect({ first: has(asked[0]), shed: has(asked.at(-1)).shed }).toEqual({ first: { shed: false, boiler: false }, shed: true });

    // 6. B-P2-15: /stop with nothing running says so; with a turn running it ends it, as Stop does, with no reply.
    await command("/stop");
    await thread(pg).getByText("Nothing to stop", { exact: false }).waitFor();
    const stopButton = pg.getByRole("button", { name: STOP_TEXT.button, exact: true });
    await composer(pg).fill(LONG_ASK);
    await composer(pg).press("Enter");
    await w.fake.reached("held");
    await stopButton.waitFor();
    await command("/stop");
    // The Stop control's own request: the button says it is stopping until the chat ends the turn.
    await pg.getByRole("button", { name: STOP_TEXT.button, exact: true, disabled: true }).waitFor();
    // The held model step returns; a stopped turn runs none of what it asked for.
    try {
      w.fake.release("held");
    } catch (e) {
      if (!String(e).includes("FAKE_NO_WAITER")) throw e;
    }
    await stopButton.waitFor({ state: "hidden" });
    await chat.settled();
    await pg.evaluate(SETTLED);
    const afterStop = await thread(pg).innerText();
    seen["6 stop"] = { reply: afterStop.includes("Your files are listed above."), note: afterStop.split("\n").filter((l) => l.startsWith("Stopped.")), working: await working(pg) };
    expect(seen["6 stop"]).toEqual({ reply: false, note: ["Stopped. Your agent did not finish this."], working: { status: [], stop: false } });
    await shot(pg, "slash-6-stopped");

    // 7. B-P2-21: /latest scrolls the thread back to its newest message; /activity opens the Activity tab. Neither is sent.
    const sentNow = turns();
    const newest = thread(pg).getByText(LONG_ASK, { exact: true });
    await thread(pg).hover();
    for (let i = 0; i < 12; i++) await pg.mouse.wheel(0, -600);
    /** Waits until the newest message is on screen, all of it, or not. */
    type Box = { getBoundingClientRect(): { top: number; bottom: number } };
    const onScreen = async (want: boolean) =>
      pg.waitForFunction(([el, on]) => ((b) => (b.top >= 0 && b.bottom <= (globalThis as unknown as { innerHeight: number }).innerHeight) === on)((el as unknown as Box).getBoundingClientRect()), [await newest.elementHandle(), want] as const);
    await onScreen(false);
    await command("/latest");
    await onScreen(true);
    const close = pg.getByRole("button", { name: "Close", exact: true }).first();
    if (await close.isVisible()) await close.click();
    const tab = pg.getByRole("tab", { name: "Activity" });
    await tab.waitFor({ state: "hidden" });
    await command("/activity");
    await tab.waitFor();
    seen["7 views"] = { activitySelected: await tab.getAttribute("aria-selected"), newTurns: turns() - sentNow, typedAsMessage: (await thread(pg).allInnerTexts()).join("\n").split("\n").some((l) => /^\/(latest|activity)\b/.test(l.trim())) };
    expect(seen["7 views"]).toEqual({ activitySelected: "true", newTurns: 0, typedAsMessage: false });
    await shot(pg, "slash-7-activity");
    await desk.ctx.close();

    // 8. B-P2-21 at phone width: /activity opens the panel as a sheet.
    const phone = await viewer(w, 390, 844);
    await thread(phone.pg).getByText(LONG_ASK, { exact: true }).waitFor();
    await composer(phone.pg).fill("/activity");
    await composer(phone.pg).press("Enter");
    const sheet = phone.pg.getByRole("dialog").filter({ has: phone.pg.getByRole("tab", { name: "Activity" }) });
    await sheet.waitFor();
    seen["8 phone activity"] = { tab: await sheet.getByRole("tab", { name: "Activity" }).getAttribute("aria-selected") };
    expect(seen["8 phone activity"]).toEqual({ tab: "true" });
    await shot(phone.pg, "slash-8-phone-activity");
    await phone.ctx.close();

    // 9. B-P2-12, B-P2-17 after a reload: the cleared note and every message from the compaction on stay; the status card
    //    was the page's (delta 10). Which compacted messages are drawn, and whether the status card is, are recorded,
    //    not asserted: fletch drops both (deltas 9 and 10, held) where Muse keeps them, and closing either difference
    //    must not need this file changed.
    const again = await viewer(w, 1280, 800);
    await thread(again.pg).getByText(LONG_ASK, { exact: true }).waitFor();
    const reloaded = await thread(again.pg).innerText();
    seen["9 reload"] = { kept: [SHED, ASK_BACK, READ_BACK, LONG_ASK].every((t) => reloaded.includes(t)), folded: [BOILER, GUTTERS, FENCE].filter((t) => reloaded.includes(t)), cleared: /context.*cleared|cleared.*context/i.test(reloaded), card: await thread(again.pg).getByRole("region", { name: "Chat status" }).count() };
    expect({ ...(seen["9 reload"] as object), folded: undefined, card: undefined }).toEqual({ kept: true, folded: undefined, cleared: true, card: undefined });
    await shot(again.pg, "slash-9-reload");
    await again.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch-slash.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 120_000);
  it("draws a bare URL in a reply as an anchor to itself, its closing marks left as words", async () => {
    const urls: Array<[string, string]> = [
      ["See https://en.wikipedia.org/wiki/Mercury_(planet).", "https://en.wikipedia.org/wiki/Mercury_(planet)"],
      ["(see https://example.com/a)", "https://example.com/a"],
      ["**https://example.com/b**", "https://example.com/b"],
      ["https://en.wikipedia.org/wiki/St_George's_Day", "https://en.wikipedia.org/wiki/St_George's_Day"],
      ["'https://example.com/c'", "https://example.com/c"],
      ["https://example.com/d\u2026", "https://example.com/d"],
      ["HTTPS://EXAMPLE.COM/E", "HTTPS://EXAMPLE.COM/E"],
      ["\u201chttps://example.com/f\u201d", "https://example.com/f"],
      ["\u00abhttps://example.com/g\u00bb", "https://example.com/g"],
      ["https://example.com/h\u2014then", "https://example.com/h"],
      ["\u2018https://example.com/i\u2019", "https://example.com/i"],
      ["\u8bf7\u770bhttps://example.com/j\u3002\u8c22\u8c22", "https://example.com/j"],
      ["\uff08https://example.com/k\uff09", "https://example.com/k"],
    ];
    // A scheme with nothing after it is words, not an anchor; its reply comes first, so its turn has ended by the time
    // the last URL's anchor is drawn.
    const bareScheme = "The address must start with https://.";
    const w = authorityWorld({ stores: true, script: [{ text: bareScheme }, ...urls.map(([text]) => ({ text }))] });
    const desk = await viewer(w, 1280, 800);
    await composer(desk.pg).fill("Link scheme");
    await composer(desk.pg).press("Enter");
    await thread(desk.pg).getByText(bareScheme, { exact: true }).waitFor();
    for (const [i, [text]] of urls.entries()) {
      await composer(desk.pg).fill(`Link ${i}`);
      await composer(desk.pg).press("Enter");
      await thread(desk.pg).getByText(text.slice(-6), { exact: false }).first().waitFor();
    }
    // A reply's anchors are drawn when its turn ends, a little after its words.
    await thread(desk.pg).getByRole("link").nth(urls.length - 1).waitFor();
    const drawn = await thread(desk.pg).getByRole("link").evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute("href")]));
    expect(drawn).toEqual(urls.map(([, href]) => [href, href]));
    // Each reply still reads as written: the marks the address dropped are drawn as words beside it.
    const all = await thread(desk.pg).innerText();
    expect([bareScheme, ...urls.map(([text]) => text)].filter((t) => !all.includes(t))).toEqual([]);
    await desk.ctx.close();
  }, 60_000);
});
