// P2's UAT, fletch side: the steps the Muse side took on 2026-12-10 (`fletch-evidence:p2-loop/uat/muse/answers.md`),
// played on the shipped page in hermetic Chromium as a person plays them. Sam types in the composer, steers a running
// turn from it, reloads and opens the thread at phone width. The chat socket is her real Chat (`connectFrame` and
// `answerFrame` over the authority world's `ChatEngine`) with her real files; the model is the scripted fake, so this
// holds what the page and the engine do with a turn, and the model's own judgement is graded on a slot by T-P2-12, 13
// and 14. Controls are found by role and accessible name, the thread as a region or a live log named "Chat messages"
// and its entries as its children; a message's side is read from what Sam typed, as the page gives assistive
// technology no side for a bubble. Each step asserts its clause's observable; with `P2_UAT_OUT` set,
// the screenshots and a JSON of what each step read are written there for the packet.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COMPACTION_PROMPT } from "../../../packages/agent/src/chat/compaction.ts";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { STOP_TEXT } from "../../../packages/agent/src/http/app/chat.ts";
import { SLASH_TEXT } from "../../../packages/agent/src/http/app/slash.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import type { FakeRequest, FakeStep } from "../../support/fake-model.ts";
import { stepsNamespace, webNamespace } from "../../support/p2-fixtures.ts";
import { authorityWorld, ada as sam, T0 } from "../../workers/support/authority-world.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { servePages } from "../../workers/support/page-routes.ts";
import { BLOCK_LINE, ENVELOPE } from "./operating-block-per-turn.task.ts";
import { expectBubbles } from "../uat-bubbles.ts";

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
/** Told each frame the page sent once the chat has answered it, so a step can wait on the chat's taking a message. */
let answered: ((frame: string) => void) | undefined;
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
      answered?.(String(m));
    });
  });
  await servePages(ctx, (m, p, b) => w.http(sam.email, m, p, b), APP_PAGE);
  const pg = await ctx.newPage();
  await pg.clock.setFixedTime(new Date(T0 + 2 * 3600_000));
  await pg.goto("https://solo-sam.example/");
  await composer(pg).waitFor();
  return { ctx, pg };
}

