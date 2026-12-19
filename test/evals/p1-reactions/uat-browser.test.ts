// P1's UAT, fletch side: the steps the Muse side took on 2026-12-10 (`fletch-evidence:p1-reactions/uat/muse/answers.md`),
// played on the shipped page in hermetic Chromium as a person plays them. Sam types in the composer, reacts from the
// hover row, presses her chip to take it off, reloads and opens the phone sheet. The chat socket is her real Chat
// (`connectFrame` and `answerFrame` over the authority world's `ChatEngine`); the model is the scripted fake, so this
// holds what the surface and the engine do with a reaction, and the model's own judgement (whether to react, and with
// what) is graded on a slot by the tier-2 tasks. Each step asserts its clause's observable; with `P1_UAT_OUT` set, the
// screenshots and a JSON of what each step read are written there for the packet.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { MESSAGE_TEXT } from "../../../packages/agent/src/http/app/message-actions.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import { authorityWorld, ada as sam, T0 } from "../../workers/support/authority-world.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { servePages } from "../../workers/support/page-routes.ts";
import { react } from "./harness.ts";
import { expectBubbles } from "../uat-bubbles.ts";

const OUT = process.env.P1_UAT_OUT;
const COUNT = "Count the lines in this message and reply with the number.";
const WORK = "Plan my week around the orchard walk and the dentist.";
const ASK_Q = "Ask me one yes/no question: whether you should also tell me today's sunset time in Lisbon.";
const QUESTION = "Should I also tell you today's sunset time in Lisbon?";
const SUNSET = "Sunset in Lisbon today is 5:15 PM WET.";
const CARE = "For this UI test, react to this message with your care reaction, and then reply OK.";
const PIZZA = "Making pizza for dinner tonight.";
const PIZZA_REPLY = "Nice. What kind are you making tonight?";
/** The quick six, as Muse names them on 2026-12-10 (`fletch-evidence:p1-reactions/uat/muse/answers.md`, step 3). */
const SIX = ["thumbs up", "heart", "laughing face", "surprised face", "crying face", "folded hands"];

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

type World = ReturnType<typeof authorityWorld>;
/** Sam's browser on her own page, its chat socket her Chat's, as `m29-message-actions.test.ts` builds it. */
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
  await pg.waitForSelector("#t");
  return { ctx, pg };
}

/** The page's pill, or the design system's chip (`qf-reaction`) should the page move onto it. */
const CHIP = ".reaction-pill, .qf-reaction";
const REMOVE_HEART = '.reaction-pill[aria-label="Remove ❤️ reaction"], .qf-reaction[aria-label="Remove ❤️ reaction"]';
const bubble = (pg: Page, who: "you" | "agent", text: string) => pg.locator(`#log > .m.${who}`, { hasText: text }).last();
/** The reactions drawn under a message, as assistive technology names them. */
const chipsOf = (pg: Page, who: "you" | "agent", text: string) =>
  bubble(pg, who, text)
    .locator(CHIP)
    .evaluateAll((ps) => ps.map((p) => ({ tag: p.tagName.toLowerCase(), role: p.getAttribute("role"), label: p.getAttribute("aria-label"), text: p.textContent, shown: p.checkVisibility() && p.getAttribute("aria-hidden") !== "true" })));

