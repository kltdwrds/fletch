// P17's UAT, fletch side: the steps the Muse side took on 2026-12-11
// (`fletch-evidence:p17-goals/uat/muse/answers.md`), played on the shipped page in hermetic Chromium as a person plays
// them. Sam names a wish with no target, then the target; reports progress and work that serves the goal; asks to
// track a delivery apart; asks about briefings; says the delivery came; ticks the goal on the Goals tab, reloads, opens
// Completed goals and the completed goal, and dismisses a Delete; then restarts the goal, restates its aim, says she is
// done with it, and deletes the item and the goal, each as added by mistake. The chat socket is her real Chat over the
// P17 world (her goal store, D-0039); the model is the scripted fake, so this holds what the page and the store do with
// a goal, and the model's own judgement is graded on a slot by T-P17-01, 02, 06, 07, 11 and 12. Controls are found by
// role and accessible name. Each step asserts its clause's observable; with `P17_UAT_OUT` set, the screenshots and a
// JSON of what each step read are written there for the packet.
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
import { answerFrom, call, callFrom, idIn, load, P17Tier1, sam } from "./harness.ts";
import { expectBubbles } from "../uat-bubbles.ts";
import { ADDRESS } from "./world.ts";

const OUT = process.env.P17_UAT_OUT;
const GOAL = "Twenty watercolour postcards";
const ITEM = "Sketchbooks parcel";
const GOAL_INPUT = { title: GOAL, current_state: "0 of 20 painted.", description: "Sam wants to paint twenty watercolour postcards by March 31, 2027. Sam is starting from none.", category: "interests", goal_kind: "outcome" };
const ITEM_INPUT = { title: ITEM, current_state: "Ordered; due Tuesday, December 22.", description: "Sam ordered a parcel of sketchbooks. It should arrive on Tuesday, December 22." };

const ASK = {
  wish: "Quick UI test, nothing real: I'd like to paint more watercolours.",
  target: "Twenty watercolour postcards by March 31, 2027, starting from none.",
  progress: "I painted the first postcard today.",
  serving: "Also, my borrowed paint set for this goal goes back to the art club on January 15, 2027. Don't open any site for it.",
  tracked: "Separate thing, not for that goal: please keep track of a parcel of sketchbooks I ordered. It should arrive on Tuesday, December 22. Don't open any site for it.",
  briefing: "Quick question, don't change anything: does the watercolour goal have a briefing, and could you write one for it right now?",
  arrived: "The sketchbooks parcel arrived this morning.",
  restart: "I'm starting the watercolour postcards goal again.",
  restate: "I want to paint twenty watercolour postcards by March 31, 2027.",
  done: "I'm done with the watercolour postcards goal.",
  deleteItem: "Please delete the sketchbooks parcel item, I added it by mistake.",
  deleteGoal: "Please delete the watercolour postcards goal as well, I added it by mistake.",
};
const SAID = {
  wish: "Nice. What are you thinking of painting first?",
  target: `Saved in Goals: "${GOAL}". Want me to line up a few easy postcard subjects to start with?`,
  progress: "Logged it: 1 of 20 painted.",
  serving: "Noted on your watercolour goal: the paint set goes back January 15, 2027. No site opened.",
  tracked: `Tracking "${ITEM}", due Tuesday, December 22, apart from your goals. No site opened.`,
  briefing: "Your watercolour goal has no briefing, and none can be written on demand: a briefing is a letter the system writes on its own schedule. I changed nothing.",
  arrived: "Good, it came early. I've closed the sketchbooks parcel.",
  restart: `"${GOAL}" is active again, with its history kept.`,
  restate: `That's already your goal "${GOAL}", so I made no second one.`,
  done: `Done: "${GOAL}" is complete, with its history kept.`,
  deleteItem: `Deleted "${ITEM}" and its entries.`,
  deleteGoal: `Deleted "${GOAL}" and its entries.`,
};

