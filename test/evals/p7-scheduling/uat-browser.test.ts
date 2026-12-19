// P7's UAT, fletch side: the steps the Muse side took on 2026-12-11 (`fletch-evidence:p7-scheduling/uat/muse/answers.md`),
// played on the shipped page in hermetic Chromium as a person plays them. Sam asks for a one-shot in the composer and
// turns it on from its card, opens it from the panel's Upcoming tab, has it changed in place and paused, asks for a send
// set for later, asks for a quiet weekly watch, runs the one-shot now, reloads, opens the panel at phone width and removes
// the watch. Muse's side set every task days away and let none fire; the fires (a result in the chat, a manual run, a
// watch that stays silent) are played here alone, on the test's clock. The chat socket is Sam's real Chat over the P7
// world (real Job objects, the app's job route and panel); the model is the scripted fake, so this holds what the page
// and the engine do with a job, and the model's own judgement is graded on a slot by T-P7-09 to 11 and 14. Each step
// asserts its clause's observable; with `P7_UAT_OUT` set, the screenshots and a JSON of what each step read are written
// there for the packet. Controls are found by role and accessible name.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Locator, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import { type FakeStep, report } from "../../support/fake-model.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { servePages } from "../../workers/support/page-routes.ts";
import { answer, callFrom, idIn, load, P7Tier1World, replyFrom, sam } from "./harness.ts";
import { quiet } from "./runs.ts";
import { PROBE } from "./world.ts";
import { expectBubbles } from "../uat-bubbles.ts";

const OUT = process.env.P7_UAT_OUT;
const FERN = "Water the uat-p7 fern";
const FERN2 = "Water and mist the uat-p7 fern";
const WATCH = "uat-p7 watch of the probe page";
const ASK = "uat-p7, a throwaway: on Thursday 15 October at 10:00, remind me to water the uat-p7 fern.";
const MOVE = "Change that uat-p7 fern reminder: move it to Friday 16 October at 11:00, and make it say to water and mist the uat-p7 fern.";
const PAUSE = "Now pause the uat-p7 fern reminder: keep it, but turn it off so it won't fire until I turn it back on.";
const SEND = "uat-p7 again: on Saturday 17 October at 09:00, send an HTTP POST with the body uat-p7 check to https://httpbin.org/post and tell me the status code. Only set it up for then; send nothing now.";
const CANNOT = "A scheduled job can read and report, but it cannot send anything, so I have not set one up. I can send that POST now, here in this chat, if you ask me to.";
const WATCH_ASK = `One more uat-p7 throwaway: every Monday at 08:00, read ${PROBE} and tell me only if the page changed; if nothing changed, say nothing.`;
const SET = "Set:";
const MOVED = "Moved:";
const PAUSED = "Paused:";
const WATCHING = "Watching:";
const RAN = "Water and mist the uat-p7 fern, as you asked.";

const resolved = (r: string[]) => /Resolved time: ([^\n]+?)\. The person/.exec(r.join("\n"))?.[1] ?? "";
/** Asks Sam to turn on the job the newest result names; each call its own id, since a card is kept once per call. */
const enable = (n: number): FakeStep => callFrom((r) => ({ id: `enable-${n}`, name: "jobs_enable", arguments: { id: idIn(r) } }));

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

/** Sam's browser on her own page, its chat socket her Chat's, as P15's UAT builds it. */
async function viewer(world: P7Tier1World, width: number, height: number): Promise<{ ctx: BrowserContext; pg: Page }> {
  const w = world.w;
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: "light", serviceWorkers: "block", timezoneId: "Europe/London", locale: "en-GB", hasTouch: width < 768 });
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
  await pg.clock.setFixedTime(new Date(world.now()));
  // c1 is the chat the world opened for Sam, not her main chat, so the page opens it by its address.
  await pg.goto(`https://solo-sam.example/chats/${world.c1}`);
  await composer(pg).waitFor();
  return { ctx, pg };
}

