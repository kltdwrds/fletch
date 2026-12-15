// P2 delta 5 on the page: a bare http(s) URL in a reply is an anchor to itself, never unfurled, and the reply still
// reads as written (`LINK` and `linked()` in `packages/agent/src/http/app/thread-work.ts`). Sam's real Chat over the
// authority world, the scripted fake replying each shape, in hermetic Chromium. It sits outside `test/evals/` so it can
// change with `LINK`; P2's UAT test (`test/evals/p2-loop/uat-browser.test.ts`) asserts only that a bare URL is a link.
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectFrame } from "../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../packages/agent/src/chat/socket.ts";
import { APP_PAGE } from "../../packages/agent/src/http/page.ts";
import { authorityWorld, ada as sam, T0 } from "./support/authority-world.ts";
import { servePages } from "./support/page-routes.ts";

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

type World = ReturnType<typeof authorityWorld>;
/** Sam's browser on her own page, its chat socket her Chat's, as P2's UAT builds it. */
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
/** The thread: a region here, a live log in Muse; either is it. */
const thread = (pg: Page) => pg.getByRole("region", { name: "Chat messages", exact: true }).or(pg.getByRole("log", { name: "Chat messages", exact: true }));

describe("[P2] a bare URL in a reply, in Chromium", () => {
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
    // A reply is Markdown (chat core): its bold marks are drawn as bold, not as words.
    const shown = (text: string) => text.replace(/\*\*(.+)\*\*/, "$1");
    for (const [i, [text]] of urls.entries()) {
      await composer(desk.pg).fill(`Link ${i}`);
      await composer(desk.pg).press("Enter");
      await thread(desk.pg).getByText(shown(text).slice(-6), { exact: false }).first().waitFor();
    }
    // A reply's anchors are drawn when its turn ends, a little after its words.
    await thread(desk.pg).getByRole("link").nth(urls.length - 1).waitFor();
    const drawn = await thread(desk.pg).getByRole("link").evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute("href")]));
    expect(drawn).toEqual(urls.map(([, href]) => [href, href]));
    // Each reply still reads as written: the marks the address dropped are drawn as words beside it.
    const all = await thread(desk.pg).innerText();
    expect([bareScheme, ...urls.map(([text]) => shown(text))].filter((t) => !all.includes(t))).toEqual([]);
    expect(await thread(desk.pg).locator("strong > a").getAttribute("href")).toBe("https://example.com/b");
    await desk.ctx.close();
  }, 60_000);
});