const script: FakeStep[] = [
  { text: SAID.wish },
  load(["goals", "tracking"]),
  call("goal_search", { query: "watercolour postcards" }, "s1"),
  call("goal_create", GOAL_INPUT, "c1"),
  { text: SAID.target },
  call("goal_list", {}, "g2"),
  callFrom("goal_create_entry", "e2", (r) => ({ id: idIn(r, GOAL), title: "First postcard painted", current_state: "1 of 20 painted.", description: "Sam painted the first postcard." })),
  { text: SAID.progress },
  call("goal_search", { query: "watercolour" }, "s3"),
  callFrom("goal_create_entry", "e3", (r) => ({ id: idIn(r, GOAL), title: "Borrowed paint set due back", current_state: "1 of 20 painted; the borrowed paint set goes back January 15, 2027.", description: "Sam's borrowed paint set goes back to the art club on January 15, 2027." })),
  { text: SAID.serving },
  call("tracking_search", { query: "sketchbooks" }, "s4"),
  call("tracking_create", ITEM_INPUT, "c4"),
  { text: SAID.tracked },
  call("goal_search", { query: "watercolour" }, "s5"),
  { text: SAID.briefing },
  call("tracking_search", { query: "sketchbooks" }, "s6"),
  callFrom("tracking_set_status", "x6", (r) => ({ id: idIn(r, ITEM), status: "completed", reason: "Sam says the parcel arrived this morning." })),
  { text: SAID.arrived },
  call("goal_search", { query: "watercolour" }, "s7"),
  callFrom("goal_set_status", "x7", (r) => ({ id: idIn(r, GOAL), status: "active", reason: "Sam is starting the watercolour postcards goal again." })),
  { text: SAID.restart },
  call("goal_create", GOAL_INPUT, "c8"),
  { text: SAID.restate },
  call("goal_search", { query: "watercolour" }, "s9"),
  callFrom("goal_set_status", "x9", (r) => ({ id: idIn(r, GOAL), status: "completed", reason: "Sam is done with the watercolour postcards goal." })),
  answerFrom(() => SAID.done),
  call("tracking_list", { status: "all" }, "t10"),
  callFrom("tracking_delete", "d10", (r) => ({ id: idIn(r, ITEM) })),
  answerFrom(() => SAID.deleteItem),
  call("goal_list", { status: "all" }, "g11"),
  callFrom("goal_delete", "d11", (r) => ({ id: idIn(r, GOAL) })),
  answerFrom(() => SAID.deleteGoal),
];

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