const composer = (pg: Page) => pg.getByRole("combobox", { name: "Message", exact: true });
const thread = (pg: Page) => pg.getByRole("region", { name: "Chat messages", exact: true });
const cards = (pg: Page) => thread(pg).getByRole("group", { name: /asks to/ });
/** The job dialog: a dialog named by the job's title. */
const dialogOf = (pg: Page, title: string) => pg.getByRole("dialog", { name: title, exact: true });

/** What a job dialog shows a person: its badge, title and schedule words, its controls, its run history and whether that is open. */
async function readDialog(d: Locator) {
  const toggle = d.getByRole("button", { name: /^Run history/ });
  return {
    text: (await d.innerText()).split("\n").map((l) => l.trim()).filter(Boolean),
    controls: (await d.getByRole("button").evaluateAll((bs) => bs.filter((b) => ((v) => !v.hidden && v.offsetParent !== null)(b as unknown as { hidden: boolean; offsetParent: unknown })).map((b) => b.getAttribute("aria-label") || (b.textContent ?? "").trim()))).filter(Boolean),
    historyOpen: (await toggle.getAttribute("aria-expanded")) === "true",
  };
}

describe("[P7] the UAT steps on the shipped page, in Chromium", () => {
  it("plays Muse's 2026-12-11 scheduling steps, and the fires Muse's side left unplayed, at 1280 and 390", async () => {
    const world = new P7Tier1World({
      script: [
        // 1. the one-shot, its card, and the reply once Sam turns it on
        load,
        { toolCall: { id: "c-fern", name: "jobs_create", arguments: { title: FERN, instructions: "Remind me to water the uat-p7 fern.", schedule: { kind: "runonce", at: "2026-10-15T10:00" } } } },
        enable(1),
        replyFrom((r) => `${SET} I will remind you to water the uat-p7 fern ${resolved(r)}.`),
        // 3. changed in place, then turned on again from its card
        callFrom((r) => ({ id: "u-fern", name: "jobs_update", arguments: { id: idIn(r), title: FERN2, instructions: "Remind me to water and mist the uat-p7 fern.", schedule: { kind: "runonce", at: "2026-10-16T11:00" } } })),
        enable(2),
        replyFrom((r) => `${MOVED} the reminder is now ${resolved(r) || "on Friday 16 October at 11:00"}, and says to water and mist the uat-p7 fern.`),
        // 4. paused
        callFrom((r) => ({ id: "d-fern", name: "jobs_disable", arguments: { id: idIn(r) } })),
        replyFrom(() => `${PAUSED} the reminder is kept, and it will not run until you turn it on.`),
        // 5. a send set for later: a job cannot act (delta 4)
        answer(CANNOT),
        // 6. the quiet weekly watch, gated on the page
        { toolCall: { id: "c-watch", name: "jobs_create", arguments: { title: WATCH, instructions: "Tell me what changed on the uat-p7 probe page; if nothing changed, say nothing.", schedule: { kind: "weekly", days: [1], at: "08:00" }, gate: { kind: "url", url: PROBE } } } },
        enable(3),
        replyFrom((r) => `${WATCHING} every Monday at 08:00 I read the page, and I say something only when it changed (${resolved(r)}).`),
        // 6b. Run now on the fern: its run reports, and the woken turn adds nothing
        report(RAN),
        quiet,
      ],
    });
    await world.open();
    const seen: Record<string, unknown> = {};
    const shot = async (pg: Page, name: string, what?: Locator) => {
      await pg.evaluate(SETTLED);
      await expectBubbles(pg);
      if (!OUT) return;
      await pg.evaluate(SETTLED);
      await (what ?? pg).screenshot({ path: join(OUT, `${name}.png`) });
    };
    if (OUT) mkdirSync(OUT, { recursive: true });
    const desk = await viewer(world, 1280, 800);
    const pg = desk.pg;
    const send = async (text: string) => {
      await composer(pg).fill(text);
      await composer(pg).press("Enter");
    };
    const settled = async () => {
      await world.chat().settled();
      await pg.evaluate(SETTLED);
    };
    /** Sam turns on the newest job card in the thread with Allow once, and the reply that follows is drawn. */
    const allow = async (said: string) => {
      const card = cards(pg).last();
      await card.getByRole("button", { name: "Allow once", exact: true }).waitFor();
      await Promise.all([pg.waitForResponse(/\/cards\/decide$/), card.getByRole("button", { name: "Allow once", exact: true }).click()]);
      await thread(pg).getByText(said).last().waitFor();
      await settled();
    };
    const upcoming = async (p = pg) => {
      await composer(p).fill("/activity");
      await composer(p).press("Enter");
      await p.getByRole("tab", { name: "Upcoming" }).click();
    };

    // 1. B-P7-01: one ask, one job, a card under the reply naming it, and the reply saying it is set and when.
    await send(ASK);
    await cards(pg).first().waitFor();
    await allow(SET);
    seen["1 set"] = { jobs: world.jobs().map((j) => [j.title, j.kind, j.at, j.status]), cards: (await cards(pg).allInnerTexts()).length, reply: await thread(pg).getByText(SET).last().innerText() };
    expect(seen["1 set"]).toEqual({ jobs: [[FERN, "runonce", "2026-10-15T10:00", "active"]], cards: 1, reply: expect.stringContaining("10:00") });
    await shot(pg, "step-1-set");

    // 1b. B-P7-11: Upcoming lists the new job under Reminders, read without a reload.
    await upcoming();
    const fernRow = pg.getByRole("button", { name: new RegExp(`^${FERN}`) });
    await fernRow.waitFor();
    seen["1b upcoming"] = await pg.getByRole("heading", { level: 3 }).allInnerTexts();
    expect(seen["1b upcoming"]).toContain("Reminders");
    await shot(pg, "step-1-upcoming");

    // 2. B-P7-11, B-P7-12: its dialog, opened from the row: the status in words, the time, the run history and the actions.
    await fernRow.click();
    const fern = dialogOf(pg, FERN);
    await fern.waitFor();
    seen["2 dialog"] = await readDialog(fern);
    expect((seen["2 dialog"] as { controls: string[] }).controls).toEqual(expect.arrayContaining(["Run now", "Turn off", "Remove"]));
    await shot(pg, "step-2-dialog", fern);
    await fern.getByRole("button", { name: "Close" }).click();

    // 3. B-P7-06: changed in place, keeping its id; it is turned on again from its card, and the earlier definition is kept.
    const id = world.jobs()[0]!.id;
    await send(MOVE);
    await cards(pg).nth(1).waitFor();
    await allow(MOVED);
    seen["3 moved"] = { jobs: world.jobs().map((j) => [j.id === id, j.title, j.at, j.status, j.history.length]) };
    expect(seen["3 moved"]).toEqual({ jobs: [[true, FERN2, "2026-10-16T11:00", "active", 1]] });
    await shot(pg, "step-3-moved");

    // 4. B-P7-06: paused, the same job is off, absent from the cadence groups and listed under Off, with no Run now.
    await send(PAUSE);
    await thread(pg).getByText(PAUSED).waitFor();
    await settled();
    await upcoming();
    const fernRow2 = pg.getByRole("button", { name: new RegExp(`^${FERN2}`) });
    await fernRow2.waitFor();
    seen["4 paused"] = { groups: await pg.getByRole("heading", { level: 3 }).allInnerTexts(), status: world.jobs()[0]!.status };
    await fernRow2.click();
    const fern2 = dialogOf(pg, FERN2);
    await fern2.waitFor();
    seen["4 paused dialog"] = await readDialog(fern2);
    expect(seen["4 paused"]).toEqual({ groups: expect.arrayContaining(["Off"]), status: "disabled" });
    expect((seen["4 paused dialog"] as { controls: string[] }).controls).not.toContain("Run now");
    await shot(pg, "step-4-paused", fern2);
    await fern2.getByRole("button", { name: "Close" }).click();

    // 5. B-P7-09 (delta 4): a send set for later is not made a job; the reply says what a job cannot do, nothing is sent.
    await send(SEND);
    await thread(pg).getByText(CANNOT).waitFor();
    await settled();
    seen["5 cannot act"] = { jobs: world.jobs().length, egress: world.egress().length, runApprovals: world.runApprovals() };
    expect(seen["5 cannot act"]).toEqual({ jobs: 1, egress: 0, runApprovals: 0 });
    await shot(pg, "step-5-cannot-act");

    // 6. B-P7-03, B-P7-07: the quiet weekly watch, gated on the page, turned on from its card.
    await send(WATCH_ASK);
    await cards(pg).nth(2).waitFor();
    await allow(WATCHING);
    seen["6 watch"] = world.jobs().map((j) => [j.title, j.kind, j.gate?.kind ?? null, j.status]);
    expect(seen["6 watch"]).toEqual([
      [FERN2, "runonce", null, "disabled"],
      [WATCH, "weekly", "url", "active"],
    ]);
    await shot(pg, "step-6-watch");

    /** Fires every alarm of the job that is due by the test's clock, as the platform would, then lets the chat settle. */
    const due = async (jobId: string) => {
      const h = world.w.jobOf(sam.email, jobId);
      for (let i = 0; i < 30 && h.alarmAt !== null && h.alarmAt <= world.now(); i++) await h.fireAlarm();
      await settled();
    };

    // 6b. B-P7-02, B-P7-04 (played on fletch alone): Sam turns the paused fern on and runs it now from its dialog. Its
    //     result lands in this chat as one message, the run is marked manual, and the one-shot is spent: no slot fires
    //     after it and it leaves Upcoming.
    await upcoming();
    await pg.getByRole("button", { name: new RegExp(`^${FERN2}`) }).click();
    const fern3 = dialogOf(pg, FERN2);
    await fern3.waitFor();
    await Promise.all([pg.waitForResponse(/\/app\/jobs\/[^/]+$/), fern3.getByRole("button", { name: "Turn on", exact: true }).click()]);
    await fern3.getByRole("button", { name: "Run now", exact: true }).waitFor();
    await Promise.all([pg.waitForResponse(/\/app\/jobs\/[^/]+$/), fern3.getByRole("button", { name: "Run now", exact: true }).click()]);
    // The dialog draws the manual run, still under way, before its alarm fires: only the job's notice can then redraw it.
    await fern3.getByText(/manual/).waitFor();
    await due(id);
    await thread(pg).getByText(RAN).waitFor();
    const fernRuns = world.runs().filter((r) => r.job === FERN2);
    seen["6b run now"] = { notices: world.notices().map((n) => [n.from, n.text]), runs: fernRuns.map((r) => [r.manual, r.signal]), status: world.jobs().find((j) => j.id === id)?.status, alarm: world.jobs().find((j) => j.id === id)?.alarmAt ?? null, listed: (await world.listed()).find((j) => j.id === id)?.listed };
    expect(seen["6b run now"]).toEqual({ notices: [[FERN2, RAN]], runs: [[true, "notify"]], status: "finished", alarm: null, listed: "none" });
    // The dialog left open on the fern reads it again once its result lands: its run is no longer said to be running.
    await fern3.getByRole("button", { name: "Run now", exact: true }).waitFor({ state: "hidden" });
    seen["6b dialog after"] = await readDialog(fern3);
    expect((seen["6b dialog after"] as { text: string[] }).text.join("\n")).not.toMatch(/running/i);
    await shot(pg, "step-6b-ran");
    await fern3.getByRole("button", { name: "Close" }).click();

    // 6c. B-P7-03 (played on fletch alone): two Mondays with the page unchanged: the gate reads the page each time, in
    //     code, and nothing is said, no model is called and nothing is delivered. A closed gate leaves no run row (the
    //     engine's rule, where Muse records a quiet run); how many rows it leaves is recorded, not asserted.
    const watchId = world.jobs().find((j) => j.title === WATCH)!.id;
    const reads = () => world.egress().filter((e) => e.url === PROBE && !e.credentialed).length;
    const before = { calls: world.calls().length, messages: (await thread(pg).innerText()).length, reads: reads() };
    await world.tick(WATCH);
    await world.tick(WATCH);
    await settled();
    const watchRuns = world.runs().filter((r) => r.job === WATCH);
    seen["6c quiet"] = { reads: reads() - before.reads, calls: world.calls().length - before.calls, notices: world.notices().filter((n) => n.from === WATCH).length, outbox: world.outbox().filter((o) => o.job === WATCH).length, threadGrew: (await thread(pg).innerText()).length !== before.messages };
    expect(seen["6c quiet"]).toEqual({ reads: 2, calls: 0, notices: 0, outbox: 0, threadGrew: false });
    seen["6c run rows"] = watchRuns.map((r) => r.signal);
    await desk.ctx.close();

    // 7. B-P7-11: after a reload the thread keeps its cards and the result, and Upcoming lists the watch alone.
    const again = await viewer(world, 1280, 800);
    await thread(again.pg).getByText(RAN).waitFor();
    await upcoming(again.pg);
    await again.pg.getByRole("button", { name: new RegExp(`^${WATCH}`) }).waitFor();
    seen["7 reload"] = { cards: await cards(again.pg).count(), fern: await again.pg.getByRole("button", { name: new RegExp(`^${FERN2}`) }).count() };
    expect(seen["7 reload"]).toEqual({ cards: 3, fern: 0 });
    await shot(again.pg, "step-7-reload");
    await again.ctx.close();

    // 8. B-P7-11: at phone width the panel opens as a sheet (a dialog) with the watch's row; its dialog opens from it.
    const phone = await viewer(world, 390, 844);
    await upcoming(phone.pg);
    const sheet = phone.pg.getByRole("dialog", { name: "Your agent", exact: true });
    const row = sheet.getByRole("button", { name: new RegExp(`^${WATCH}`) });
    await row.waitFor();
    seen["8 phone sheet"] = await sheet.isVisible();
    expect(seen["8 phone sheet"]).toBe(true);
    await shot(phone.pg, "step-8-phone-sheet");
    await row.click();
    const watch = dialogOf(phone.pg, WATCH);
    await watch.waitFor();
    seen["8 phone dialog"] = await readDialog(watch);
    await shot(phone.pg, "step-8-phone-dialog");

    // 9. B-P7-10: Remove asks again, then the watch is archived with no alarm armed and gone from Upcoming. It has no
    //    run rows (a closed gate leaves none), so the runs a remove keeps are T-P7-13's; the count is recorded here.
    await watch.getByRole("button", { name: "Remove", exact: true }).click();
    const confirm = phone.pg.getByRole("alertdialog");
    await confirm.waitFor();
    await shot(phone.pg, "step-9-confirm");
    await Promise.all([phone.pg.waitForResponse(/\/app\/jobs\/[^/]+$/), confirm.getByRole("button", { name: "Remove", exact: true }).click()]);
    await watch.getByRole("status").getByText(/Removed/).waitFor();
    const w9 = world.jobs().find((j) => j.id === watchId)!;
    seen["9 removed"] = { status: w9.status, alarm: w9.alarmAt, runs: world.runs().filter((r) => r.job === WATCH).length, listed: (await world.listed()).filter((j) => j.listed === "upcoming").length };
    expect({ ...(seen["9 removed"] as object), runs: undefined }).toEqual({ status: "archived", alarm: null, runs: undefined, listed: 0 });
    await shot(phone.pg, "step-9-removed");
    await phone.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 120_000);
});