/** The attached file's card: a link here, a button in Muse; either is the card. */
const fileCard = (pg: Page) => {
  const name = new RegExp(NOTES.replace(".", "\\."));
  return thread(pg).getByRole("link", { name }).or(thread(pg).getByRole("button", { name }));
};
const composer = (pg: Page) => pg.getByRole("combobox", { name: "Message", exact: true });
/** The thread: a region here, a live log in Muse; either is it. */
const thread = (pg: Page) => pg.getByRole("region", { name: "Chat messages", exact: true }).or(pg.getByRole("log", { name: "Chat messages", exact: true }));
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
      await pg.evaluate(SETTLED);
      await expectBubbles(pg);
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
    const status = thread(pg).getByRole("status").first();
    await status.waitFor();
    // Which words the status says is recorded, not asserted: fletch words it by tool where Muse words it for the task
    // (delta 6, held), and closing that difference must not need this file changed.
    const busy = await working(pg);
    seen["1 while the tool runs"] = { ...busy, entries: (await entries(pg, sent)).length };
    // Words, never the tool's own id; how many statuses (Muse adds a typing one) is recorded too.
    const replied = (await thread(pg).innerText()).includes(ROUTE);
    expect({ some: busy.status.length > 0, worded: busy.status.every((t) => t.length > 0 && !/web_search|^[a-z]+(?:_[a-z]+)+$/.test(t)), stop: busy.stop, replied }).toEqual({ some: true, worded: true, stop: true, replied: false });
    await shot(pg, "step-1-status");
    letGo();
    await thread(pg).getByText(ROUTE).waitFor();
    await chat.settled();
    await status.waitFor({ state: "detached" });
    // A reply's anchors are drawn when its turn ends, a little after its words.
    await thread(pg).getByRole("link", { name: "Trams in Lisbon", exact: true }).waitFor();
    seen["1 reply"] = { last: (await entries(pg, sent)).at(-1), links: await links(pg), working: await working(pg) };
    const reply1 = seen["1 reply"] as { links: Array<{ name: string; href: string }> };
    expect({ ...(seen["1 reply"] as object), links: reply1.links.map((l) => [l.name, l.href]) }).toEqual({ last: { who: "agent", text: `Trams in Lisbon — ${ROUTE}` }, links: [["Trams in Lisbon", ARTICLE]], working: { status: [], stop: false } });
    await shot(pg, "step-1-reply");

    // 1b. B-P2-10: a bare URL is a link to it. How it is drawn (fletch's anchor, Muse's unfurled card) is recorded, not
    //     asserted: delta 5 holds the unfurl, and closing it must not need this file changed.
    // Waited for as a second link, not as the URL's text, which Muse's card does not show.
    await send(BARE);
    await thread(pg).getByRole("link").nth(1).waitFor();
    await chat.settled();
    await pg.evaluate(SETTLED);
    seen["1b bare url"] = (await links(pg)).slice(1);
    expect((seen["1b bare url"] as Array<{ href: string }>).some((l) => l.href === ARTICLE)).toBe(true);
    await shot(pg, "step-1b-bare-url");

    // 2. B-P2-05: a message sent while the turn runs is shown at once and answered with the steered work in one reply.
    const before = (await entries(pg, sent)).length;
    await send(LONG);
    await w.fake.reached("steer");
    // The chat has taken the steer (queued for the running turn) before the held step goes on.
    const taken = new Promise<void>((r) => {
      answered = (frame) => {
        if (frame.includes(STEER)) r();
      };
    });
    await send(STEER);
    await thread(pg).getByText(STEER, { exact: true }).waitFor();
    await taken;
    answered = undefined;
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
    // Where the card leads is recorded.
    const card = fileCard(pg);
    await card.getByText("Tram 28 runs from Martim Moniz").waitFor();
    seen["3 file card"] = { card: await card.innerText(), href: await card.getAttribute("href"), stored: (await w.host(sam.email).files.read({ path: NOTES }, sam.email)).ok };
    expect((seen["3 file card"] as { card: string }).card).toContain(NOTES);
    expect((seen["3 file card"] as { stored: boolean }).stored).toBe(true);
    await shot(pg, "step-3-file-card");

    // 4. B-P2-08: a failed read reaches Sam as one plain sentence, no card and no code.
    const cardsBefore = await thread(pg).getByRole("link").count();
    const failedFrom = (await entries(pg, sent)).length;
    await say(ABSENT, NOT_THERE);
    seen["4 failure"] = { added: (await entries(pg, sent)).slice(failedFrom), newLinks: (await thread(pg).getByRole("link").count()) - cardsBefore };
    expect(seen["4 failure"]).toEqual({ added: [{ who: "sam", text: ABSENT }, { who: "agent", text: NOT_THERE }], newLinks: 0 });
    await shot(pg, "step-4-failure");

    // 6. B-P2-09: a request nothing serves is refused in prose after the search, with an option; no card.
    const refusedFrom = (await entries(pg, sent)).length;
    await say(HEATING, "I can't do that one from here");
    seen["6 refusal"] = { added: (await entries(pg, sent)).slice(refusedFrom), newLinks: (await thread(pg).getByRole("link").count()) - cardsBefore };
    expect(seen["6 refusal"]).toEqual({ added: [{ who: "sam", text: HEATING }, { who: "agent", text: REFUSAL }], newLinks: 0 });
    await shot(pg, "step-6-refusal");
    const all = await entries(pg, sent);
    await desk.ctx.close();

    // 7. B-P2-12: a reload draws every stored thing again, links and the card included, with nothing left working.
    const again = await viewer(w, 1280, 800);
    await thread(again.pg).getByText(REFUSAL).waitFor();
    await fileCard(again.pg).getByText("Tram 28 runs from Martim Moniz").waitFor();
    seen["7 reload"] = { entries: await entries(again.pg, sent), links: (await links(again.pg)).map((l) => l.name.split(" ")[0]), working: await working(again.pg) };
    expect({ ...(seen["7 reload"] as object), links: undefined }).toEqual({ entries: all, links: undefined, working: { status: [], stop: false } });
    expect((seen["7 reload"] as { links: string[] }).links).toEqual(expect.arrayContaining(["Trams"]));
    // The bare URL is still a link to the article, beside the titled one.
    expect((await links(again.pg)).filter((l) => l.href === ARTICLE).length).toBeGreaterThanOrEqual(2);
    await thread(again.pg).getByRole("link", { name: "Trams in Lisbon", exact: true }).scrollIntoViewIfNeeded();
    await shot(again.pg, "step-7-reload-top");
    await fileCard(again.pg).scrollIntoViewIfNeeded();
    await shot(again.pg, "step-7-reload-file-card");
    await again.ctx.close();

    // 8. B-P2-12 at phone width: the same thread, the card drawn.
    const phone = await viewer(w, 390, 844);
    const phoneCard = fileCard(phone.pg);
    await phoneCard.getByText("Tram 28 runs from Martim Moniz").waitFor();
    seen["8 phone"] = { entries: await entries(phone.pg, sent), links: (await links(phone.pg)).map((l) => l.name.split(" ")[0]), working: await working(phone.pg) };
    expect({ ...(seen["8 phone"] as object), links: undefined }).toEqual({ entries: all, links: undefined, working: { status: [], stop: false } });
    expect((seen["8 phone"] as { links: string[] }).links).toEqual(expect.arrayContaining(["Trams"]));
    // The bare URL is still a link to the article, beside the titled one.
    expect((await links(phone.pg)).filter((l) => l.href === ARTICLE).length).toBeGreaterThanOrEqual(2);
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
    const SUMMARY = "Sam booked the boiler, asked about the gutters, and noted the fence and the shed.";
    // After the notes the scripted model answers from what it is asked, so a /compact that runs as a turn (Muse's
    // form, delta 9) gets a reply of its own without moving the steps after it.
    const answer = (r: FakeRequest): FakeStep => {
      const ms = r.inputs.messages;
      const text = (m: (typeof ms)[number]) => JSON.stringify(m.content ?? "");
      if (ms.some((m) => text(m).includes(COMPACTION_PROMPT.slice(0, 50)))) return { text: SUMMARY };
      const at = ms.findLastIndex((m) => m.role === "user" && [ASK_BACK, LONG_ASK].some((t) => text(m).includes(t)));
      const called = ms.slice(at + 1).flatMap((m) => ((m.tool_calls ?? []) as { function: { name: string } }[]).map((c) => c.function.name));
      if (at >= 0 && text(ms[at] as (typeof ms)[number]).includes(ASK_BACK)) {
        if (!called.includes("tool_search")) return { toolCall: { name: "tool_search", arguments: { load: ["chat"] } } };
        return called.includes("chat_history") ? { text: READ_BACK } : { toolCall: { name: "chat_history", arguments: {} } };
      }
      if (at >= 0) return called.includes("file_list") ? { text: "Your files are listed above." } : { checkpoint: "held", step: { toolCall: { name: "file_list", arguments: {} } } };
      return { text: "All compacted." };
    };
    const w = authorityWorld({
      stores: true,
      script: [
        { text: "The boiler is booked." },
        { text: "The gutters are next week." },
        { text: "Noted: the fence on Friday." },
        { text: "Noted: the shed on Sunday." },
        ...Array.from({ length: 8 }, () => ({ fromRequest: answer })),
      ],
    });
    const main = (await w.http(sam.email, "GET", "/app/chats")).body.main as string;
    const chat = w.chats.harness(main).instance;
    await w.host(sam.email).memory.standingFiles();
    const turns = () => w.chats.harness(main).rows("SELECT id FROM turns").length;
    const seen: Record<string, unknown> = {};
    const shot = async (pg: Page, name: string) => {
      await pg.evaluate(SETTLED);
      await expectBubbles(pg);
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
    const list = () => pg.getByRole("listbox", { name: SLASH_TEXT.list });
    const options = async () => (await list().getByRole("option").allInnerTexts()).map((t) => t.trim().match(/^\/(status|compact|clear|usage|stop|latest|activity)/)?.[0]);
    await say(BOILER, "The boiler is booked.");
    await say(GUTTERS, "The gutters are next week.");

    // 1. B-P2-14: "/" lists the seven commands, the list filters as Sam types and follows the arrow keys, Escape closes
    //    it.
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

    // 2. B-P2-19: /status draws a card at once, with no turn and no cost. The card is whatever the thread draws next;
    //    its rows and their names are fletch's (delta 10) and recorded, not asserted.
    const before = turns();
    type Log = { children: ArrayLike<{ innerText: string }> };
    const drawnBefore = await thread(pg).evaluate((log) => (log as unknown as Log).children.length);
    await command("/status");
    await pg.waitForFunction(([log, n]) => (log as unknown as Log).children.length > n, [await thread(pg).elementHandle(), drawnBefore] as const);
    const cardText = await thread(pg).evaluate((log, n) => Array.from((log as unknown as Log).children).slice(n).map((c) => c.innerText).join("\n"), drawnBefore);
    seen["2 status"] = { model: /\bmodel\b/i.test(cardText), number: /\d/.test(cardText), cost: /cost|\$|USD/i.test(cardText), newTurns: turns() - before, terms: await thread(pg).getByRole("term").allInnerTexts() };
    expect({ ...(seen["2 status"] as object), terms: undefined }).toEqual({ model: true, number: true, cost: false, newTurns: 0, terms: undefined });
    await shot(pg, "slash-2-status");

    // 3. B-P2-20: /usage on says so in one line; the next reply shows its tokens in and out, never a cost; off stops
    //    it.
    //    A token line is found by the words Sam reads, "<n>k in / <n> out", whatever role carries them (delta 11).
    const tokenLine = /^[\d.]+k? in \/ [\d.]+k? out$/;
    const tokens = () => thread(pg).getByText(tokenLine);
    /** The replies that show a token line, by their first line. */
    const withLine = async () => (await entries(pg, [])).filter((e) => e.text.split("\n").some((l) => tokenLine.test(l.trim()))).map((e) => e.text.split("\n")[0]);
    await command("/usage on");
    await thread(pg).getByText(SLASH_TEXT.usageIsOn, { exact: false }).waitFor();
    await say(FENCE, "Noted: the fence on Friday.");
    await tokens().first().waitFor();
    seen["3 usage on"] = { lines: await tokens().count(), text: await tokens().last().innerText(), replies: await withLine(), cost: /cost|\$|USD/i.test(await thread(pg).innerText()) };
    expect({ ...(seen["3 usage on"] as object), text: undefined }).toEqual({ lines: 1, text: undefined, replies: ["Noted: the fence on Friday."], cost: false });
    await shot(pg, "slash-3-usage-on");
    await command("/usage off");
    await thread(pg).getByText(SLASH_TEXT.usageIsOff, { exact: false }).waitFor();
    await say(SHED, "Noted: the shed on Sunday.");
    // The one line is still the fence reply's: no line came for the shed's.
    seen["3 usage off"] = { lines: await tokens().count(), replies: await withLine() };
    expect(seen["3 usage off"]).toEqual({ lines: 1, replies: ["Noted: the fence on Friday."] });

    // 4. B-P2-16: /compact says it was done and the open page keeps drawing every message. Which messages the store
    //    marks folded is recorded, not asserted: T-P2-18 holds the folding, and the store's schema is not this
    //    file's to fix.
    await command("/compact");
    // Any line saying the context was compacted will do, fletch's sentence from code or a turn's reply as Muse's, but
    // not one of the page's refusals ("Not compacted: …").
    const compacted = thread(pg).getByText(/\bcompacted\b/i).last();
    await compacted.waitFor();
    expect([SLASH_TEXT.notCompacted, SLASH_TEXT.compactBusy]).not.toContain((await compacted.innerText()).trim());
    await chat.settled();
    const drawnAfter = await thread(pg).innerText();
    seen["4 compact"] = { kept: [BOILER, GUTTERS, FENCE, SHED].every((t) => drawnAfter.includes(t)), folded: w.chats.harness(main).rows("SELECT seq FROM messages WHERE compacted = 1").length > 0 };
    expect((seen["4 compact"] as { kept: boolean }).kept).toBe(true);
    await shot(pg, "slash-4-compact");

    // 5. B-P2-17, B-P2-18: /clear's note at once with no turn, every message kept; the next turn starts with nothing
    //    said before it, and the history tool reads back what the thread draws: the shed, not the folded boiler (delta
    //    12).
    const beforeClear = turns();
    await command("/clear");
    // The note's words are fletch's (delta 12); any line saying the chat was cleared will do, as Muse's "Conversation
    // cleared." would, but not one of the page's refusals ("Not cleared: …").
    const cleared = thread(pg).getByText(/\bcleared\b/i).last();
    await cleared.waitFor();
    expect([SLASH_TEXT.clearBusy, SLASH_TEXT.clearAwaiting]).not.toContain((await cleared.innerText()).trim());
    const drawnNow = await thread(pg).innerText();
    seen["5 clear"] = { note: await cleared.innerText(), newTurns: turns() - beforeClear, kept: [BOILER, GUTTERS, FENCE, SHED].filter((t) => !drawnNow.includes(t)) };
    expect((seen["5 clear"] as { newTurns: number }).newTurns).toBe(0);
    expect((seen["5 clear"] as { kept: string[] }).kept).toEqual([]);
    await shot(pg, "slash-5-clear");
    const firstAsk = w.fake.requests.length;
    await say(ASK_BACK, READ_BACK);
    const asked = w.fake.requests.slice(firstAsk).map((r) => JSON.stringify(r));
    const has = (r: string | undefined) => ({ shed: !!r?.includes(SHED), boiler: !!r?.includes(BOILER), summary: !!r?.includes(SUMMARY) });
    // Whether the last request carries the compacted boiler is recorded, not asserted: it is delta 9's gap (Muse's
    // agent reads turns from before a compaction), and closing it must not need this file changed.
    seen["5 after clear"] = { firstRequest: has(asked[0]), lastRequest: has(asked.at(-1)) };
    expect({ first: has(asked[0]), shed: has(asked.at(-1)).shed }).toEqual({ first: { shed: false, boiler: false, summary: false }, shed: true });

    // 6. B-P2-15: /stop with nothing running says so; with a turn running it ends it, as Stop does, with no reply.
    await command("/stop");
    await thread(pg).getByText(SLASH_TEXT.noTurn, { exact: false }).waitFor();
    const stopButton = pg.getByRole("button", { name: STOP_TEXT.button, exact: true });
    await composer(pg).fill(LONG_ASK);
    await composer(pg).press("Enter");
    await w.fake.reached("held");
    await stopButton.waitFor();
    // The chat has taken the stop before the held model step returns.
    const stopTaken = new Promise<void>((r) => {
      answered = (frame) => {
        if (JSON.parse(frame).type === "stop") r();
      };
    });
    await command("/stop");
    await stopTaken;
    answered = undefined;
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
    // fletch's "Stopped." note is recorded, not asserted: Muse draws nothing (P15 delta 4), and T-P15-09 holds the
    // note.
    expect({ ...(seen["6 stop"] as object), note: undefined }).toEqual({ reply: false, note: undefined, working: { status: [], stop: false } });
    await shot(pg, "slash-6-stopped");

    // 7. B-P2-21: /latest scrolls the thread back to its newest message; /activity opens the Activity tab. Neither is
    //    sent.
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
    const close = pg.getByRole("button", { name: "Close", exact: true }).filter({ visible: true });
    if (await close.count()) await close.first().click();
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

    // 9. B-P2-12, B-P2-17 after a reload: the cleared note and every message from the compaction on stay; the status
    //    card was the page's (delta 10). Which compacted messages are drawn, and whether the status card is, are
    //    recorded, not asserted: fletch drops both (deltas 9 and 10, held) where Muse keeps them, and closing either
    //    difference must not need this file changed.
    const again = await viewer(w, 1280, 800);
    await thread(again.pg).getByText(LONG_ASK, { exact: true }).waitFor();
    const reloaded = await thread(again.pg).innerText();
    seen["9 reload"] = { kept: [SHED, ASK_BACK, READ_BACK, LONG_ASK].every((t) => reloaded.includes(t)), folded: [BOILER, GUTTERS, FENCE].filter((t) => reloaded.includes(t)), cleared: reloaded.split("\n").some((l) => /\bcleared\b/i.test(l) && !l.includes(READ_BACK)), card: await thread(again.pg).getByText(SLASH_TEXT.card.title, { exact: true }).count() };
    expect({ ...(seen["9 reload"] as object), folded: undefined, card: undefined }).toEqual({ kept: true, folded: undefined, cleared: true, card: undefined });
    await shot(again.pg, "slash-9-reload");
    await again.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch-slash.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 120_000);
});
