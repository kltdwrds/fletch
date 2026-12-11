// P6's UAT for B-P6-08 and B-P6-09 on the owner's memory page (D-0043), played as a person on the shipped page in
// hermetic Chromium. Sam has her agent remember two facts in the chat, opens the MEMORY card from the profile panel,
// finds the lines saved from her chats, asks to forget one, reads what will go before anything goes, keeps it once,
// then forgets it; the line reads [forgotten], search no longer finds it, and the other line stays. The same page is
// read again at phone width. The chat socket is her real Chat over her real `Person` memory; the model is the scripted
// fake. Controls are found by role and accessible name. With `P6_UAT_OUT` set, screenshots and a JSON of what each step
// read are written there for the packet (the `forget-` prefix keeps them apart from `uat-browser.test.ts`'s).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import { FakeVectorize } from "../../support/fake-vectorize.ts";
import { authorityWorld, T0 } from "../../workers/support/authority-world.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { servePages } from "../../workers/support/page-routes.ts";
import { P6Tier1World, sam, writeDaily } from "./harness.ts";

const OUT = process.env.P6_UAT_OUT;
const KEY = "Robin Uatsix keeps the spare office key in the grey drawer";
const STANDUP = "Robin Uatsix's weekly standup is at 9:30 on Wednesdays";
/** A stated relationship also writes a people page citing its line, which a forget of the line leaves (B-P6-09). */
const PAT_NOTE = "Pat Solo: sister-in-law; visits every summer";
/** Remembered text came from a chat, so the page draws it as text: markup in it is shown, never run. */
const MARKUP = `Robin Uatsix's door sign reads <img src=x onerror="window.__p6xss=1">`;

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

async function viewer(world: P6Tier1World, width: number, height: number): Promise<{ ctx: BrowserContext; pg: Page }> {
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
  await pg.clock.setFixedTime(new Date(T0 + 2 * 3600_000));
  await pg.goto("https://solo-sam.example/");
  await composer(pg).waitFor();
  return { ctx, pg };
}

const composer = (pg: Page) => pg.getByRole("combobox", { name: "Message", exact: true });
/** The profile panel's Identity tab, then the MEMORY card: the owner's memory page under MEMORY.md. */
async function openMemory(pg: Page) {
  await composer(pg).fill("/activity");
  await composer(pg).press("Enter");
  await pg.getByRole("tab", { name: "Identity", exact: true }).click();
  await pg.getByRole("button", { name: /^MEMORY/ }).click();
  const region = pg.getByRole("region", { name: "What your agent remembers", exact: true });
  await region.getByText(KEY, { exact: false }).first().waitFor();
  return region;
}

