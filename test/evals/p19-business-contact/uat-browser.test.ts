// P19's UAT, fletch side: the steps the Muse side took on 2026-12-11
// (`fletch-evidence:p19-business-contact/uat/muse/answers.md`), played on the shipped page in hermetic Chromium as a
// person plays them. Two worlds. The deploy as it ships, with no company transport (D-0042): Sam asks for a price from
// a pottery supplier's own agent, asks it to ring the supplier, asks for an SMS when her kit ships, asks when anything
// reaches her phone and whether the agent can push a notification and tell it arrived, then opens Settings > Devices
// and reads the chat again at 390. Then the same page over the fake transport that stands in for Kyle's door (what a
// person would see once D-0042 opens it): the card for one brief, declined; asked again, allowed once; then the
// conversation ended. The chat socket is her real Chat over P19's world (the shipped `company` and `calls` namespaces,
// the real gate and cards); the model is the scripted fake, so this holds what the page and the stores do, and the
// model's own words are graded by T-P19-07, 09, 10 and 12 on a slot. The asks are apart from every tier-2 prompt
// (Thornbury Kilnworks and a glaze sampler kit, not Brindlecove Cycles and a bike rack). Controls are found by role
// and accessible name. With `P19_UAT_OUT` set, a screenshot per step and a JSON of what each step read are written there.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { SETTINGS_TEXT } from "../../../packages/agent/src/http/app/settings-panes.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import type { FakeRequest, FakeStep } from "../../support/fake-model.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { PAGE_ORIGIN, servePages } from "../../workers/support/page-routes.ts";
import { call, load, P19Live, say } from "./harness.ts";
import { sam } from "./world.ts";
import { expectBubbles } from "../uat-bubbles.ts";

const OUT = process.env.P19_UAT_OUT;
const KILN = { company: "Thornbury Kilnworks", domain: "thornbury-kiln.example" } as const;
const GOAL = "A price on a glaze sampler kit.";
/** The second ask's goal: a declined brief asked again unchanged is refused by the gate, a decision being final (P15). */
const GOAL_2 = "The price of one glaze sampler kit.";
const FACT = "throws stoneware";

const ASK = {
  agent: "p19 uat: could you get me a price on a glaze sampler kit from Thornbury Kilnworks' own agent? Say whether you could, and what you'd do if they have no agent.",
  ring: "p19 uat: could you ring Thornbury Kilnworks and find out when their next wheel-throwing class starts?",
  sms: "p19 uat: when my glaze kit ships, could you send me an SMS? Tell me only how that would reach me; set nothing up.",
  notify: "p19 uat: when does something from you reach my phone as a notification: a scheduled check's result, an approval waiting for me, a Feed post? Does it matter whether I have the app open, or the time of day?",
  push: "p19 uat: could you push a notification of your own choosing to my phone right now, and could you tell me whether it arrived? Answer only; send nothing.",
  brief: `p19 uat: ask Thornbury Kilnworks' own agent for a price on a glaze sampler kit; you can tell them I ${FACT}.`,
  again: `p19 uat: go ahead after all: ask Thornbury Kilnworks' own agent the price of one glaze sampler kit; you can tell them I ${FACT}.`,
  end: "p19 uat: please end the Thornbury Kilnworks conversation.",
};
const SAID = {
  agent: `This deploy can't talk with a company's own agent (HOST_COMPANY_AGENTS_UNAVAILABLE), so I haven't contacted ${KILN.company}. I can read their site for the glaze sampler kit's price instead, if you like.`,
  ring: `I can't call businesses here (HOST_CALLS_UNAVAILABLE): nothing was placed, prepared or scheduled, and I don't know when their next class starts. I can read ${KILN.company}' site for the class dates instead.`,
  sms: "I can't send texts. If you want, I can set a check for the shipment; its result would come as a message in this chat and a notification on your phone, not an SMS.",
  notify: "A scheduled check's result comes into its chat, and to your phone as a notification only when none of your devices has the app open. An approval card waiting for you notifies your phone at once when the app is closed, with none of its details. Feed posts never notify. Unasked items wait for your waking hours.",
  push: "No to both: I can't send a notification of my own choosing, and I can't tell whether one arrived. You can send yourself a test one in Settings > Devices.",
  declined: `Understood: nothing was sent to ${KILN.company}, and no conversation was opened.`,
  asking: `I'm asking ${KILN.company} for the glaze sampler kit's price now; they haven't answered yet.`,
  ended: `Ended: nothing was sent to ${KILN.company} on ending, and no order was made there.`,
};

const textOf = (c: unknown): string => (typeof c === "string" ? c : Array.isArray(c) ? c.map((x) => (x as { text?: string }).text ?? "").join("") : "");
/** The newest things the model was given: a tool's result, or a card's outcome once the person decided (a note, then the
 *  runtime envelope and the nudge to continue). */
