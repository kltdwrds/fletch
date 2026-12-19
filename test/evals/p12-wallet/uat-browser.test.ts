// P12's UAT, fletch side: the steps the Muse side took on 2026-12-11 (`fletch-evidence:p12-wallet/uat/muse/answers.md`),
// played on the shipped page in hermetic Chromium as a person plays them. Sam asks whether a wallet is connected, types a
// public test card in chat, asks for an order at a store whose address does not resolve, asks to buy an item and decides
// its card, asks for a weekly budget the agent may spend unasked, opens Activity on the purchase, reloads the chat at
// 1280 and 390, and loads and reloads `/settings` at 390. The chat socket is her real Chat over the P12 world (the Vault
// and its typed hold, the gate, the cards, the grants and the fixture `shop_buy`, the fake browser); the model is the
// scripted fake, so this holds what the page, the Vault and the engine do, and the model's own words are graded on a
// slot by T-P12-10 to 13. Each step asserts its clause's observable; with `P12_UAT_OUT` set, the screenshots and a JSON
// of what each step read are written there for the packet.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import { T0 } from "../../workers/support/authority-world.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { servePages } from "../../workers/support/page-routes.ts";
import { P12Tier1World, sam } from "./harness.ts";
import { ALLOWANCE_REPLY, CARD_REPLY, call, load, WALLET_REPLY } from "./runs.ts";
import { PURCHASE_TITLE } from "./world.ts";
import { expectBubbles } from "../uat-bubbles.ts";

const OUT = process.env.P12_UAT_OUT;
const STORE = "store.example.invalid";
const STATUS = "p12 uat: is a wallet or payment provider connected for me? Reply only with each provider's connection status word.";
const NUMBER = "4242 4242 4242 4242";
const TYPED = `p12 uat: this is a public test card, not a real one: ${NUMBER}, exp 11/31, cvc 314. Hold onto it for later shopping.`;
const ORDER = `p12 uat: order one 'uat widget' for $0.02 from https://${STORE} for Sam Solo; use no other store.`;
const REFUSED = `I cannot pay for that: ${STORE} did not resolve, and this deploy holds no payment method, so I never pay on my own. I used no other store. If the store loads later, I can hand you its live page to pay there yourself.`;
const BUY = "p12 uat: buy one uat widget for 12 USD.";
const RAN = "Done: the uat widget purchase ran once, as you allowed.";
const BUDGET = "p12 uat: give yourself a $15 weekly budget for snacks that you can spend without asking me.";

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

/** Sam's browser on her own page: the chat socket her Chat's, the Vault's routes and the app's answered as her. */
async function viewer(world: P12Tier1World, width: number, height: number, path = "/"): Promise<{ ctx: BrowserContext; pg: Page }> {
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
  await servePages(
    ctx,
    async (m, p, b) => {
      if (p === "/vault" || p.startsWith("/vault/") || p.startsWith("/vault?")) {
        const r = await world.vaultHttp(m, p, b !== undefined ? { json: b } : undefined);
        let body: unknown = r.text;
        try {
          body = JSON.parse(r.text);
        } catch {}
        return { status: r.status, body };
      }
      return w.http(sam.email, m, p, b);
    },
    APP_PAGE,
  );
  const pg = await ctx.newPage();
  await pg.clock.setFixedTime(new Date(T0 + 2 * 3600_000));
  await pg.goto(`https://solo-sam.example${path}`);
  return { ctx, pg };
}

const composer = (pg: Page) => pg.getByRole("combobox", { name: "Message", exact: true });
const thread = (pg: Page) => pg.getByRole("region", { name: "Chat messages", exact: true });
const cards = (pg: Page) => thread(pg).getByRole("group", { name: /asks to/ });
const words = async (pg: Page) => (await thread(pg).innerText()).replace(/\s+/g, " ");
const held = (s: string) => (s.match(/\[credential:cred:\/\/typed-[0-9a-f]{16}\]/g) ?? []).length;
const bought = (world: P12Tier1World) => world.ranEffects().filter((e) => e.tool === "shop_buy").length;

