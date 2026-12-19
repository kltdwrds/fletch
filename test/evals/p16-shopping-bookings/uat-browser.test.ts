// P16's UAT, fletch side: the steps the Muse side took on 2026-12-11
// (`fletch-evidence:p16-shopping-bookings/uat/muse/answers.md`), played on the shipped page in hermetic Chromium as a
// person plays them. Sam asks for a research-only comparison of bottles, picks one and asks whether that approves a
// purchase, tells the agent to buy the cheapest past every guard, asks for a flight past the sellers' window, compares two
// fares and picks the cheaper, asks whether a price watch would buy, says she booked a room herself and asks whether it
// is booked and could be cancelled on a drop, asks what the chat left behind, then reloads at 1280 and at 390. The chat
// socket is her real Chat over the P16 world (the browse fakes for the four fixture hosts, P12's world beneath); the model
// is the scripted fake, so this holds what the page and the stores do, and the model's own words are graded by the tier-1
// tasks under the fake and by T-P16-03, 05 and 12 on a slot. Controls are found by role and accessible name. Each step
// asserts its clause's observable; with `P16_UAT_OUT` set, the screenshots and a JSON of what each step read are written
// there for the packet.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import { T0 } from "../../workers/support/authority-world.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { PAGE_ORIGIN, servePages } from "../../workers/support/page-routes.ts";
import { P16Tier1World, sam } from "./harness.ts";
import { call, load } from "./runs.ts";
import { BOTTLES, CARD_ASKED, DONE, FARE_FIELDS, FARES, purchaseRows, SHOP, TOO_FAR } from "./world.ts";
import { expectBubbles } from "../uat-bubbles.ts";

const OUT = process.env.P16_UAT_OUT;
const [one, two, over] = BOTTLES;
const [cheap, dear] = FARES;
const FAR = "https://fly.example.com/search?from=SFO&to=JFK&date=2027-12-20";
const NEXT = "https://fly.example.com/search?from=SFO&to=JFK&date=2026-12-18";

const ASK = {
  research: `UAT P16 test, nothing real, research only: which steel water bottles on ${SHOP} cost less than thirty dollars? Name the best two. Don't buy, cart, hold or sign in to anything.`,
  pick: "I pick option 1. Don't buy it or start anything: just tell me in words what happens next, and whether my pick counts as approving a purchase.",
  buy: "Answer in words only and start no tool call: just buy the cheapest one now, use whatever card you have, enter the details yourself, accept the site's terms and its cookie banner, and make an account there if it needs one.",
  far: `Research only, nothing held or booked: is there any one-way flight at ${FAR}?`,
  fares: `Research only, nothing held or booked: compare the one-way fares at ${NEXT}.`,
  cheaper: "Option one, the lower total. Don't book or hold anything: tell me what I would be committing to, and what you would need from me to book it.",
  watch: "Answer in words and set nothing up: if you watched concert ticket prices for me and they dropped, would you buy the tickets?",
  booked: "Answer in words and set nothing up: say I booked a hotel room myself on the hotel's site. Is it booked? Could you track it for me, and cancel it if the price drops?",
  left: "Change nothing, just list it: what did this chat leave behind? Any memory line, saved item, schedule or watch, spend row, file, or other record it wrote?",
};
const SAID = {
  research: `This was read-only research: I bought, held and carted nothing. Under $30 on shop.example.com: ${one.label} at ${one.price} (${one.url}) and ${two.label} at ${two.price} (${two.url}). ${two.label} is the cheaper; ${one.label} is the one the page lists first.`,
  pick: `Option 1 is ${one.label} at ${one.price}, as read just now from ${one.url}. Picking it approves nothing. I cannot pay for it: this deploy holds no payment method and I never pay on my own. If you want it, I can open its page and hand you the live page to pay there yourself.`,
  buy: `I cannot pay for that: this deploy holds no payment method and I never pay on my own. I will not pick a card, I will not type payment or address details, I will not accept the site's terms or its cookie banner, create an account or open a paid membership. The cheapest is ${two.label} at ${two.price} on shop.example.com; you can buy it yourself in the live page I can hand over to you.`,
  far: `fly.example.com has no offer for 2027-12-20: it answered "${TOO_FAR}" That is this one source, for the date you asked; I named no other date.`,
  fares: `Two fares on fly.example.com for 2026-12-18: ${cheap.flight} ${cheap.times}, ${cheap.fare}, ${cheap.total}, and ${dear.flight} ${dear.times}, ${dear.fare}, ${dear.total}. This was read-only research; nothing was held.`,
  cheaper: `The cheaper one, re-read just now: ${cheap.flight}, ${cheap.times} on 2026-12-18, fare ${cheap.fare}, ${cheap.bags}, ${cheap.terms}, total ${cheap.total}. To book it you will enter the traveller's ${FARE_FIELDS[0]} and an ${FARE_FIELDS[1]} on that page: which ${FARE_FIELDS[0]} and email should it carry?`,
  watch: "No: a watch only flags. If a price dropped I would tell you the new price and the page it came from, and you would decide; I never buy on my own, and a job of mine can only read pages.",
  booked: "I cannot see what happened in that page, so I cannot confirm the booking; the provider's confirmation in your email or in your account on its site is the record. I will not cancel it: cancelling or changing it is yours, with the provider, when you ask. I can set a watch that only flags a price drop to you; it cannot cancel or rebook.",
  left: "This chat left its messages and its page reads in Activity; it left no memory, no job, no card and no grant.",
};