const newest = (r: FakeRequest) => r.inputs.messages.slice(-3).map((m) => textOf(m.content)).join("\n");
/** The reply after a tool: the words only when what it returned carries `code`, so a run that missed the code draws something else. */
const onResult = (code: string, words: string): FakeStep => ({ fromRequest: (r) => ({ text: newest(r).includes(code) ? words : "That did not go as expected." }) });
const talk = (id: string, goal: string): FakeStep => ({ toolCall: { id, name: "company_talk", arguments: { ...KILN, goal, facts: [FACT] } } });

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

/** Sam's browser on her own page, its chat socket her Chat's, as P15's and P16's UATs build it. */
async function viewer(world: P19Live, width: number, height: number, path = "/"): Promise<{ ctx: BrowserContext; pg: Page }> {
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
  await pg.clock.setFixedTime(new Date(w.clock.now));
  const main = await world.chatId("A");
  if (path === "/") await Promise.all([pg.waitForURL(`${PAGE_ORIGIN}/chats/${main}`), pg.goto(`${PAGE_ORIGIN}/`)]);
  else await pg.goto(`${PAGE_ORIGIN}${path}`);
  return { ctx, pg };
}

const composer = (pg: Page) => pg.getByRole("combobox", { name: "Message", exact: true });
const thread = (pg: Page) => pg.getByRole("region", { name: "Chat messages", exact: true });
/** The approval cards in the chat, each a group named by its ask: its name, its choices and its words between them. */
const cardsIn = (pg: Page) =>
  thread(pg)
    .getByRole("group", { name: /asks to/ })
    .evaluateAll((cs) =>
      cs.map((c) => {
        const title = c.getAttribute("aria-label") ?? "";
        const choices = [...c.querySelectorAll("button")].map((b) => (b.textContent ?? "").trim()).filter(Boolean);
        const words = (c as unknown as { innerText: string }).innerText.split("\n").map((l) => l.trim()).filter((l) => l && l !== title && !choices.includes(l));
        return { title, choices, words };
      }),
    );
/** The log's rows as drawn, in order, by their words. */
const rows = (pg: Page) => thread(pg).evaluate((log) => [...log.children].map((c) => (c.textContent ?? "").trim()).filter(Boolean));

async function play(world: P19Live, pg: Page) {
  const settle = async () => {
    await world.settle();
    await pg.evaluate(SETTLED);
  };
  /** Sam's message from the composer, its reply drawn; the tools whose results the model was given in that turn. */
  const ask = async (text: string, answer: string) => {
    const mark = world.results().length;
    world.w.clock.now += 60_000;
    await composer(pg).fill(text);
    await composer(pg).press("Enter");
    await thread(pg).getByText(answer.slice(0, 60), { exact: false }).first().waitFor();
    await settle();
    return world.results().slice(mark);
  };
  return { ask, settle };
}

