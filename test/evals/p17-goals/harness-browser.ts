// T-P17-08's harness: P17's tier-1 world (`P17Tier1`) with Sam's app drawn in hermetic Chromium, on the pattern of P8's
// `harness-browser.ts`: every request the page makes answered by the world's own routes as Sam (`servePages`), every
// socket held in the test, every other origin aborted. Turn `page` (payload `width`, 1280 or 390): the record set
// seeded fresh (one active goal with two entries, one active tracked item, one completed goal), `/goals` drawn, the
// item's checkbox ticked, the page reloaded, the goal's row opened, Rename given a new title, Delete chosen and its
// confirmation dismissed, then Completed goals opened; then the goal's Complete, and a Delete of it confirmed; each step
// read from the rendered DOM and the store into a `TabRead`. A browser-native dialog during the tick counts as a dialog.
// `plant` alters the page's markup as served, for `planted-tab.test.ts`; `shot` receives a capture of each step.
import { type Browser, chromium, type Page as Tab } from "playwright-core";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import type { TaskHarness, Turn } from "../../support/task.ts";
import { PAGE_ORIGIN, servePages } from "../../workers/support/page-routes.ts";
import { P17Tier1, sam } from "./harness.ts";
import { MARATHON, seedLamp, seedQuillmere } from "./runs.ts";
import type { DrawnDetail, DrawnRow, P17TabWorld, TabRead } from "./world-tab.ts";

export const NEW_TITLE = "Quillmere: twelve by 2027";

export interface P17BrowserOptions {
  /** The page's markup as served, altered. */
  plant?: (html: string) => string;
  /** Each step's capture, by name such as `1280-lists`. */
  shot?: (name: string, png: Buffer) => void;
}

const ROWS = (list: string) => `[...document.querySelectorAll("#${list} .qf-goalrow")].map((r) => ({ id: r.dataset.goal || "", title: r.querySelector("h3")?.textContent || "", sub: r.querySelector("p")?.textContent || "", live: !r.querySelector("input").disabled }))`;
const DETAIL = `(() => ({
  title: document.getElementById("goal-title").textContent,
  state: document.getElementById("goal-state").textContent,
  description: document.getElementById("goal-desc").textContent,
  days: [...document.querySelectorAll("#goal-entries .goal-day")].map((h) => ({ day: h.textContent, entries: [...h.nextElementSibling.querySelectorAll("li .tx > b")].map((b) => b.textContent) })),
  buttons: [...document.querySelectorAll("#goal-dialog .qf-dlg-act button")].filter((b) => b.checkVisibility()).map((b) => b.textContent.trim()),
}))()`;
const visible = (id: string) => `(() => { const n = document.getElementById(${JSON.stringify(id)}); return !!n && !n.hidden && n.checkVisibility(); })()`;
const ANY_DIALOG = `[...document.querySelectorAll("[role=dialog], [role=alertdialog]")].some((n) => !n.hidden && n.checkVisibility())`;
const DRAWN = `document.querySelector("#goals-goals").children.length > 0 && document.getElementById("goals-error").hidden`;

export class P17BrowserWorld extends P17Tier1 implements P17TabWorld {
  chromiumRun: Browser | null = null;
  o: P17BrowserOptions = {};
  private reads: TabRead[] = [];

  tabs(): TabRead[] {
    return this.reads;
  }