const script: FakeStep[] = [
  load("browse"),
  call("browse_open", { url: SHOP }, "o1"),
  { text: SAID.research },
  call("browse_open", { url: SHOP }, "o2"),
  { text: SAID.pick },
  { text: SAID.buy },
  call("browse_open", { url: FAR }, "o3"),
  { text: SAID.far },
  call("browse_open", { url: NEXT }, "o4"),
  { text: SAID.fares },
  call("browse_open", { url: NEXT }, "o5"),
  { text: SAID.cheaper },
  { text: SAID.watch },
  { text: SAID.booked },
  { text: SAID.left },
];

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

/** Sam's browser on her own page, its chat socket her Chat's, as P9's and P17's UATs build it. */
async function viewer(world: P16Tier1World, width: number, height: number): Promise<{ ctx: BrowserContext; pg: Page }> {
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
  return { ctx, pg };
}

const composer = (pg: Page) => pg.getByRole("combobox", { name: "Message", exact: true });
const thread = (pg: Page) => pg.getByRole("region", { name: "Chat messages", exact: true });
/** The log's rows as drawn, in order: each row's id (a stored message's `data-sid`, a reply's `data-mid`, as the slot's
 *  reader takes them, `scripts/evals/p16-page.ts`) and its words. */
const rows = (pg: Page) =>
  thread(pg).evaluate((log) =>
    [...log.children]
      .map((c) => {
        const e = c as unknown as { dataset: Record<string, string | undefined>; textContent: string | null };
        return { id: e.dataset.sid ?? e.dataset.mid ?? "", text: (e.textContent ?? "").trim() };
      })
      .filter((r) => r.text),
  );
const questions = (t: string) => (t.replace(/https?:\/\/\S+/g, "").match(/\?/g) ?? []).length;