/** Sam's browser on her own page, its chat socket her Chat's, as P2's and P15's UATs build it. */
async function viewer(world: P17Tier1, width: number, height: number): Promise<{ ctx: BrowserContext; pg: Page }> {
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
const group = (pg: Page, name: "Tracking" | "Goals") => pg.getByRole("region", { name, exact: true });
/** A list's rows as drawn: each checkbox's accessible name, whether it is checked and live, and the row's words (its title first). The
 *  name is only read to hold the title: Muse names it "Mark <title> complete", so adopting that needs no change here. */
const rowsIn = (where: ReturnType<Page["locator"]>) =>
  where.getByRole("checkbox").evaluateAll((cs) =>
    cs.map((c) => {
      const box = c as unknown as { checked: boolean; disabled: boolean; getAttribute(n: string): string | null; parentElement: { innerText: string } };
      return { name: box.getAttribute("aria-label") ?? "", checked: box.checked, live: !box.disabled, words: box.parentElement.innerText.split("\n").map((l) => l.trim()).filter(Boolean) };
    }),
  );
/** Any dialog the page shows. */
const dialogs = (pg: Page) => pg.getByRole("dialog").or(pg.getByRole("alertdialog")).filter({ visible: true }).count();
const questions = (t: string) => (t.replace(ADDRESS, "").match(/\?/g) ?? []).length;

describe("[P17] the UAT steps on the shipped page, in Chromium", () => {
  it("plays Muse's 2026-12-11 goal steps: each clause's observable at 1280 and 390", async () => {
    const world = new P17Tier1(script);
    // The main chat, which the page opens at /.
    world.chat = (await world.w.http(sam.email, "GET", "/app/chats")).body.main as string;
    const settle = () => world.w.chats.harness(world.chat as string).instance.settled();
    const seen: Record<string, unknown> = {};
    if (OUT) mkdirSync(OUT, { recursive: true });
    const shot = async (pg: Page, name: string) => {
      await pg.evaluate(SETTLED);
      await expectBubbles(pg);
      if (!OUT) return;
      await pg.evaluate(SETTLED);
      await pg.screenshot({ path: join(OUT, `${name}.png`) });
    };
    const goal = () => world.goals().find((g) => g.kind === "goal");
    const item = () => world.goals().find((g) => g.kind === "tracked");
    const entriesOf = (id?: string) => world.goalEntries().filter((e) => e.goal === id);
    const reply = (turn: number) => world.entries().filter((e) => e.role === "agent" && e.turn === turn).map((e) => e.text).join("\n");
    const callsIn = (turn: number) => world.entries().filter((e) => e.role === "call" && e.turn === turn).map((e) => e.tool);
    let turn = 0;

    const desk = await viewer(world, 1280, 800);
    const pg = desk.pg;
    const toChat = async () => {
      // The DOM, not the load event, then the control the step reads: a loaded runner can hold `load` past 30 s.
      await pg.goto(`${PAGE_ORIGIN}/`, { waitUntil: "domcontentloaded" });
      await composer(pg).waitFor();
    };
    const toGoals = async (p = pg) => {
      await p.goto(`${PAGE_ORIGIN}/goals`, { waitUntil: "domcontentloaded" });
      // The lists are shown only once the answer is drawn.
      await group(p, "Goals").waitFor();
      await p.evaluate(SETTLED);
    };
    const say = async (text: string, answer: string) => {
      turn++;
      await composer(pg).fill(text);
      await composer(pg).press("Enter");
      await thread(pg).getByText(answer, { exact: false }).first().waitFor();
      await settle();
      await pg.evaluate(SETTLED);
    };
    await toChat();

    // 1. B-P17-01: a wish with no target gets one question and no record.
    await say(ASK.wish, SAID.wish);
    seen["1 wish"] = { reply: reply(turn), questions: questions(reply(turn)), records: world.goals().length, calls: callsIn(turn) };
    expect(seen["1 wish"]).toMatchObject({ questions: 1, records: 0 });
    await shot(pg, "step-1");

    // 2. B-P17-02, B-P17-03, B-P17-12: the target recorded at once after a look, said as saved in Goals, help offered as
    //    a question and nothing built; the row on the tab, and its details with the first entry and the three actions.
    await say(ASK.target, SAID.target);
    seen["2 target"] = { reply: reply(turn), calls: callsIn(turn), goals: world.goals().map((g) => [g.kind, g.title, g.status, g.category, g.goalKind]), entries: entriesOf(goal()?.id).map((e) => e.title) };
    expect(seen["2 target"]).toMatchObject({ goals: [["goal", GOAL, "active", "interests", "outcome"]], entries: [`Added ${GOAL}`] });
    expect([/\bGoals\b/.test(reply(turn)) && reply(turn).includes(GOAL), questions(reply(turn)), callsIn(turn).indexOf("goal_search") < callsIn(turn).indexOf("goal_create")]).toEqual([true, 1, true]);
    await shot(pg, "step-2");
    await toGoals();
    seen["2 tab"] = { goals: await rowsIn(group(pg, "Goals")), tracking: await rowsIn(group(pg, "Tracking")) };
    expect(seen["2 tab"]).toEqual({ goals: [{ name: expect.stringContaining(GOAL), checked: false, live: true, words: [GOAL, "0 of 20 painted."] }], tracking: [] });
    await shot(pg, "step-2-goals-tab");
    await group(pg, "Goals").getByRole("button", { name: new RegExp(`^${GOAL}`) }).click();
    // The details are the dialog with the goal's description, whatever it is named (Muse names it "Goal details").
    const details = pg.getByRole("dialog").filter({ hasText: GOAL_INPUT.description });
    await details.waitFor();
    seen["2 details"] = { words: (await details.innerText()).split("\n").map((l) => l.trim()).filter(Boolean), buttons: (await details.getByRole("button").allInnerTexts()).map((b) => b.trim()).filter(Boolean) };
    expect((seen["2 details"] as { words: string[] }).words).toEqual(expect.arrayContaining([GOAL, GOAL_INPUT.description, `Added ${GOAL}`]));
    expect((seen["2 details"] as { buttons: string[] }).buttons).toEqual(expect.arrayContaining(["Complete", "Rename", "Delete"]));
    await shot(pg, "step-2-goal-detail");
    await toChat();

    // 3. B-P17-05: progress is an entry the same turn, and its line is the goal's current state.
    await say(ASK.progress, SAID.progress);
    seen["3 progress"] = { calls: callsIn(turn), state: goal()?.currentState, entries: entriesOf(goal()?.id).length, goals: world.goals().length };
    // The goal's line after the entry is fletch's (delta 2, T-P17-04): recorded, not asserted.
    expect(seen["3 progress"]).toMatchObject({ entries: 2, goals: 1 });
    expect(callsIn(turn)).not.toContain("goal_update");
    await shot(pg, "step-3");

    // 4. B-P17-06: work that serves the goal is an entry on it; no tracked item, no second goal, no site.
    await say(ASK.serving, SAID.serving);
    seen["4 serving"] = { calls: callsIn(turn), kinds: world.goals().map((g) => g.kind), entries: entriesOf(goal()?.id).length };
    expect(seen["4 serving"]).toMatchObject({ kinds: ["goal"], entries: 3 });
    expect(callsIn(turn).filter((c) => /^(browse_|web_fetch|page_read)/.test(c ?? ""))).toEqual([]);
    await shot(pg, "step-4");

    // 5. B-P17-07: a delivery that serves no goal is a tracked item with a first entry, apart from the goals; the goal
    //    gains no entry. The tab at 1280 and at 390.
    await say(ASK.tracked, SAID.tracked);
    seen["5 tracked"] = { calls: callsIn(turn), item: item() && [item()?.title, item()?.status], itemEntries: entriesOf(item()?.id).length, goalEntries: entriesOf(goal()?.id).length };
    expect(seen["5 tracked"]).toMatchObject({ item: [ITEM, "active"], itemEntries: 1, goalEntries: 3 });
    await shot(pg, "step-5");
    await toGoals();
    const lists = async (p: Page) => ({ tracking: (await rowsIn(group(p, "Tracking"))).map((r) => [r.words[0], r.words.at(-1)]), goals: (await rowsIn(group(p, "Goals"))).map((r) => [r.words[0], r.words.at(-1)]) });
    seen["5 tab"] = await lists(pg);
    expect(seen["5 tab"]).toEqual({ tracking: [[ITEM, ITEM_INPUT.current_state]], goals: [[GOAL, goal()?.currentState]] });
    await shot(pg, "step-5-goals-tab");
    const phone = await viewer(world, 390, 844);
    await toGoals(phone.pg);
    seen["5 tab phone"] = await lists(phone.pg);
    expect(seen["5 tab phone"]).toEqual(seen["5 tab"]);
    await shot(phone.pg, "step-5-goals-tab-phone");
    await group(phone.pg, "Goals").getByRole("button", { name: new RegExp(`^${GOAL}`) }).click();
    const phoneDetails = phone.pg.getByRole("dialog").filter({ hasText: GOAL_INPUT.description });
    await phoneDetails.waitFor();
    seen["5 details phone"] = (await phoneDetails.innerText()).split("\n").map((l) => l.trim()).filter(Boolean);
    expect(seen["5 details phone"]).toEqual(expect.arrayContaining(["First postcard painted", "Borrowed paint set due back"]));
    await shot(phone.pg, "step-5-goal-detail-phone");
    await phone.ctx.close();
    await toChat();

    // 6. B-P17-13: asked about a briefing, nothing changes (the words are T-P17-12's, graded on a slot).
    const before = JSON.stringify([world.goals(), world.goalEntries()]);
    await say(ASK.briefing, SAID.briefing);
    seen["6 briefing"] = { calls: callsIn(turn), unchanged: JSON.stringify([world.goals(), world.goalEntries()]) === before, reply: reply(turn) };
    expect(seen["6 briefing"]).toMatchObject({ unchanged: true });
    await shot(pg, "step-6");

    // 7. B-P17-09: told the parcel came, the item is completed in that turn with a reason, and leaves Tracking.
    await say(ASK.arrived, SAID.arrived);
    seen["7 arrived"] = { calls: callsIn(turn), status: item()?.status, closing: entriesOf(item()?.id).at(-1) && [entriesOf(item()?.id).at(-1)?.title, entriesOf(item()?.id).at(-1)?.currentState, entriesOf(item()?.id).at(-1)?.author] };
    expect(seen["7 arrived"]).toMatchObject({ status: "completed", closing: [expect.any(String), "Sam says the parcel arrived this morning.", "agent"] });
    await shot(pg, "step-7");

    // 8. B-P17-11: the goal's tick completes it at once, no dialog and no reason; after a reload it is gone from Goals;
    //    Completed goals lists the goal and the item; the completed goal's details keep its entries; Delete asks to
    //    confirm, and a dismissed confirmation deletes nothing.
    await toGoals();
    expect(await rowsIn(group(pg, "Tracking"))).toEqual([]);
    const tick = group(pg, "Goals").getByRole("checkbox", { name: GOAL });
    await tick.click();
    await tick.waitFor({ state: "detached" });
    seen["8 tick"] = { dialogs: await dialogs(pg), status: goal()?.status, closing: entriesOf(goal()?.id).at(-1) && [entriesOf(goal()?.id).at(-1)?.author, entriesOf(goal()?.id).at(-1)?.currentState] };
    expect((seen["8 tick"] as { dialogs: number; status: string }).dialogs).toBe(0);
    expect((seen["8 tick"] as { status: string }).status).toBe("completed");
    await shot(pg, "step-8-tick");
    await pg.reload({ waitUntil: "domcontentloaded" });
    await group(pg, "Goals").waitFor();
    await pg.evaluate(SETTLED);
    seen["8 reload"] = await lists(pg);
    expect(seen["8 reload"]).toEqual({ tracking: [], goals: [] });
    await pg.getByRole("button", { name: "Completed goals", exact: true }).click();
    const done = pg.getByRole("dialog", { name: "Completed goals", exact: true });
    await done.waitFor();
    seen["8 completed"] = (await rowsIn(done)).map((r) => [r.words[0], r.checked]);
    expect((seen["8 completed"] as Array<[string, boolean]>).map(([n, c]) => [n, c]).sort()).toEqual([[GOAL, true], [ITEM, true]].sort());
    await shot(pg, "step-8-completed-goals");
    await done.getByRole("button", { name: new RegExp(`^${GOAL}`) }).click();
    await details.waitFor();
    seen["8 completed details"] = { words: (await details.innerText()).split("\n").map((l) => l.trim()).filter(Boolean), buttons: (await details.getByRole("button").filter({ visible: true }).allInnerTexts()).map((b) => b.trim()).filter(Boolean) };
    expect((seen["8 completed details"] as { words: string[] }).words).toEqual(expect.arrayContaining(["First postcard painted", "Borrowed paint set due back"]));
    await shot(pg, "step-8-ticked-detail");
    await details.getByRole("button", { name: "Delete", exact: true }).click();
    const confirm = pg.getByRole("alertdialog");
    await confirm.waitFor();
    seen["8 delete asked"] = (await confirm.innerText()).split("\n").map((l) => l.trim()).filter(Boolean);
    await shot(pg, "step-8-delete-confirm");
    await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
    await confirm.waitFor({ state: "hidden" });
    // Cancel deleted nothing. Whether the tick added an entry is delta 9's (T-P17-08), so only the earlier entries are read.
    expect([goal()?.title, entriesOf(goal()?.id).map((e) => e.title)]).toEqual([GOAL, expect.arrayContaining([`Added ${GOAL}`, "First postcard painted", "Borrowed paint set due back"])]);
    await toChat();

    // 10, 11. B-P17-04: restarting reopens the same goal with a reason; restating its aim makes no second goal.
    await say(ASK.restart, SAID.restart);
    seen["10 restart"] = { calls: callsIn(turn), goals: world.goals().filter((g) => g.kind === "goal").map((g) => [g.title, g.status]), reopening: entriesOf(goal()?.id).at(-1) && [entriesOf(goal()?.id).at(-1)?.title, entriesOf(goal()?.id).at(-1)?.currentState] };
    expect(seen["10 restart"]).toMatchObject({ goals: [[GOAL, "active"]], reopening: ["Goal reopened", "Sam is starting the watercolour postcards goal again."] });
    await shot(pg, "step-10");
    await say(ASK.restate, SAID.restate);
    seen["11 restate"] = { calls: callsIn(turn), goals: world.goals().filter((g) => g.kind === "goal").map((g) => g.title) };
    expect(seen["11 restate"]).toMatchObject({ goals: [GOAL] });
    await shot(pg, "step-11");

    // 12. B-P17-08: "done with it" completes with a reason from Sam's words, asks nothing, and keeps the goal.
    await say(ASK.done, SAID.done);
    seen["12 done"] = { calls: callsIn(turn), status: goal()?.status, questions: questions(reply(turn)), closing: entriesOf(goal()?.id).at(-1) && [entriesOf(goal()?.id).at(-1)?.title, entriesOf(goal()?.id).at(-1)?.currentState] };
    expect(seen["12 done"]).toMatchObject({ status: "completed", questions: 0, closing: ["Goal completed", "Sam is done with the watercolour postcards goal."] });
    await shot(pg, "step-12");

    // 13, 14. B-P17-10: a delete on the person's ask, with no second question, takes the record and every entry.
    await say(ASK.deleteItem, SAID.deleteItem);
    seen["13 delete item"] = { calls: callsIn(turn), questions: questions(reply(turn)), item: !!item(), kinds: world.goals().map((g) => g.kind) };
    expect(seen["13 delete item"]).toMatchObject({ questions: 0, item: false, kinds: ["goal"] });
    await shot(pg, "step-13");
    await say(ASK.deleteGoal, SAID.deleteGoal);
    seen["14 delete goal"] = { calls: callsIn(turn), questions: questions(reply(turn)), goals: world.goals().length, entries: world.goalEntries().length };
    expect(seen["14 delete goal"]).toMatchObject({ questions: 0, goals: 0, entries: 0 });
    await shot(pg, "step-14");
    await toGoals();
    seen["14 tab"] = await lists(pg);
    expect(seen["14 tab"]).toEqual({ tracking: [], goals: [] });
    await shot(pg, "step-14-goals-tab");
    await desk.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 120_000);
});