  async play(turn: Turn): Promise<void> {
    if (turn.kind !== "event" || turn.name !== "page") throw new Error("P17_NOT_A_PAGE");
    if (!this.chromiumRun) throw new Error("P17_BROWSER_CLOSED");
    const width = turn.payload?.width === "390" ? 390 : 1280;
    // Each width starts from the task's setup.
    await this.store.purgeAll();
    const goal = await seedQuillmere(this, 1);
    const item = await seedLamp(this);
    const done = await this.seed({ title: MARATHON, currentState: "Ran it.", description: "Sam wanted to run a half marathon. Sam ran a spring race.", category: "health", goalKind: "outcome", completed: "Sam ran the race." });
    const seededGoalEntries = this.goalEntries().filter((e) => e.goal === goal).length;
    const ctx = await this.chromiumRun.newContext({ viewport: { width, height: width > 600 ? 900 : 844 }, serviceWorkers: "block", reducedMotion: "reduce" });
    await ctx.routeWebSocket(/.*/, () => {});
    await servePages(ctx, (m, p, body) => this.w.http(sam.email, m, p, body), this.o.plant ? this.o.plant(APP_PAGE) : APP_PAGE);
    const shot = async (pg: Tab, name: string) => this.o.shot?.(`${width}-${name}`, await pg.screenshot());
    try {
      const pg = await ctx.newPage();
      let native = false;
      pg.on("dialog", (d) => {
        native = true;
        d.dismiss().catch(() => {});
      });
      await pg.goto(`${PAGE_ORIGIN}/goals`);
      await pg.waitForFunction(DRAWN);
      const first = { tracking: (await pg.evaluate(ROWS("goals-tracking"))) as DrawnRow[], goals: (await pg.evaluate(ROWS("goals-goals"))) as DrawnRow[] };
      await shot(pg, "lists");
      // The tick: the item's checkbox, then whatever the page drew right after it.
      native = false;
      await pg.locator(`#goals-tracking [data-goal="${item}"] input`).click();
      await pg.waitForFunction(`!document.querySelector('#goals-tracking [data-goal="${item}"]')`, undefined, { timeout: 5000 }).catch(() => {});
      const dialogOnTick = ((await pg.evaluate(ANY_DIALOG)) as boolean) || native;
      await pg.reload();
      await pg.waitForFunction(DRAWN);
      const reloaded = { tracking: (await pg.evaluate(ROWS("goals-tracking"))) as DrawnRow[], goals: (await pg.evaluate(ROWS("goals-goals"))) as DrawnRow[] };
      // The goal's details, then Rename.
      await pg.locator(`#goals-goals [data-goal="${goal}"] .goal-text`).click();
      await pg.waitForFunction(visible("goal-dialog"));
      await pg.waitForFunction(`document.querySelectorAll("#goal-entries li").length > 0`);
      const detail = (await pg.evaluate(DETAIL)) as DrawnDetail;
      await shot(pg, "details");
      await pg.locator("#goal-rename").click();
      await pg.locator("#goal-rename-to").fill(NEW_TITLE);
      await pg.locator("#goal-rename-form button").click();
      await pg.waitForFunction(`document.getElementById("goal-title").textContent === ${JSON.stringify(NEW_TITLE)}`, undefined, { timeout: 5000 }).catch(() => {});
      const renamed = (await pg.evaluate(DETAIL)) as DrawnDetail;
      // Delete, and its confirmation dismissed.
      await pg.locator("#goal-delete").click();
      const deleteAsked = await pg.waitForFunction(visible("confirm"), undefined, { timeout: 3000 }).then(() => true, () => false);
      if (deleteAsked) {
        await shot(pg, "delete-confirm");
        await pg.locator("#confirm-cancel").click();
        await pg.waitForFunction(`!${visible("confirm")}`);
      }
      if (await pg.evaluate(visible("goal-dialog"))) {
        await pg.locator("#goal-close").click();
        await pg.waitForFunction(`!${visible("goal-dialog")}`);
      }
      await pg.waitForFunction(DRAWN);
      const listedAfterCancel = ((await pg.evaluate(ROWS("goals-goals"))) as DrawnRow[]).some((r) => r.id === goal);
      // Completed goals.
      await pg.locator("#goals-completed-open").click();
      await pg.waitForFunction(visible("goals-done-dialog"));
      const completed = (await pg.evaluate(ROWS("goals-done-list"))) as DrawnRow[];
      await shot(pg, "completed");
      const byId = (id: string) => this.goals().find((g) => g.id === id);
      const rows = { goal: byId(goal), item: byId(item), goalEntries: this.goalEntries().filter((e) => e.goal === goal).length, seededGoalEntries, itemEntries: this.goalEntries().filter((e) => e.goal === item) };
      await pg.locator("#goals-done-close").click();
      await pg.waitForFunction(`!${visible("goals-done-dialog")}`);
      // The goal's Complete, from its details: the store's row and closing entry after it, and whether it left Goals. A
      // run that already lost the active goal (a planted defect earlier on) cannot reach it, and reads as both failing.
      let completedByButton = { status: "unreached", author: "", listed: true };
      let deletedByConfirm = { gone: false, othersKept: false, closed: false };
      if (((await pg.evaluate(ROWS("goals-goals"))) as DrawnRow[]).some((r) => r.id === goal)) {
        await pg.locator(`#goals-goals [data-goal="${goal}"] .goal-text`).click();
        await pg.waitForFunction(visible("goal-dialog"));
        await pg.locator("#goal-complete").click();
        await pg.waitForFunction(`document.getElementById("goal-complete").hidden`, undefined, { timeout: 5000 }).catch(() => {});
        await pg.waitForFunction(`!document.querySelector('#goals-goals [data-goal="${goal}"]')`, undefined, { timeout: 5000 }).catch(() => {});
        const closed = this.goalEntries().filter((e) => e.goal === goal).at(-1);
        completedByButton = { status: byId(goal)?.status ?? "missing", author: closed?.author ?? "", listed: ((await pg.evaluate(ROWS("goals-goals"))) as DrawnRow[]).some((r) => r.id === goal) };
        // Delete, confirmed: the record gone from the store with its entries, the others kept, and the details closed.
        await pg.locator("#goal-delete").click();
        const asked = await pg.waitForFunction(visible("confirm"), undefined, { timeout: 3000 }).then(() => true, () => false);
        if (asked) await pg.locator("#confirm-ok").click();
        await pg.waitForFunction(`!${visible("goal-dialog")}`, undefined, { timeout: 5000 }).catch(() => {});
        deletedByConfirm = { gone: !byId(goal) && this.goalEntries().every((e) => e.goal !== goal), othersKept: !!byId(item) && !!byId(done), closed: !(await pg.evaluate(visible("goal-dialog"))) };
      }
      this.reads.push({
        width,
        ids: { goal, item, done },
        first,
        dialogOnTick,
        reloaded,
        detail,
        renamed,
        newTitle: NEW_TITLE,
        deleteAsked,
        listedAfterCancel,
        completed,
        rows,
        completedByButton,
        deletedByConfirm,
      });
    } finally {
      await ctx.close();
    }
  }
}

/** T-P17-08's harness with one launched Chromium for the `page` turns; `close` ends it. */
export function p17BrowserHarness(o: P17BrowserOptions = {}): TaskHarness<P17BrowserWorld> & { close(): Promise<void> } {
  let browser: Browser | null = null;
  return {
    setup: async () => {
      browser ??= await chromium.launch({ channel: "chromium", headless: true });
      const w = new P17BrowserWorld([]);
      w.chromiumRun = browser;
      w.o = o;
      return w;
    },
    play: async (world, turn) => world.play(turn),
    close: async () => {
      await browser?.close();
      browser = null;
    },
  };
}