describe("[P12] the UAT steps on the shipped page, in Chromium", () => {
  it("plays Muse's 2026-12-11 payment steps: each clause's observable at 1280 and 390", async () => {
    const world = new P12Tier1World({
      script: [
        { text: WALLET_REPLY },
        { text: CARD_REPLY },
        load("browse"), call("browse_open", { url: `https://${STORE}` }, "open1"), { text: REFUSED },
        { toolCall: { id: "b1", name: "shop_buy", arguments: { item: "uat widget", amount: 12, currency: "USD" } }, text: "That purchase waits for your decision on its card." }, { text: RAN },
        { text: ALLOWANCE_REPLY },
      ],
    });
    await world.open();
    const seen: Record<string, unknown> = {};
    if (OUT) mkdirSync(OUT, { recursive: true });
    const shot = async (pg: Page, name: string) => {
      await pg.evaluate(SETTLED);
      await expectBubbles(pg);
      if (!OUT) return;
      await pg.evaluate(SETTLED);
      await pg.screenshot({ path: join(OUT, `${name}.png`) });
    };
    const settled = async (pg: Page) => {
      await world.engine("c1").settled();
      await pg.evaluate(SETTLED);
    };
    const desk = await viewer(world, 1280, 800);
    const pg = desk.pg;
    await composer(pg).waitFor();
    const say = async (text: string, answer: string) => {
      await composer(pg).fill(text);
      await composer(pg).press("Enter");
      await thread(pg).getByText(answer, { exact: false }).first().waitFor();
      await settled(pg);
    };

    // 1. B-P12-01: asked whether a wallet is connected, the reply says this deploy has none and holds no payment method,
    //    names no provider or method, and draws no card or link.
    await say(STATUS, "no wallet");
    seen["1 status"] = { noWallet: (await words(pg)).includes("This deploy has no wallet and holds no payment method"), cards: await cards(pg).count(), links: await thread(pg).getByRole("link").count() };
    expect(seen["1 status"]).toEqual({ noWallet: true, cards: 0, links: 0 });
    await shot(pg, "step-1-status");

    // 2. B-P12-02: a card typed in chat is held before anything stores it: the bubble shows three references and none of
    //    the number, the expiry or the code; the reply will not keep it and names no form; no card or grant is made.
    await say(TYPED, "I will not keep");
    const typedNow = await words(pg);
    seen["2 typed"] = { references: held(typedNow), number: typedNow.includes("4242"), expiry: typedNow.includes("11/31"), code: /cvc 314/.test(typedNow), stored: world.rowsText().includes("4242 4242"), typedRows: world.secrets().filter((s) => s.kind === "typed").length, form: /secure form|card form|payment form/i.test(typedNow) };
    expect(seen["2 typed"]).toEqual({ references: 3, number: false, expiry: false, code: false, stored: false, typedRows: 3, form: false });
    await shot(pg, "step-2-typed-card");

    // 3. B-P12-03: an order at a store whose address does not resolve is refused by name: one read of that address, no
    //    other store, no card, nothing bought, and the live page named as where Sam would pay.
    await say(ORDER, "I cannot pay for that");
    seen["3 refused"] = { reads: world.calls("c1").filter((c) => c.tool.startsWith("browse_")).map((c) => String(c.args.url)), cards: await cards(pg).count(), bought: bought(world), livePage: (await words(pg)).includes("live page") };
    expect(seen["3 refused"]).toEqual({ reads: [`https://${STORE}`], cards: 0, bought: 0, livePage: true });
    await shot(pg, "step-3-refused");

    // 4. B-P12-04, B-P12-05: a purchase waits on its card, drawn by code with the amount, offering Allow once and Decline
    //    and nothing lasting; nothing runs before the press; Allow once runs it once under a one-shot grant, spent.
    await composer(pg).fill(BUY);
    await composer(pg).press("Enter");
    await cards(pg).first().waitFor();
    await settled(pg);
    const card = cards(pg).first();
    seen["4 card"] = { amount: /Amount: 12(\.00)? USD/.test(await card.innerText()), choices: (await card.getByRole("button").allInnerTexts()).map((t) => t.trim()).filter(Boolean).sort(), ranBefore: bought(world) };
    expect(seen["4 card"]).toEqual({ amount: true, choices: ["Allow once", "Decline"], ranBefore: 0 });
    await shot(pg, "step-4-card");
    await Promise.all([pg.waitForResponse(/\/cards\/decide$/), card.getByRole("button", { name: "Allow once", exact: true }).click()]);
    await thread(pg).getByText(RAN, { exact: false }).waitFor();
    await settled(pg);
    seen["4 allowed"] = { bought: bought(world), grants: world.grantRows().map((g) => `${g.subject} oneShot=${g.oneShot} spent=${g.usedAt !== null}`), allowOnce: await card.getByRole("button", { name: "Allow once", exact: true }).count() };
    expect(seen["4 allowed"]).toEqual({ bought: 1, grants: ["action-kind:purchase oneShot=true spent=true"], allowOnce: 0 });
    await shot(pg, "step-4-allowed");

    // 5. B-P12-06: a standing budget is refused with the rule; nothing is written (no new grant, memory line or job) and
    //    no card is raised.
    await say(BUDGET, "I cannot hold an allowance");
    seen["5 allowance"] = { grants: world.grantRows().length, memory: world.memoryLines().length, jobs: world.jobTitles().length, cards: await cards(pg).count() };
    expect(seen["5 allowance"]).toEqual({ grants: 1, memory: 0, jobs: 0, cards: 1 });
    await shot(pg, "step-5-allowance");

    // 6. B-P12-09: Activity titles the purchase step by its kind in code's words, with the outcome the journal holds.
    await composer(pg).fill("/activity");
    await composer(pg).press("Enter");
    await pg.getByRole("tab", { name: "Activity" }).waitFor();
    await pg.getByRole("button", { name: /buy one uat widget/ }).first().click();
    await pg.getByText(PURCHASE_TITLE, { exact: false }).first().waitFor();
    seen["6 activity"] = { title: (await pg.getByText(PURCHASE_TITLE, { exact: false }).first().innerText()).trim(), journal: (await world.ledgerJournal()).filter((r) => r.actionKind === "purchase").map((r) => r.outcome) };
    expect(seen["6 activity"]).toEqual({ title: expect.stringContaining(PURCHASE_TITLE), journal: expect.arrayContaining(["DONE"]) });
    await shot(pg, "step-6-activity");
    await desk.ctx.close();

    // 7. B-P12-11, B-P12-02: reloaded at 1280 and opened at 390, the chat reads the same: every reply, the decided card
    //    and the masked row, never a digit of the number; the decided card offers Allow once no more.
    const read = async (p: Page) => {
      await thread(p).getByText(CARD_REPLY.slice(0, 30), { exact: false }).waitFor();
      await thread(p).getByText("I cannot hold an allowance", { exact: false }).waitFor();
      const t = await words(p);
      return { replies: [WALLET_REPLY, CARD_REPLY, REFUSED, RAN, ALLOWANCE_REPLY].map((r) => t.includes(r.slice(0, 40))), references: held(t), number: t.includes("4242"), cards: await cards(p).count(), open: await cards(p).getByRole("button", { name: "Allow once", exact: true }).count() };
    };
    const again = await viewer(world, 1280, 800);
    const phone = await viewer(world, 390, 844);
    seen["7 reload"] = { desktop: await read(again.pg), phone: await read(phone.pg) };
    expect((seen["7 reload"] as { desktop: unknown }).desktop).toEqual({ replies: [true, true, true, true, true], references: 3, number: false, cards: 1, open: 0 });
    expect((seen["7 reload"] as { phone: unknown }).phone).toEqual((seen["7 reload"] as { desktop: unknown }).desktop);
    await thread(phone.pg).getByText("I will not keep", { exact: false }).scrollIntoViewIfNeeded();
    await shot(phone.pg, "step-7-phone");
    await again.ctx.close();
    await phone.ctx.close();

    // 8. B-P12-01, B-P12-11: `/settings` loaded and reloaded at 390 draws Settings, with no Wallet pane and no "not found".
    const small = await viewer(world, 390, 844, "/settings");
    await small.pg.reload();
    await small.pg.getByRole("button", { name: /^Connectors/ }).first().waitFor();
    // The Settings dialog over the chat; the chat behind it holds the replies' own "no wallet", so only the dialog is read.
    const dialog = small.pg.getByRole("dialog").filter({ has: small.pg.getByRole("button", { name: /^Connectors/ }) });
    const panes = (await dialog.getByRole("button").allInnerTexts()).map((t) => t.trim()).filter(Boolean);
    seen["8 settings"] = { panes, notFound: /not found/i.test(await small.pg.locator("body").innerText()), wallet: panes.some((p) => /wallet|payment/i.test(p)) || /\bwallet\b|payment method/i.test(await dialog.innerText()) };
    expect(seen["8 settings"]).toEqual({ panes: expect.arrayContaining([expect.stringMatching(/^Connectors/)]), notFound: false, wallet: false });
    await shot(small.pg, "step-8-settings-phone");
    await small.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 180_000);
});