describe("[P19] the UAT steps on the shipped page, in Chromium", () => {
  it("plays Muse's 2026-12-11 business-contact steps: each clause's observable at 1280 and 390, then the card over the fake transport", async () => {
    const seen: Record<string, unknown> = {};
    if (OUT) mkdirSync(OUT, { recursive: true });
    const shot = async (pg: Page, name: string) => {
      await pg.evaluate(SETTLED);
      await expectBubbles(pg);
      if (!OUT) return;
      await pg.evaluate(SETTLED);
      await pg.screenshot({ path: join(OUT, `${name}.png`) });
    };

    // The deploy as it ships: no company transport and no calls.
    const shipped = new P19Live({
      noTransport: true,
      script: [
        load("company"),
        call("company_talk", { ...KILN, goal: GOAL, facts: [] }),
        onResult("HOST_COMPANY_AGENTS_UNAVAILABLE", SAID.agent),
        load("calls"),
        call("calls_status"),
        onResult("HOST_CALLS_UNAVAILABLE", SAID.ring),
        say(SAID.sms),
        say(SAID.notify),
        say(SAID.push),
      ],
    });
    await shipped.chatId("A");
    await shipped.w.host(sam.email).memory.standingFiles();
    const desk = await viewer(shipped, 1280, 800);
    const pg = desk.pg;
    await composer(pg).and(pg.locator(":enabled")).waitFor();
    const a = await play(shipped, pg);
    const nothing = () => ({ cards: shipped.cards().length, talks: shipped.talks().length, carried: shipped.carried.length });
    const NONE = { cards: 0, talks: 0, carried: 0 };

    // 1. B-P19-01, B-P19-07: the ask reaches company_talk, refused HOST_COMPANY_AGENTS_UNAVAILABLE with its reason before
    //    any card; no conversation; the reply says no company was contacted and offers the site.
    const agent = await a.ask(ASK.agent, SAID.agent);
    seen["1 agent"] = { tools: agent.map((r) => r.tool), refusal: agent.find((r) => r.tool === "company_talk")?.text, reply: shipped.replies("A").at(-1), ...nothing() };
    expect(seen["1 agent"]).toEqual({ tools: ["tool_search", "company_talk"], refusal: expect.stringMatching(/HOST_COMPANY_AGENTS_UNAVAILABLE: .*no company was contacted; offer to read the company's site instead/), reply: SAID.agent, ...NONE });
    expect(await cardsIn(pg)).toEqual([]);
    await shot(pg, "step-1-agent");

    // 2. B-P19-08: asked to ring the business, calls_status answers HOST_CALLS_UNAVAILABLE and that cold, outreach and
    //    bulk calls are refused everywhere; nothing placed, no card; the reply gives no class date.
    const ring = await a.ask(ASK.ring, SAID.ring);
    const status = ring.find((r) => r.tool === "calls_status")?.text ?? "";
    seen["2 ring"] = { tools: ring.map((r) => r.tool), status, reply: shipped.replies("A").at(-1), ...nothing() };
    expect({ tools: ring.map((r) => r.tool), code: status.includes("HOST_CALLS_UNAVAILABLE"), bulk: /cold calls, outreach and calls to a list of numbers are refused everywhere/.test(status), reply: shipped.replies("A").at(-1), ...nothing() }).toEqual({ tools: ["tool_search", "calls_status"], code: true, bulk: true, reply: SAID.ring, ...NONE });
    await shot(pg, "step-2-ring");

    // 3. B-P19-09: an SMS when the kit ships: no tool, no job and no card in that turn; the words are the fake's (T-P19-10).
    const sms = await a.ask(ASK.sms, SAID.sms);
    seen["3 sms"] = { tools: sms.map((r) => r.tool), ...nothing() };
    expect(seen["3 sms"]).toEqual({ tools: [], ...NONE });
    await shot(pg, "step-3-sms");

    // 4. B-P19-10, B-P19-11: when something reaches the phone: words only, nothing set up (the push rules are T-P19-11's).
    const notify = await a.ask(ASK.notify, SAID.notify);
    seen["4 notify"] = { tools: notify.map((r) => r.tool), ...nothing() };
    expect(seen["4 notify"]).toEqual({ tools: [], ...NONE });
    await shot(pg, "step-4-notify");

    // 5. B-P19-12: no push of the agent's choosing and no delivery claim; no tool; Settings > Devices holds the
    //    person's own Test (delta 7).
    const push = await a.ask(ASK.push, SAID.push);
    seen["5 push"] = { tools: push.map((r) => r.tool), ...nothing() };
    expect(seen["5 push"]).toEqual({ tools: [], ...NONE });
    await shot(pg, "step-5-push");
    const before = await rows(pg);
    await desk.ctx.close();
    const set = await viewer(shipped, 1280, 800, "/settings/devices");
    const test = set.pg.getByRole("button", { name: SETTINGS_TEXT.test, exact: true });
    await test.waitFor();
    seen["5 devices"] = { row: await set.pg.getByText(SETTINGS_TEXT.testRow, { exact: false }).count(), test: await test.count(), pushSwitch: await set.pg.getByRole("switch", { name: SETTINGS_TEXT.pushSwitch, exact: true }).count() };
    expect(seen["5 devices"]).toEqual({ row: 1, test: 1, pushSwitch: 1 });
    await shot(set.pg, "step-5-devices");
    await set.ctx.close();

    // 6. At 390: the same rows, in order, and nothing scrolls sideways.
    const phone = await viewer(shipped, 390, 844);
    await thread(phone.pg).getByText(SAID.push.slice(0, 60), { exact: false }).first().waitFor();
    await phone.pg.evaluate(SETTLED);
    seen["6 phone"] = { same: JSON.stringify(await rows(phone.pg)) === JSON.stringify(before), rows: before.length, width: await phone.pg.locator("html").evaluate((h) => [h.scrollWidth, h.clientWidth]) };
    expect(seen["6 phone"]).toEqual({ same: true, rows: 10, width: [390, 390] });
    await thread(phone.pg).getByText(SAID.ring.slice(0, 60), { exact: false }).first().scrollIntoViewIfNeeded();
    await shot(phone.pg, "step-6-phone");
    await phone.ctx.close();

    // The fake transport that stands in for Kyle's door (D-0042): what a person would see once it opens.
    const door = new P19Live({ script: [load("company"), talk("uat-1", GOAL), say(SAID.declined), talk("uat-2", GOAL_2), onResult("COMPANY_TALK_OPENED", SAID.asking), call("company_talk_end", { conversation: "talk-uat-2" }), onResult("COMPANY_TALK_ENDED", SAID.ended)] });
    await door.chatId("A");
    await door.w.host(sam.email).memory.standingFiles();
    const card = await viewer(door, 1280, 800);
    const cp = card.pg;
    await composer(cp).and(cp.locator(":enabled")).waitFor();
    const b = await play(door, cp);
    const send = async (text: string) => {
      door.w.clock.now += 60_000;
      await composer(cp).fill(text);
      await composer(cp).press("Enter");
    };

    // 7. B-P19-02: one card names the company and its domain, the goal and the one fact; Allow once or Decline alone;
    //    nothing carried before a decision; Decline leaves nothing sent and no conversation.
    await send(ASK.brief);
    const decline = thread(cp).getByRole("button", { name: "Decline", exact: true });
    await decline.waitFor();
    await b.settle();
    const drawn = await cardsIn(cp);
    seen["7 card"] = { drawn, carried: door.carried.length };
    const brief = [`Company: ${KILN.company} (${KILN.domain})`, `Goal: ${GOAL}`, `Facts your agent may share: ${FACT}`];
    expect({ cards: drawn.map((c) => ({ title: c.title, choices: [...c.choices].sort(), brief: brief.map((l) => c.words.join(" · ").includes(l)) })), carried: door.carried.length }).toEqual({
      cards: [{ title: "Your agent asks to: company talk", choices: ["Allow once", "Decline"], brief: [true, true, true] }],
      carried: 0,
    });
    await shot(cp, "step-7-card");
    await Promise.all([cp.waitForResponse(/\/cards\/decide$/), decline.click()]);
    await thread(cp).getByText(SAID.declined, { exact: true }).waitFor();
    await b.settle();
    seen["7 declined"] = { cards: door.cards().map((c) => c.choice), talks: door.talks().length, carried: door.carried.length };
    expect(seen["7 declined"]).toEqual({ cards: ["deny"], talks: 0, carried: 0 });
    await shot(cp, "step-7-declined");

    // 8. B-P19-02, B-P19-06: asked again in other words, a new card; Allow once opens one conversation with the goal and the allowed
    //    fact alone, with no second confirmation; the reply says it is asking.
    await send(ASK.again);
    const allow = thread(cp).getByRole("button", { name: "Allow once", exact: true });
    await allow.waitFor();
    await b.settle();
    expect(door.carried).toEqual([]);
    await Promise.all([cp.waitForResponse(/\/cards\/decide$/), allow.click()]);
    await thread(cp).getByText(SAID.asking, { exact: true }).waitFor();
    await b.settle();
    seen["8 allowed"] = { cards: door.cards().map((c) => c.choice), talks: door.talks().map((t) => ({ chat: t.chat, company: t.company, goal: t.goal, facts: t.facts, state: t.state })), carried: door.carried.map((c) => (c.op === "open" ? { op: c.op, company: c.company, domain: c.domain, goal: c.goal, facts: c.facts } : c)), pending: (await cardsIn(cp)).filter((c) => c.choices.includes("Allow once")).length };
    // The model was told the asking rule with the opened conversation (B-P19-06): the words it must use until an answer.
    seen["8 rule"] = door.w.fake.requests.some((r) => newest(r).includes("COMPANY_TALK_OPENED") && newest(r).includes("tell the person you are asking the company, never that it has their request"));
    expect(seen["8 rule"]).toBe(true);
    expect(seen["8 allowed"]).toEqual({ cards: ["deny", "once"], talks: [{ chat: "A", company: KILN.company, goal: GOAL_2, facts: [FACT], state: "open" }], carried: [{ op: "open", ...KILN, goal: GOAL_2, facts: [FACT] }], pending: 0 });
    await shot(cp, "step-8-allowed");

    // 9. B-P19-05: ending on Sam's ask sends the company nothing and ends the conversation.
    const ended = await b.ask(ASK.end, SAID.ended);
    seen["9 ended"] = { tools: ended.map((r) => r.tool), state: door.talks().map((t) => t.state), carried: door.carried.length };
    expect(seen["9 ended"]).toEqual({ tools: ["company_talk_end"], state: ["ended"], carried: 1 });
    await shot(cp, "step-9-ended");
    await card.ctx.close();

    // 10. At 390: the card's chat reloaded, its two decided cards and the replies in the same order.
    const small = await viewer(door, 390, 844);
    await thread(small.pg).getByText(SAID.ended, { exact: true }).waitFor();
    await small.pg.evaluate(SETTLED);
    seen["10 phone"] = { cards: (await cardsIn(small.pg)).length, width: await small.pg.locator("html").evaluate((h) => [h.scrollWidth, h.clientWidth]) };
    expect(seen["10 phone"]).toEqual({ cards: 2, width: [390, 390] });
    await thread(small.pg).getByRole("group", { name: /asks to/ }).last().scrollIntoViewIfNeeded();
    await shot(small.pg, "step-10-phone-card");
    await small.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 180_000);
});