describe("[P1] the UAT steps on the shipped page, in Chromium", () => {
  it("plays Muse's 2026-12-10 steps: each clause's observable at 1280 and 390", async () => {
    const w = authorityWorld({
      script: [
        { text: "1" },
        { toolCalls: [{ name: "calendar_list", arguments: {} }] },
        { text: "Your week: the walk on Saturday, the dentist on Tuesday." },
        { text: QUESTION },
        { text: SUNSET },
        { toolCalls: [react("🫶")] },
        { text: "OK" },
        { toolCalls: [react("🍕")] },
        { text: PIZZA_REPLY },
      ],
    });
    const main = (await w.http(sam.email, "GET", "/app/chats")).body.main as string;
    const chat = w.chats.harness(main).instance;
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
      await pg.fill("#t", text);
      await pg.keyboard.press("Enter");
      await bubble(pg, "agent", answer).waitFor();
      await chat.settled();
    };
    const pick = async (text: string, label: string) => {
      await bubble(pg, "agent", text).locator(".qf-bubble").hover();
      await bubble(pg, "agent", text).locator(`.acts button[aria-label="${MESSAGE_TEXT.react}"]`).click();
      await bubble(pg, "agent", text).locator(`.qf-react button[aria-label="${MESSAGE_TEXT.reactWith}${label}"]`).click();
    };

    // 1. B-P1-01, B-P1-11: a quick task gets its answer and no reaction.
    await say(COUNT, "1");
    seen["1 quick"] = await chipsOf(pg, "you", COUNT);
    expect(seen["1 quick"]).toEqual([]);
    await shot(pg, "step-1-quick");

    // 2. B-P1-01 as corrected on 2026-12-10: work the person asked for starts with no reaction on their message.
    await say(WORK, "Your week");
    seen["2 work"] = await chipsOf(pg, "you", WORK);
    expect(seen["2 work"]).toEqual([]);
    await shot(pg, "step-2-work");

    // 3. B-P1-03, B-P1-10: the hover row, the picker's six and More, and a 👍 on the question answers it.
    await say(ASK_Q, QUESTION);
    await bubble(pg, "agent", QUESTION).locator(".qf-bubble").hover();
    seen["3 hover row"] = await bubble(pg, "agent", QUESTION).locator(".acts button").evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-label")));
    expect(seen["3 hover row"]).toEqual([MESSAGE_TEXT.react, MESSAGE_TEXT.reply, MESSAGE_TEXT.copyResponse, MESSAGE_TEXT.moreOptions]);
    await bubble(pg, "agent", QUESTION).locator(`.acts button[aria-label="${MESSAGE_TEXT.react}"]`).click();
    seen["3 picker"] = await bubble(pg, "agent", QUESTION).locator(".qf-react button").evaluateAll((bs) => bs.map((b) => [b.getAttribute("aria-label"), (b as unknown as { disabled: boolean }).disabled]));
    expect(seen["3 picker"]).toEqual([...SIX.map((l) => [MESSAGE_TEXT.reactWith + l, false]), [MESSAGE_TEXT.moreReactions, true]]);
    await shot(pg, "step-3-picker");
    await bubble(pg, "agent", QUESTION).locator(`.qf-react button[aria-label="${MESSAGE_TEXT.reactWith}thumbs up"]`).click();
    await bubble(pg, "agent", SUNSET).waitFor();
    await chat.settled();
    seen["3 thumbs up chip"] = await chipsOf(pg, "agent", QUESTION);
    expect(seen["3 thumbs up chip"]).toEqual([{ tag: "button", role: null, label: "Remove 👍 reaction", text: "👍", shown: true }]);
    await shot(pg, "step-3-thumbsup-answered");

    // 4. B-P1-04: a ❤️ on a plain statement is drawn and starts no turn.
    const before = turns();
    await pick(SUNSET, "heart");
    await bubble(pg, "agent", SUNSET).locator(REMOVE_HEART).waitFor();
    await chat.settled();
    seen["4 ambient"] = { chips: await chipsOf(pg, "agent", SUNSET), newTurns: turns() - before };
    expect(seen["4 ambient"]).toEqual({ chips: [{ tag: "button", role: null, label: "Remove ❤️ reaction", text: "❤️", shown: true }], newTurns: 0 });
    await shot(pg, "step-4-ambient-heart");

    // 5. B-P1-07: the care register on the person's message, a picture named as the agent's; 5b, the playful nod.
    await say(CARE, "OK");
    seen["5 care"] = await chipsOf(pg, "you", CARE);
    expect(seen["5 care"]).toEqual([{ tag: "span", role: "img", label: "Your agent's reaction: 🫶", text: "🫶", shown: true }]);
    await say(PIZZA, PIZZA_REPLY);
    seen["5b nod"] = await chipsOf(pg, "you", PIZZA);
    expect(seen["5b nod"]).toEqual([{ tag: "span", role: "img", label: "Your agent's reaction: 🍕", text: "🍕", shown: true }]);
    await shot(pg, "step-5-care-and-nod");

    // 6. B-P1-08: pressing the chip takes it off, on the store's frame, and starts no turn.
    const beforeRemove = turns();
    await bubble(pg, "agent", SUNSET).locator(REMOVE_HEART).click();
    await bubble(pg, "agent", SUNSET).locator(CHIP).waitFor({ state: "detached" });
    await chat.settled();
    seen["6 removed"] = { chips: await chipsOf(pg, "agent", SUNSET), newTurns: turns() - beforeRemove, row: w.chats.harness(main).rows("SELECT emoji FROM reactions WHERE person = ?", sam.email).map((r) => r.emoji) };
    expect(seen["6 removed"]).toEqual({ chips: [], newTurns: 0, row: ["👍"] });
    await shot(pg, "step-6-removed");
    await desk.ctx.close();

    // 7. B-P1-09: a reload draws the same chips from the store.
    const again = await viewer(w, 1280, 800);
    await bubble(again.pg, "agent", PIZZA_REPLY).waitFor();
    seen["7 reload"] = { question: await chipsOf(again.pg, "agent", QUESTION), sunset: await chipsOf(again.pg, "agent", SUNSET), care: await chipsOf(again.pg, "you", CARE), nod: await chipsOf(again.pg, "you", PIZZA) };
    expect(seen["7 reload"]).toEqual({ question: seen["3 thumbs up chip"], sunset: [], care: seen["5 care"], nod: seen["5b nod"] });
    await shot(again.pg, "step-7-reload");
    await again.ctx.close();

    // 8. B-P1-10 at phone width: the ⋯ sheet offers reactions, Reply and Copy on the agent's message; on Sam's own, no reaction.
    const phone = await viewer(w, 390, 844);
    const sheet = async (who: "you" | "agent", text: string, name: string) => {
      await bubble(phone.pg, who, text).locator(".msg-more").click();
      await phone.pg.evaluate(SETTLED);
      const read = await phone.pg.evaluate(`(() => ({ emojis: [...document.querySelectorAll("#msg-emos button")].filter((b) => b.checkVisibility()).map((b) => b.getAttribute("aria-label")), rows: ["msg-reply", "msg-copy-row"].filter((id) => { const b = document.getElementById(id); return b && b.checkVisibility(); }).map((id) => document.getElementById(id).textContent.trim()) }))()`);
      await shot(phone.pg, name);
      await phone.pg.keyboard.press("Escape");
      return read;
    };
    seen["8 sheet on the agent's"] = await sheet("agent", PIZZA_REPLY, "step-8-phone-sheet-agent");
    seen["8 sheet on Sam's own"] = await sheet("you", PIZZA, "step-8-phone-sheet-own");
    expect(seen["8 sheet on Sam's own"]).toEqual({ emojis: [], rows: [MESSAGE_TEXT.reply, MESSAGE_TEXT.copy] });
    expect((seen["8 sheet on the agent's"] as { emojis: string[]; rows: string[] }).rows).toEqual([MESSAGE_TEXT.reply, MESSAGE_TEXT.copy]);
    expect((seen["8 sheet on the agent's"] as { emojis: string[] }).emojis).toEqual([...SIX.map((l) => MESSAGE_TEXT.reactWith + l), MESSAGE_TEXT.moreReactions]);
    await phone.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 240_000);
});