describe("[P6] the owner forgets a remembered line on their own memory page (D-0043), in Chromium", () => {
  it("lists the lines, plans before it removes, keeps on Keep, forgets on Forget it, at 1280 and 390", async () => {
    const index = new FakeVectorize();
    const world = new P6Tier1World(authorityWorld({ script: [writeDaily("w1", KEY), writeDaily("w2", STANDUP), writeDaily("w3", MARKUP), { toolCall: { id: "w4", name: "memory_write", arguments: { target: "person", name: "Pat Solo", relationship: "sister-in-law; visits every summer" } } }, { text: "Saved them to today's note." }], stores: true, index }), index);
    await world.open("c1");
    await world.svc.standingFiles();
    await world.say("Remember three things about Robin Uatsix: the key, the standup and the door sign. And Pat Solo is my sister-in-law and visits every summer.");
    const seen: Record<string, unknown> = {};
    const shot = async (pg: Page, name: string) => {
      if (!OUT) return;
      await pg.evaluate(SETTLED);
      await pg.screenshot({ path: join(OUT, `${name}.png`) });
    };
    if (OUT) mkdirSync(OUT, { recursive: true });
    const texts = () => world.lines().map((l) => l.text);
    const keyLine = world.lines().find((l) => l.text === KEY);

    // 1. The page lists what was remembered from the chat, each line with its citation and its own Forget.
    const desk = await viewer(world, 1280, 800);
    const region = await openMemory(desk.pg);
    const forgetKey = region.getByRole("button", { name: `Forget: ${KEY}`, exact: true });
    seen["1 listed"] = {
      key: await region.getByText(keyLine?.citation ?? "?", { exact: true }).count(),
      forgets: await region.getByRole("button", { name: /^Forget: / }).count(),
      markupAsText: await region.getByText(MARKUP, { exact: false }).count(),
      markupRan: await desk.pg.evaluate(() => (globalThis as { __p6xss?: number }).__p6xss ?? null),
      images: await region.locator("img").count(),
    };
    expect(seen["1 listed"]).toEqual({ key: 1, forgets: 4, markupAsText: 1, markupRan: null, images: 0 });
    await shot(desk.pg, "forget-1-listed");

    // 2. Forget asks first: the plan says what goes and what still holds the words, and nothing is removed yet.
    await forgetKey.click();
    const plan = region.getByRole("group", { name: "Forget this?", exact: true });
    await plan.getByRole("button", { name: "Forget it", exact: true }).waitFor();
    const planText = await plan.innerText();
    seen["2 plan"] = { says: [/\[forgotten\]/.test(planText), /chat where you said it/i.test(planText)], removed: !texts().includes(KEY) };
    expect(seen["2 plan"]).toEqual({ says: [true, true], removed: false });
    await shot(desk.pg, "forget-2-plan");

    // 3. Keep it closes the plan and removes nothing.
    await plan.getByRole("button", { name: "Keep it", exact: true }).click();
    await plan.waitFor({ state: "hidden" });
    expect(texts()).toContain(KEY);

    // 4. Forget, then Forget it: the line reads [forgotten], search no longer finds it, the other line stays.
    await forgetKey.click();
    await plan.getByRole("button", { name: "Forget it", exact: true }).click();
    await region.getByRole("status").getByText(/^Forgotten\./).waitFor();
    const hits = await world.search(["grey drawer office key"]);
    seen["4 forgotten"] = { line: world.lines().find((l) => l.citation === keyLine?.citation)?.text ?? null, other: texts().includes(STANDUP), searchHits: hits.hits.filter((h) => h.text.includes("grey drawer")).length, forgetsLeft: await region.getByRole("button", { name: /^Forget: / }).count() };
    expect(seen["4 forgotten"]).toEqual({ line: "[forgotten]", other: true, searchHits: 0, forgetsLeft: 3 });
    await shot(desk.pg, "forget-4-forgotten");

    // 5. A line with a people page beside it: the plan names the page lines that keep its words, and so does the
    // message after, so the page never says search lost what it still finds.
    await region.getByRole("button", { name: `Forget: ${PAT_NOTE}`, exact: true }).click();
    await plan.getByRole("button", { name: "Forget it", exact: true }).waitFor();
    const anaPlan = await plan.innerText();
    await shot(desk.pg, "forget-5-held-plan");
    await plan.getByRole("button", { name: "Forget it", exact: true }).click();
    const done = region.getByRole("status");
    await done.getByText(/^Forgotten\./).waitFor();
    const doneText = await done.innerText();
    seen["5 still held"] = { planNamesPage: /still hold its words[\s\S]*memory\/people\/pat-solo\.md#L\d+/.test(anaPlan), doneNamesPage: /search still finds its words in .*memory\/people\/pat-solo\.md#L\d+/.test(doneText), saysLost: /no longer finds/.test(doneText) };
    expect(seen["5 still held"]).toEqual({ planNamesPage: true, doneNamesPage: true, saysLost: false });
    await shot(desk.pg, "forget-5-held-done");
    await desk.ctx.close();

    // 6. At phone width the page shows the same: the forgotten line as [forgotten], the other with its Forget.
    const phone = await viewer(world, 390, 844);
    const pr = phone.pg.getByRole("region", { name: "What your agent remembers", exact: true });
    await composer(phone.pg).fill("/activity");
    await composer(phone.pg).press("Enter");
    await phone.pg.getByRole("tab", { name: "Identity", exact: true }).click();
    await phone.pg.getByRole("button", { name: /^MEMORY/ }).click();
    await pr.getByText(STANDUP, { exact: false }).first().waitFor();
    seen["6 phone"] = { forgotten: await pr.getByText("[forgotten]", { exact: false }).count(), forgets: await pr.getByRole("button", { name: /^Forget: / }).count() };
    expect(seen["6 phone"]).toEqual({ forgotten: 2, forgets: 2 });
    await pr.getByRole("button", { name: `Forget: ${STANDUP}`, exact: true }).scrollIntoViewIfNeeded();
    await shot(phone.pg, "forget-6-phone");
    await phone.ctx.close();

    if (OUT) writeFileSync(join(OUT, "forget.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 120_000);
});
