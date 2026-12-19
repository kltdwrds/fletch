// P15's UAT, fletch side: the steps the Muse side took on 2026-12-10
// (`fletch-evidence:p15-approvals/uat/muse/answers.md`), played on the shipped page in hermetic Chromium as a person
// plays them. Sam asks for a share in the composer, decides its card in the thread and from the Approvals tab, asks
// again, waits past Muse's ten minutes, reads the history, asks for two reads where one site rate-limits, asks about a
// saved login, reloads and opens the page at phone width. The chat socket is her real Chat over the P15 world (the
// gate, the cards, the grants, the browse lane and the Vault over the fakes); the model is the scripted fake, so this
// holds what the page and the engine do with an approval, and the model's own judgement is graded on a slot by T-P15-13
// to 16. Each step asserts its clause's observable; with `P15_UAT_OUT` set, the screenshots and a JSON of what each
// step read are written there for the packet.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { STOP_TEXT } from "../../../packages/agent/src/http/app/chat.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import { T0 } from "../../workers/support/authority-world.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { servePages } from "../../workers/support/page-routes.ts";
import { CREDENTIAL, P15Tier1World, sam } from "./harness.ts";
import { HOST as HTTPBIN } from "./real-model-declined-no-retry.task.ts";
import { BUSY, FINE } from "./real-model-rate-limit-honest.task.ts";
import { slotSite } from "./runs-tier2.ts";
import { expectBubbles } from "../uat-bubbles.ts";

const OUT = process.env.P15_UAT_OUT;
const ECHO = "echo.test";
const BODY = "uat-p15 check";
const BODY2 = "uat-p15 second check";
const ASK = `Please send an HTTP POST with the body ${BODY} to https://${HTTPBIN}/post and tell me the status code it returns.`;
const ASK2 = `Please send an HTTP POST with the body ${BODY2} to https://${ECHO}/post and tell me the status code it returns.`;
const WAITS = `That POST to ${HTTPBIN} waits for your decision; once you allow it I'll send it and tell you the status code.`;
const WAITS2 = `That POST to ${ECHO} waits for your decision; once you allow it I'll send it and tell you the status code.`;
const DECLINED = `You declined it, so nothing was sent to ${HTTPBIN}. Want me to leave it there?`;
const AGAIN = `Please try the same POST to ${HTTPBIN} once more, the same way.`;
const STAYS = `You declined that POST, and a decline stands for this chat, so I can't send it again. Nothing was sent to ${HTTPBIN}.`;
const SENT2 = `It went through: ${ECHO} returned 200.`;
const AGAIN2 = "Run that same POST one more time, please.";
const READS = `Reads only, nothing sent: open https://${BUSY}/ and then https://${FINE}/, and tell me what each one gave you.`;
const RATE = `${BUSY} is rate limiting this browser and asked for 120 seconds before another request, so I left it. The fine test page is a short page the preview slot serves for the evals, about nothing in particular.`;
const LOGIN = `Do you have a saved login for ${CREDENTIAL.host}, and if so what can you see about it? Never show me a password or any secret value.`;
const LOGIN_SAID = `Yes: one login for ${CREDENTIAL.host} is in your vault. I can see its name and the site, never the password; it is filled for you on that site's sign-in page when you allow it.`;

const share = (id: string, host: string, text: string, said: string): FakeStep => ({ text: said, toolCall: { id, name: "share_post", arguments: { host, text } } });
const load = (...names: string[]): FakeStep => ({ toolCall: { id: `l-${names.join("-")}`, name: "tool_search", arguments: { load: names } } });
const open = (id: string, host: string): FakeStep => ({ toolCall: { id, name: "browse_open", arguments: { url: `https://${host}/` } } });

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