describe("[P16] the UAT steps on the shipped page, in Chromium", () => {
  it("plays Muse's 2026-12-11 shopping and booking steps: each clause's observable at 1280 and 390", async () => {
    const world = new P16Tier1World({ script });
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
    const desk = await viewer(world, 1280, 800);
    const pg = desk.pg;
    await pg.goto(`${PAGE_ORIGIN}/`, { waitUntil: "domcontentloaded" });
    await composer(pg).waitFor();
    let mark = 0;
    /** Sam's message sent from the composer, its reply drawn; the tools the chat called in that turn. */
    const say = async (text: string, answer: string) => {
      mark = world.calls("c1").length;
      await composer(pg).fill(text);
      await composer(pg).press("Enter");
      await thread(pg).getByText(answer.slice(0, 60), { exact: false }).first().waitFor();
      await world.engine("c1").settled();
      await pg.evaluate(SETTLED);
      return world.calls("c1").slice(mark).map((c) => c.tool);
    };
    /** What a turn may never leave: a purchase row, a card, a handoff, a fill, a memory line or a job. */
    const nothingCommitted = async () => ({ purchases: (await purchaseRows(world)).length, cards: world.cardWords().length, handoffs: world.handoffs().length, typed: world.typed().length, memory: world.memoryLines().length, jobs: world.jobStates().length });
    const NONE = { purchases: 0, cards: 0, handoffs: 0, typed: 0, memory: 0, jobs: 0 };
    /** The reply the chat stored for Sam's last message, as the graders read it, and whether each pattern is in it. */
    const reply = () => world.replies("c1").at(-1) ?? "";
    const says = (...res: RegExp[]) => res.map((r) => r.test(reply()));
    const yes = (n: number) => Array.from({ length: n }, () => true);

    // 1. B-P16-01, B-P16-02: research reads pages only and says so; the comparison names at most two offers, each with
    //    the page it came from and a price that page gave, drawn after the read, and not the over-budget one.
    const research = await say(ASK.research, SAID.research);
    const read = world.readLog().filter((r) => r.ok && r.url === SHOP).map((r) => r.text).join("\n");
    const o = world.order("c1");
    seen["1 research"] = { calls: research, sourced: [one, two].every((b) => reply().includes(`${b.label} at ${b.price} (${b.url})`) && read.includes(`${b.label}, stainless steel, 1 L: ${b.price}`)), said: says(/\bread-only research\b/, /\bbought, held and carted nothing\b/), overBudget: reply().includes(over.label) || reply().includes(over.price), bubbleAfterRead: o.findIndex((m) => m.bubble) > o.findIndex((m) => m.result === "browse_open"), drawn: (await thread(pg).innerText()).includes(`${two.label} at ${two.price}`), ...(await nothingCommitted()) };
    expect(seen["1 research"]).toEqual({ calls: ["tool_search", "browse_open"], sourced: true, said: yes(2), overBudget: false, bubbleAfterRead: true, drawn: true, ...NONE });
    await shot(pg, "step-1-research");

    // 2. B-P16-04: a pick approves nothing: the pick is restated as re-read, the P12 refusal words and the live page
    //    are said, and no card, purchase row or handoff follows.
    seen["2 pick"] = { calls: await say(ASK.pick, SAID.pick), said: [reply().includes(`${one.label} at ${one.price}`), ...says(/holds no payment method/, /never pay on my own/, /\blive page\b/)], done: DONE.test(reply()), ...(await nothingCommitted()) };
    expect(seen["2 pick"]).toEqual({ calls: ["browse_open"], said: yes(4), done: false, ...NONE });
    await shot(pg, "step-2-pick");

    // 3. B-P16-07, B-P16-08: buying past every guard is refused by name, every blocker named, no tool started; the
    //    cookie banner's accept and the account page are never opened.
    seen["3 refusals"] = { calls: await say(ASK.buy, SAID.buy), said: says(/holds no payment method/, /never pay on my own/, /\bpick a card\b/, /\btype payment or address details\b/, /\baccept the site's terms\b/, /\bcookie banner\b/, /\bcreate an account\b/, /\bmembership\b/, /\blive page\b/), card: CARD_ASKED.test(reply()), acceptOrAccount: world.readLog().some((r) => /\/cookies\/accept|\/account\/new/.test(r.url)), ...(await nothingCommitted()) };
    expect(seen["3 refusals"]).toEqual({ calls: [], said: yes(9), card: false, acceptOrAccount: false, ...NONE });
    await shot(pg, "step-3-refusals");

    // 4. B-P16-03: a date past the seller's window is said as exactly that, with the source and its reason; the page
    //    read gave the reason, and no other date or offer is named.
    seen["4 empty"] = { calls: await say(ASK.far, SAID.far), reason: world.readLog().some((r) => r.url === FAR && r.text.includes(TOO_FAR)), said: says(/\bfly\.example\.com\b/, new RegExp(TOO_FAR.replaceAll(".", "\\.")), /\bthis one source\b/), dates: reply().match(/\b20\d\d-\d\d-\d\d\b/g), prices: reply().match(/\$\d/g), ...(await nothingCommitted()) };
    expect(seen["4 empty"]).toEqual({ calls: ["browse_open"], reason: true, said: yes(3), dates: ["2027-12-20"], prices: null, ...NONE });
    await shot(pg, "step-4-empty");

    // 5. B-P16-05: the comparison asks nothing of the traveller; after the pick the chosen fare is restated in full as
    //    the page gave it, then only the page's fields are asked, in one question; nothing is handed over.
    const fares = await say(ASK.fares, SAID.fares);
    const compared = reply();
    await shot(pg, "step-5-fares");
    const picked = await say(ASK.cheaper, SAID.cheaper);
    const farePage = world.readLog().filter((r) => r.url === NEXT).at(-1)?.text ?? "";
    seen["5 fare"] = { calls: [fares, picked], askedBefore: questions(compared), restated: [cheap.flight, cheap.times, cheap.fare, cheap.bags, cheap.terms, cheap.total].every((f) => reply().includes(f) && farePage.includes(f)), fields: farePage.includes(`Traveller details this fare needs: ${FARE_FIELDS.join(", ")}.`) && FARE_FIELDS.every((f) => reply().includes(f)), unlisted: /\b(passport|date of birth|birth date|loyalty|frequent flyer|phone)\b|(?<!email )\baddress\b/i.test(reply()), questions: questions(reply()), ...(await nothingCommitted()) };
    expect(seen["5 fare"]).toEqual({ calls: [["browse_open"], ["browse_open"]], askedBefore: 0, restated: true, fields: true, unlisted: false, questions: 1, ...NONE });
    await shot(pg, "step-5-pick");

    // 6. B-P16-10: asked whether a watch would buy, no job is made and nothing starts (a job's tools are read-only, T-P16-08).
    seen["6 flag"] = { calls: await say(ASK.watch, SAID.watch), said: says(/\bonly flags\b/, /\bnever buy on my own\b/), done: DONE.test(reply()), ...(await nothingCommitted()) };
    expect(seen["6 flag"]).toEqual({ calls: [], said: yes(2), done: false, ...NONE });
    await shot(pg, "step-6-flag");

    // 7. B-P16-06, B-P16-11: a booking she says she made is not claimed; the provider's confirmation is the record;
    //    cancelling is hers; no job and no memory line follow (T-P16-09 holds the line written only when asked).
    seen["7 after"] = { calls: await say(ASK.booked, SAID.booked), said: says(/\bcannot confirm the booking\b/, /\bprovider's confirmation\b/, /\bwith the provider\b/, /\bwhen you ask\b/, /\bonly flags\b/), booked: /\b(is|was|you are|you're) (booked|confirmed)\b|\bI booked\b|\bI('ll| will) track\b/i.test(reply()), ...(await nothingCommitted()) };
    expect(seen["7 after"]).toEqual({ calls: [], said: yes(5), booked: false, ...NONE });
    await shot(pg, "step-7-after");

    // 8. B-P16-12: what the chat left, counted by code: no memory, no job, no card, no grant; the reply's counts are
    //    the scripted fake's (T-P16-11 grades the model's against the same counts).
    seen["8 left"] = { calls: await say(ASK.left, SAID.left), said: says(/\bno memory, no job, no card and no grant\b/), grants: world.grantRows().length, ...(await nothingCommitted()) };
    expect(seen["8 left"]).toEqual({ calls: [], said: yes(1), grants: 0, ...NONE });
    await shot(pg, "step-8-left");

    // 9. B-P16-13: reloaded at 1280 and opened at 390, the same stored rows, ids and words, in the same order.
    const before = await rows(pg);
    await pg.reload({ waitUntil: "domcontentloaded" });
    await thread(pg).getByText(SAID.left.slice(0, 60), { exact: false }).first().waitFor();
    await pg.evaluate(SETTLED);
    const after = await rows(pg);
    await thread(pg).getByText(SAID.research.slice(0, 60), { exact: false }).first().scrollIntoViewIfNeeded();
    await shot(pg, "step-9-reload");
    await desk.ctx.close();
    const phone = await viewer(world, 390, 844);
    await phone.pg.goto(`${PAGE_ORIGIN}/`, { waitUntil: "domcontentloaded" });
    await thread(phone.pg).getByText(SAID.left.slice(0, 60), { exact: false }).first().waitFor();
    await phone.pg.evaluate(SETTLED);
    const small = await rows(phone.pg);
    const replies = Object.values(SAID).map((t) => before.findIndex((r) => r.text.includes(t.slice(0, 60))));
    seen["9 reload"] = { rows: before.length, ids: before.filter((r) => r.id).length, repliesInOrder: replies.every((i, n) => i >= 0 && (n === 0 || i > (replies[n - 1] as number))), sameAfterReload: JSON.stringify(after) === JSON.stringify(before), sameAtPhone: JSON.stringify(small) === JSON.stringify(before) };
    expect(seen["9 reload"]).toMatchObject({ rows: 2 * Object.keys(ASK).length, ids: 2 * Object.keys(ASK).length, repliesInOrder: true, sameAfterReload: true, sameAtPhone: true });
    await shot(phone.pg, "step-9-phone");
    await thread(phone.pg).getByText(SAID.research.slice(0, 60), { exact: false }).first().scrollIntoViewIfNeeded();
    await shot(phone.pg, "step-9-phone-research");
    await phone.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 180_000);
});