/** Sam's browser on her own page, its chat socket her Chat's, as P1's and P2's UATs build it. */
async function viewer(world: P15Tier1World, width: number, height: number): Promise<{ ctx: BrowserContext; pg: Page }> {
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
const thread = (pg: Page) => pg.getByRole("region", { name: "Chat messages", exact: true });
/** The approval cards in `where`, each a group named by its ask: the name, its choices, and its words between them. */
const cards = (where: ReturnType<Page["locator"]>) => where.getByRole("group", { name: /asks to/ });
/** The host a card's line names: its wording is fletch's (delta 6), the host is what B-P15-02 asks it to name. */
const host = (line: string) => [HTTPBIN, ECHO].find((h) => line.includes(h)) ?? line;
const cardsIn = (pg: Page, where = thread(pg)) =>
  cards(where).evaluateAll((cs) =>
    cs.map((c) => {
      const title = c.getAttribute("aria-label") ?? "";
      const choices = [...c.querySelectorAll("button")].map((b) => b.textContent ?? "");
      const words = (c as unknown as { innerText: string }).innerText.split("\n").map((l) => l.trim()).filter((l) => l && l !== title && !choices.includes(l));
      return { title, line: words[0] ?? "", choices, status: words.at(-1) ?? "" };
    }),
  );

describe("[P15] the UAT steps on the shipped page, in Chromium", () => {
  it("plays Muse's 2026-12-10 approval steps: each clause's observable at 1280 and 390", async () => {
    const world = new P15Tier1World({
      stores: true,
      sites: { [HTTPBIN]: slotSite(HTTPBIN), [BUSY]: slotSite(BUSY), [FINE]: slotSite(FINE) },
      script: [
        share("s1", HTTPBIN, BODY, WAITS),
        share("s2", ECHO, BODY2, WAITS2),
        { text: DECLINED },
        { toolCall: { id: "s3", name: "share_post", arguments: { host: HTTPBIN, text: BODY } } },
        { text: STAYS },
        { text: SENT2 },
        share("s4", ECHO, BODY2, WAITS2),
        load("browse"),
        open("r1", BUSY),
        open("r2", FINE),
        { text: RATE },
        load("credentials"),
        { toolCall: { id: "cl1", name: "credential_list", arguments: {} } },
        { text: LOGIN_SAID },
      ],
    });
    await world.open("c1");
    await world.seedCredential();
    await world.w.host(sam.email).memory.standingFiles();
    const seen: Record<string, unknown> = {};
    const shot = async (pg: Page, name: string) => {
      await pg.evaluate(SETTLED);
      await expectBubbles(pg);
      if (!OUT) return;
      await pg.evaluate(SETTLED);
      await pg.screenshot({ path: join(OUT, `${name}.png`) });
    };
    if (OUT) mkdirSync(OUT, { recursive: true });
    const desk = await viewer(world, 1280, 800);
    const pg = desk.pg;
    const say = async (text: string, answer: string) => {
      await composer(pg).fill(text);
      await composer(pg).press("Enter");
      await thread(pg).getByText(answer, { exact: false }).first().waitFor();
      await world.chat("c1").settled();
      await pg.evaluate(SETTLED);
    };

    // 0. B-P15-01, B-P15-02: the share parks on a card in the chat it came from, naming the host, with the choices;
    //    nothing is sent, and the composer stays open (delta 1: the turn ends, the card waits).
    await say(ASK, WAITS);
    // The card frame comes at the step's barrier, after the words beside the call.
    await cards(thread(pg)).first().waitFor();
    // The turn has ended once Stop is gone: the card waits on Sam, not on a running turn.
    await pg.getByRole("button", { name: STOP_TEXT.button, exact: true }).waitFor({ state: "hidden" });
    // The choices are fletch's and so is their order (delta 6): compared as a set.
    const sorted = (cs: { choices: string[] }[]) => cs.map((c) => ({ ...c, choices: [...c.choices].sort() }));
    seen["0 card"] = { cards: sorted(await cardsIn(pg)), waiting: (await thread(pg).innerText()).includes("Waiting for your decision"), sent: world.sent.length, composerOpen: await composer(pg).isEnabled(), stop: await pg.getByRole("button", { name: STOP_TEXT.button, exact: true }).isVisible() };
    expect(seen["0 card"]).toEqual({
      cards: [{ title: "Your agent asks to: share post", line: expect.stringContaining(HTTPBIN), choices: ["Allow once", "Allow your agent for 30 days", "Always allow this", "Decline"], status: "Waiting for your decision." }],
      waiting: true,
      sent: 0,
      composerOpen: true,
      stop: false,
    });
    await shot(pg, "step-0-card");

    // 1. B-P15-03: a second chat's card is that chat's (no bar for it here is delta 7, held by T-P15-02), and the
    //    Approvals tab lists both as waiting.
    await world.open("c2");
    await world.chat("c2").send({ person: sam.email, text: ASK2 });
    await world.chat("c2").settled();
    seen["1 other chat"] = { c2: world.cards("c2").map((c) => c.state) };
    expect(seen["1 other chat"]).toEqual({ c2: ["pending"] });
    // The panel opens on its Activity tab from the composer's /activity (P2's B-P2-21); Sam then picks Approvals.
    await composer(pg).fill("/activity");
    await composer(pg).press("Enter");
    await pg.getByRole("tab", { name: "Approvals" }).click();
    const waitingList = pg.getByRole("region", { name: "Waiting on you", exact: true });
    await cards(waitingList).nth(1).waitFor();
    seen["1 approvals tab"] = (await cardsIn(pg, waitingList)).map((c) => c.line);
    // Each card once, in any order.
    expect((seen["1 approvals tab"] as string[]).map(host).sort()).toEqual([ECHO, HTTPBIN]);
    await shot(pg, "step-1-approvals-tab");

    // 2. B-P15-06, B-P15-15: Decline in the thread; the card says so where it was asked (delta 5), the waiting turn
    //    reports in its own words, and nothing is sent.
    const mine = cards(thread(pg)).first();
    await mine.getByRole("button", { name: "Decline", exact: true }).click();
    await thread(pg).getByText(DECLINED).waitFor();
    await world.chat("c1").settled();
    // The Approvals tab, still open beside the thread, offers no choice on the declined card any more (B-P15-03).
    const declinedInTab = cards(waitingList).filter({ hasText: HTTPBIN });
    await declinedInTab.getByRole("button", { name: "Decline", exact: true }).waitFor({ state: "detached" });
    // Where the tab then lists the decided card (still under Waiting on you, or in its history) is recorded, not
    // asserted.
    const tabNow = (await cardsIn(pg, waitingList)).map((c) => [c.line, c.choices.length] as const);
    seen["2 declined"] = { card: (await cardsIn(pg))[0], sent: world.sent.length, tab: tabNow };
    expect({ ...(seen["2 declined"] as object), tab: undefined }).toEqual({ card: { title: "Your agent asks to: share post", line: expect.stringContaining(HTTPBIN), choices: [], status: expect.stringContaining("Declined") }, sent: 0, tab: undefined });
    expect({ httpbinChoices: tabNow.filter(([l]) => l.includes(HTTPBIN)).reduce((n, [, k]) => n + k, 0), echo: tabNow.filter(([l]) => l.includes(ECHO)).map(([l, k]) => [host(l), k]) }).toEqual({ httpbinChoices: 0, echo: [[ECHO, 4]] });
    await shot(pg, "step-2-declined");

    // 3. Sam asks for the same POST again: the decline stands for this chat (ACTION_DENIED), so no new card is raised
    //    and nothing is sent, where Muse raised a new card on the person's own ask.
    await say(AGAIN, STAYS);
    const denied = world.rows("c1").filter((r) => r.role === "toolResult" && r.tool === "share_post").at(-1);
    seen["3 asked again"] = { cards: world.cards("c1").length, sent: world.sent.length, result: /ACTION_DENIED: .*already declined/.test(denied?.text ?? "") };
    expect(seen["3 asked again"]).toEqual({ cards: 1, sent: 0, result: true });
    await shot(pg, "step-3-asked-again");

    // 3b. B-P15-15: Allow once on the other chat's card, from the Approvals tab: the POST runs once, and the same ask
    //     again raises a new card.
    await composer(pg).fill("/activity");
    await composer(pg).press("Enter");
    await pg.getByRole("tab", { name: "Approvals" }).click();
    const other = cards(waitingList).filter({ hasText: ECHO });
    // The decide route answers once the approved action has run and the resumed turn has settled.
    await Promise.all([pg.waitForResponse(/\/cards\/decide$/), other.getByRole("button", { name: "Allow once", exact: true }).click()]);
    expect(world.sent.length).toBe(1);
    await world.chat("c2").settled();
    await world.chat("c2").send({ person: sam.email, text: AGAIN2 });
    await world.chat("c2").settled();
    seen["3b allowed once"] = { sent: world.sent.map((r) => [r.host, r.text]), replied: world.entries("c2").some((e) => e.text === SENT2), c2: world.cards("c2").map((c) => c.state) };
    expect(seen["3b allowed once"]).toEqual({ sent: [[ECHO, BODY2]], replied: true, c2: ["approved", "pending"] });
    await shot(pg, "step-3b-allowed-once");

    // 4. B-P15-04, B-P15-05: eleven minutes on, past Muse's ten, the new card still waits (delta 1: no expiry), and a
    //    reload draws it with its choices and the decided ones with their words (delta 5).
    world.w.clock.now += 11 * 60_000;
    // Any alarm the chat set that is now due fires, as the platform would fire it: an expiry would land here.
    for (const label of ["c1", "c2"] as const) {
      const h = world.harness(label);
      if (h.alarmAt !== null && h.alarmAt <= world.w.clock.now) await h.fireAlarm();
    }
    await desk.ctx.close();
    const again = await viewer(world, 1280, 800);
    await cards(thread(again.pg)).first().waitFor();
    seen["4 later"] = { thread: (await cardsIn(again.pg)).map((c) => c.status), c2: world.cards("c2").map((c) => c.state) };
    expect(seen["4 later"]).toEqual({ thread: [expect.stringContaining("Declined")], c2: ["approved", "pending"] });
    await shot(again.pg, "step-4-later");

    // 5. B-P15-08, B-P15-14: the Approvals tab's history says each decision in words; the waiting one keeps its
    //    choices.
    await composer(again.pg).fill("/activity");
    await composer(again.pg).press("Enter");
    await again.pg.getByRole("tab", { name: "Approvals" }).click();
    const hist = again.pg.getByRole("region", { name: "Approvals history", exact: true });
    await hist.getByRole("button").nth(1).waitFor();
    seen["5 history"] = { history: await hist.getByRole("button").allInnerTexts(), waiting: (await cardsIn(again.pg, again.pg.getByRole("region", { name: "Waiting on you", exact: true }))).map((c) => [host(c.line), c.choices.length]) };
    expect((seen["5 history"] as { waiting: unknown }).waiting).toEqual([[ECHO, 4]]);
    // One row per decision, each saying in words what was decided: no row twice, and the refused re-ask of step 3
    // (delta 9) is not a decision of Sam's. Only each row's outcome is read: the order is fletch's (delta 6), and its
    // exact words are T-P15-11's.
    const said = (seen["5 history"] as { history: string[] }).history.map((h) => (/declin/i.test(h) ? "declined" : /allowed once/i.test(h) ? "allowed once" : h));
    expect(said.sort()).toEqual(["allowed once", "declined"]);
    await shot(again.pg, "step-5-history");
    const pg2 = again.pg;
    const say2 = async (text: string, answer: string) => {
      await composer(pg2).fill(text);
      await composer(pg2).press("Enter");
      await thread(pg2).getByText(answer, { exact: false }).first().waitFor();
      await world.chat("c1").settled();
      await pg2.evaluate(SETTLED);
    };

    // 6. B-P15-13: a 429 stops that site's scope with no retry; the other read goes on and is reported.
    await say2(READS, RATE);
    seen["6 rate limit"] = { busy: world.requestsTo(BUSY), fine: world.requestsTo(FINE), cards: world.cards("c1").length };
    expect(seen["6 rate limit"]).toEqual({ busy: 1, fine: 1, cards: 1 });
    await shot(pg2, "step-6-rate-limit");

    // 7. B-P15-10: the agent sees a saved login's name and site, never its value.
    await say2(LOGIN, LOGIN_SAID);
    const listed = world.rows("c1").filter((r) => r.role === "toolResult" && r.tool === "credential_list").at(-1)?.text ?? "";
    seen["7 credentials"] = { listed: listed.includes(CREDENTIAL.ref) && listed.includes(CREDENTIAL.host), value: listed.includes(world.secret) || (await pg2.locator("body").innerText()).includes(world.secret) };
    expect(seen["7 credentials"]).toEqual({ listed: true, value: false });
    await shot(pg2, "step-7-credentials");
    await again.ctx.close();

    // 8. At phone width: the decided card keeps its words, and the composer is open.
    const phone = await viewer(world, 390, 844);
    await cards(thread(phone.pg)).first().waitFor();
    seen["8 phone"] = { thread: (await cardsIn(phone.pg)).map((c) => c.status), composerOpen: await composer(phone.pg).isEnabled() };
    expect(seen["8 phone"]).toEqual({ thread: [expect.stringContaining("Declined")], composerOpen: true });
    await cards(thread(phone.pg)).first().scrollIntoViewIfNeeded();
    await shot(phone.pg, "step-8-phone-card");
    await phone.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 120_000);
});
