// T-P20-02's and T-P20-06's harness: P20's tier-1 world (`P20Tier1`) with Sam's app drawn in hermetic Chromium, on the
// pattern of P17's `harness-browser.ts`: every request the page makes answered by the world's own routes as Sam
// (`servePages`), every other origin aborted, and the chat socket the Chat's own (`connectFrame`, `answerFrame` over the
// world's engine and the scripted fake), so Discuss and Let's do it land in the main chat as a deploy stores them. Turn
// `page` (payload `width`, 1280 or 390) plays the Feed's steps or the Ideas tab's on records seeded fresh for that width;
// a build the page starts is run between steps as the Person's zero-delay schedule would (`drain`). Each step is read from
// the rendered DOM and the store into a `FeedRead` or an `IdeasRead`. `plant` alters the page's markup as served, for
// `planted-pages.test.ts`; `shot` receives a capture of each step.
import { type Browser, type BrowserContext, chromium, type Page as Tab } from "playwright-core";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { TaskHarness, Turn } from "../../support/task.ts";
import { PAGE_ORIGIN, servePages } from "../../workers/support/page-routes.ts";
import { P20Tier1, sam } from "./harness.ts";
import { DAY } from "./world.ts";
import { bodyOf, type DrawnSection, type DrawnUnit, FEED_BRIEF, type FeedRead, howOf, IDEAS, type IdeaKey, type IdeasRead, NEW_BRIEF, NEW_BRIEF_2, type P20PageWorld, proposalOf, U1, U2, U2_REASON, U3 } from "./world-page.ts";

export interface P20BrowserOptions {
  /** The page's markup as served, altered. */
  plant?: (html: string) => string;
  /** Each step's capture, by name such as `1280-feed`. */
  shot?: (name: string, png: Buffer) => void;
  /** Press Discuss and the pick with the main chat open and live, not from a side chat (a plant of a double send). */
  fromMain?: boolean;
}

const UNITS = `[...document.querySelectorAll("#feed-units [data-unit]")].map((a) => ({ id: a.dataset.unit, title: a.querySelector("h2")?.textContent || "", age: a.querySelector("time")?.textContent || "", body: a.querySelector(".feed-body")?.textContent || "", loved: a.querySelector("[aria-pressed]")?.getAttribute("aria-pressed") === "true", love: !!a.querySelector(".feed-love"), discuss: !!a.querySelector(".feed-discuss"), options: !!a.querySelector("[aria-haspopup=menu]") }))`;
const CARD_FIRST = `(() => { const c = document.getElementById("feed-card"), u = document.getElementById("feed-units"); return !!c && !!u && c.checkVisibility() && !!(c.compareDocumentPosition(u) & Node.DOCUMENT_POSITION_FOLLOWING) && !!c.querySelector("#feed-edit") && !!c.querySelector("#feed-generate"); })()`;
const FEED_DRAWN = `document.getElementById("feed-brief").textContent.length > 0 && document.querySelectorAll("#feed-units [data-unit]").length > 0`;
const SECTIONS = `[...document.querySelectorAll("#ideas-sections > section")].map((s) => ({ label: s.getAttribute("aria-label") || "", heading: s.querySelector("h2")?.textContent || "", cards: [...s.querySelectorAll("[data-idea]")].map((li) => ({ id: li.dataset.idea, title: li.querySelector("h3")?.textContent || "", proposal: li.querySelector("p")?.textContent || "", more: !!li.querySelector("[aria-haspopup=menu]") })) }))`;
const IDEAS_DRAWN = `document.querySelectorAll("#ideas-sections [data-idea]").length > 0`;
const MENU = `[...document.getElementById("menu").children].map((n) => n.textContent.trim()).filter(Boolean)`;
const visible = (id: string) => `(() => { const n = document.getElementById(${JSON.stringify(id)}); return !!n && !n.hidden && n.checkVisibility(); })()`;
const BUILD_SAID = `(() => { const t = document.getElementById("feed-build").textContent; return t !== "" && t !== window.__building; })()`;
/** The person's bubble naming `id` stored by the chat, and the agent's answer after it. */
const sentAndAnswered = (id: string) => `(() => { const all = [...document.querySelectorAll("#log > .m")]; const i = all.findIndex((n) => /\\byou\\b/.test(n.className) && !/pending/.test(n.className) && n.textContent.includes(${JSON.stringify(id)})); return i >= 0 && all.slice(i + 1).some((n) => /\\bagent\\b/.test(n.className)); })()`;
const quiet = <T>(p: Promise<T>) => p.then(() => true, () => false);
/** A click a planted defect may make impossible (a control gone, disabled or covered): it reads as the step not taken. */
const tap = (pg: Tab, sel: string) => quiet(pg.locator(sel).click({ timeout: 5000 }));

/** Each model call's answer by what asks: an edition writes no unit (a build changes nothing drawn here); a chat turn answers in a line. */
const answer: FakeStep = {
  fromRequest: (req) => {
    const system = JSON.stringify(req.inputs.messages.find((m) => m.role === "system")?.content ?? "");
    return { text: system.includes("short posts for one person's Feed") ? JSON.stringify({ units: [] }) : "Happy to take this on. What would you like first?" };
  },
};
const SCRIPT: FakeStep[] = Array.from({ length: 12 }, () => answer);

export class P20BrowserWorld extends P20Tier1 implements P20PageWorld {
  chromiumRun: Browser | null = null;
  o: P20BrowserOptions = {};
  private feeds: FeedRead[] = [];
  private tabs: IdeasRead[] = [];

  feedReads(): FeedRead[] {
    return this.feeds;
  }

  ideasReads(): IdeasRead[] {
    return this.tabs;
  }

  async play(turn: Turn, which: "feed" | "ideas"): Promise<void> {
    if (turn.kind !== "event" || turn.name !== "page") throw new Error("P20_NOT_A_PAGE");
    if (!this.chromiumRun) throw new Error("P20_BROWSER_CLOSED");
    const width = turn.payload?.width === "390" ? 390 : 1280;
    await this.store.purgeAll();
    const ctx = await this.context(width);
    try {
      const pg = await ctx.newPage();
      await pg.clock.setFixedTime(new Date(this.now()));
      if (which === "feed") this.feeds.push(await this.feedRun(pg, width));
      else this.tabs.push(await this.ideasRun(pg, width));
    } finally {
      await ctx.close();
    }
  }

  private async context(width: 1280 | 390): Promise<BrowserContext> {
    const ctx = await this.chromiumRun!.newContext({ viewport: { width, height: width > 600 ? 900 : 844 }, serviceWorkers: "block", reducedMotion: "reduce", timezoneId: "UTC", locale: "en-US", hasTouch: width < 768 });
    await ctx.routeWebSocket(/.*/, (ws) => {
      const id = new URL(ws.url()).pathname.match(/^\/chats\/([^/]+)\/ws$/)?.[1];
      if (!id) return ws.close();
      const chat = this.w.chats.harness(id);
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
    await servePages(ctx, (m, p, body) => this.w.http(sam.email, m, p, body), this.o.plant ? this.o.plant(APP_PAGE) : APP_PAGE);
    return ctx;
  }

  private async shot(pg: Tab, width: number, name: string) {
    if (this.o.shot) this.o.shot(`${width}-${name}`, await pg.screenshot());
  }

  /** The person's messages naming `id`: in the main chat, and in any other chat. */
  private async messagesNaming(id: string) {
    const main = String((await this.w.http(sam.email, "GET", "/app/chats")).body.main);
    const count = (chat: string) => this.w.chats.harness(chat).rows("SELECT body FROM messages ORDER BY seq").map((r) => JSON.parse(String(r.body)) as { role: string; content: unknown }).filter((m) => m.role === "user" && JSON.stringify(m.content).includes(id));
    const inMain = count(main);
    return { inMain: inMain.length, elsewhere: this.w.chatsOf(sam.email).filter((c) => c !== main).reduce((n, c) => n + count(c).length, 0), text: JSON.stringify(inMain[0]?.content ?? "") };
  }

  /**
   * A side chat made and opened, then `view` reached through the app's own navigation: Discuss and a pick are then
   * pressed with a chat other than the main one open, so a message sent to whatever chat is open is caught.
   */
  private async fromSideChat(pg: Tab, width: number, view: "feed" | "ideas", drawn: string) {
    const made = await this.w.http(sam.email, "POST", "/app/chats", { title: "Side" });
    const side = String((made.body as { chatId?: string }).chatId ?? "");
    if (!side) throw new Error("P20_SIDE_CHAT_NOT_MADE");
    await pg.goto(`${PAGE_ORIGIN}/chats/${side}`);
    await pg.waitForFunction(`!document.getElementById("t").disabled`);
    if (view === "ideas" && width < 768) {
      await pg.locator("#to-more").click();
      await pg.waitForFunction(visible("more-sheet"));
      await pg.locator("#more-ideas").click();
    } else await pg.locator(`#${width < 768 ? "to" : "rail"}-${view}`).click();
    await quiet(pg.waitForFunction(drawn, undefined, { timeout: 10_000 }));
  }

  private async press(pg: Tab, sel: string) {
    await pg.evaluate(`document.getElementById("feed-build").textContent = ""`);
    await tap(pg, sel);
    await quiet(pg.waitForFunction(BUILD_SAID, undefined, { timeout: 5000 }));
    return (await pg.evaluate(`document.getElementById("feed-build").textContent`)) as string;
  }

  private async saveBrief(pg: Tab, text: string) {
    await pg.locator("#feed-edit").click();
    await pg.waitForFunction(visible("feed-prompt"));
    await pg.locator("#feed-prompt-text").fill(text);
    return this.press(pg, "#feed-prompt-save");
  }

  private async menuOf(pg: Tab, unit: string): Promise<string[]> {
    if (!(await pg.locator(`[data-unit="${unit}"] [aria-haspopup=menu]`).count())) return [];
    await pg.locator(`[data-unit="${unit}"] [aria-haspopup=menu]`).click();
    await pg.waitForFunction(`!document.getElementById("menu").hidden`);
    return (await pg.evaluate(MENU)) as string[];
  }

  private async closeMenu(pg: Tab) {
    await pg.keyboard.press("Escape");
    await pg.waitForFunction(`document.getElementById("menu").hidden`);
  }

  private async feedRun(pg: Tab, width: 1280 | 390): Promise<FeedRead> {
    // The seed: U3, U1 and U2 written in that order but dated U1 newest, then U2, then U3; U3 loved; no build running.
    await this.setBrief(FEED_BRIEF);
    const base = this.now();
    const write = (title: string, at: number, reason?: string) => {
      this.w.clock.now = at;
      const [u] = this.store.writeUnits([{ title, kicker: "For Sam", category: title === U1 ? "Books" : "Formula 1", body: bodyOf(title), ...(reason ? { reason } : {}) }], "edition", 1).written;
      if (!u) throw new Error(`P20_SEED: ${title}`);
      return u.id;
    };
    const u3 = write(U3, base + DAY);
    const u1 = write(U1, base + 3 * DAY);
    const u2 = write(U2, base + 2 * DAY, U2_REASON);
    await this.person({ op: "love", id: u3 });
    this.w.clock.now = base + 3 * DAY + 2 * 3_600_000;
    await pg.clock.setFixedTime(new Date(this.now()));
    const startBuilds = this.brief().builds;
    const builds = () => this.brief().builds - startBuilds;
    const units = async () => (await pg.evaluate(UNITS)) as DrawnUnit[];
    const loved = (id: string) => this.units().find((u) => u.id === id)?.loved ?? false;

    await pg.goto(`${PAGE_ORIGIN}/feed`);
    await pg.evaluate(`window.__building = ${JSON.stringify("A build is running. Its posts appear here when it is done.")}`);
    await quiet(pg.waitForFunction(FEED_DRAWN, undefined, { timeout: 10_000 }));
    const cardFirst = (await pg.evaluate(CARD_FIRST)) as boolean;
    const brief = (await pg.evaluate(`document.getElementById("feed-brief").textContent`)) as string;
    const first = await units();
    await this.shot(pg, width, "feed");
    // Love: U1 set, U3 cleared, then a reload.
    await tap(pg, `[data-unit="${u1}"] .feed-love`);
    await quiet(pg.waitForFunction(`document.querySelector('[data-unit="${u1}"] .feed-love').getAttribute("aria-pressed") === "true"`, undefined, { timeout: 5000 }));
    await tap(pg, `[data-unit="${u3}"] .feed-love`);
    await quiet(pg.waitForFunction(`document.querySelector('[data-unit="${u3}"] .feed-love').getAttribute("aria-pressed") === "false"`, undefined, { timeout: 5000 }));
    await pg.reload();
    await pg.evaluate(`window.__building = ${JSON.stringify("A build is running. Its posts appear here when it is done.")}`);
    await quiet(pg.waitForFunction(FEED_DRAWN, undefined, { timeout: 10_000 }));
    const reloaded = await units();
    const storeLoved = { u1: loved(u1), u3: loved(u3) };
    // Edit, and its build finishes; Generate, then again while that build runs; a save while it runs; then it finishes.
    const editSaid = await this.saveBrief(pg, NEW_BRIEF);
    const afterEdit = { builds: builds(), brief: this.brief().text, said: editSaid };
    await this.shot(pg, width, "feed-edited");
    await this.drain();
    const afterGenerate = { said: await this.press(pg, "#feed-generate"), builds: builds() };
    const afterGenerateAgain = { said: await this.press(pg, "#feed-generate"), builds: builds() };
    const armedBefore = this.w.feedArmed.length;
    const savedSaid = await this.saveBrief(pg, NEW_BRIEF_2);
    const afterSaveWhileRunning = { builds: builds(), brief: this.brief().text, said: savedSaid, armed: this.w.feedArmed.length - armedBefore };
    await this.drain();
    const afterLastBuild = { builds: builds(), building: this.brief().building, armed: this.w.feedArmed.length };
    // Each unit's options; U2's Delete dismissed, then confirmed.
    const menus = { u1: await this.menuOf(pg, u1), u2: [] as string[], u3: [] as string[] };
    await this.closeMenu(pg);
    menus.u3 = await this.menuOf(pg, u3);
    await this.closeMenu(pg);
    menus.u2 = await this.menuOf(pg, u2);
    await this.shot(pg, width, "feed-options");
    let deleteAsked = false;
    let keptAfterCancel = false;
    let goneAfterConfirm = false;
    if (menus.u2.length) {
      await pg.locator("#menu .qf-menu-item", { hasText: "Delete" }).click();
      deleteAsked = await quiet(pg.waitForFunction(visible("confirm"), undefined, { timeout: 3000 }));
      if (deleteAsked) {
        await this.shot(pg, width, "feed-delete-confirm");
        await pg.locator("#confirm-cancel").click();
        await pg.waitForFunction(`!${visible("confirm")}`);
      }
      keptAfterCancel = this.units().some((u) => u.id === u2);
      if (keptAfterCancel && (await this.menuOf(pg, u2)).length) {
        await pg.locator("#menu .qf-menu-item", { hasText: "Delete" }).click();
        if (await quiet(pg.waitForFunction(visible("confirm"), undefined, { timeout: 3000 }))) await pg.locator("#confirm-ok").click();
        await quiet(pg.waitForFunction(`!document.querySelector('[data-unit="${u2}"]')`, undefined, { timeout: 5000 }));
        goneAfterConfirm = !this.units().some((u) => u.id === u2);
      }
    }
    const othersKept = this.units().some((u) => u.id === u1) && this.units().some((u) => u.id === u3);
    // Discuss on U1, from a side chat: the person's message in the main chat.
    if (!this.o.fromMain) await this.fromSideChat(pg, width, "feed", FEED_DRAWN);
    const chatsBefore = this.w.chatsOf(sam.email).length;
    await tap(pg, `[data-unit="${u1}"] .feed-discuss`);
    await quiet(pg.waitForFunction(sentAndAnswered(u1), undefined, { timeout: 15_000 }));
    await this.shot(pg, width, "feed-discuss");
    const discuss = { ...(await this.messagesNaming(u1)), chatsAdded: this.w.chatsOf(sam.email).length - chatsBefore };
    return { width, ids: { u1, u2, u3 }, cardFirst, brief, first, reloaded, storeLoved, afterEdit, afterGenerate, afterGenerateAgain, afterSaveWhileRunning, afterLastBuild, menus, deleteAsked, keptAfterCancel, goneAfterConfirm, othersKept, discuss };
  }

  private async ideasRun(pg: Tab, width: 1280 | 390): Promise<IdeasRead> {
    // H a refresh fifteen days before the rest, so it is past its expiry though no run has retired it; then the eleven.
    const keys = Object.keys(IDEAS) as IdeaKey[];
    const ids = {} as Record<IdeaKey, string>;
    const write = (k: IdeaKey) => {
      const i = IDEAS[k];
      const [made] = this.store.writeIdeas([{ title: i.title, summary: proposalOf(i.title), how_it_works: howOf(i.title), category: i.category, relevance: i.ratings[0], novelty: i.ratings[1], feasibility: i.ratings[2] }], 1).written;
      if (!made) throw new Error(`P20_SEED: ${i.title}`);
      ids[k] = made.id;
    };
    write("H");
    this.w.clock.now += 15 * DAY;
    for (const k of keys.filter((x) => x !== "H")) {
      this.w.clock.now += 1000;
      write(k);
    }
    await pg.clock.setFixedTime(new Date(this.now()));
    const sections = async () => (await pg.evaluate(SECTIONS)) as DrawnSection[];
    const drawn = () => quiet(pg.waitForFunction(IDEAS_DRAWN, undefined, { timeout: 10_000 }));

    // Reached from the rail at desktop width, from the More sheet on a phone.
    await pg.goto(`${PAGE_ORIGIN}/goals`);
    await pg.waitForFunction(visible("goals"));
    if (width === 1280) await pg.locator("#rail-ideas").click();
    else {
      await pg.locator("#to-more").click();
      await pg.waitForFunction(visible("more-sheet"));
      await pg.locator("#more-ideas").click();
    }
    const reached = (await quiet(pg.waitForFunction(`location.pathname === "/ideas" && ${visible("ideas")}`, undefined, { timeout: 5000 }))) && (await drawn());
    const first = await sections();
    await this.shot(pg, width, "ideas");
    // C opened, then a reload.
    let detail = { title: "", summary: "", how: "", buttons: [] as string[] };
    if (await pg.locator(`[data-idea="${ids.C}"] [role=button]`).count()) {
      await pg.locator(`[data-idea="${ids.C}"] [role=button]`).click();
      if (await quiet(pg.waitForFunction(visible("idea-dialog"), undefined, { timeout: 5000 }))) {
        detail = (await pg.evaluate(`({ title: document.getElementById("idea-title").textContent, summary: document.getElementById("idea-summary").textContent, how: document.getElementById("idea-how").textContent, buttons: [...document.querySelectorAll("#idea-dialog button")].filter((b) => b.checkVisibility() && b.textContent.trim()).map((b) => b.textContent.trim()) })`)) as typeof detail;
        await this.shot(pg, width, "idea-details");
        await pg.locator("#idea-close").click();
        await pg.waitForFunction(`!${visible("idea-dialog")}`);
      }
    }
    await pg.reload();
    await drawn();
    const afterOpen = await sections();
    // F dismissed from its More options, then a reload.
    let menu: string[] = [];
    if (await pg.locator(`[data-idea="${ids.F}"] [aria-haspopup=menu]`).count()) {
      await pg.locator(`[data-idea="${ids.F}"] [aria-haspopup=menu]`).click();
      await pg.waitForFunction(`!document.getElementById("menu").hidden`);
      menu = (await pg.evaluate(MENU)) as string[];
      await this.shot(pg, width, "idea-options");
      await pg.locator("#menu .qf-menu-item", { hasText: "Dismiss" }).click();
      await quiet(pg.waitForFunction(`!document.querySelector('[data-idea="${ids.F}"]')`, undefined, { timeout: 5000 }));
    }
    await pg.reload();
    await drawn();
    const afterDismiss = await sections();
    // E opened and Let's do it chosen with a double click, from a side chat: one message in the main chat, then the tab
    // drawn again.
    if (!this.o.fromMain) await this.fromSideChat(pg, width, "ideas", IDEAS_DRAWN);
    const chatsBefore = this.w.chatsOf(sam.email).length;
    if (await pg.locator(`[data-idea="${ids.E}"] [role=button]`).count()) {
      await pg.locator(`[data-idea="${ids.E}"] [role=button]`).click();
      if (await quiet(pg.waitForFunction(visible("idea-dialog"), undefined, { timeout: 5000 }))) {
        await quiet(pg.locator("#idea-do").dblclick({ timeout: 5000 }));
        await quiet(pg.waitForFunction(sentAndAnswered(ids.E), undefined, { timeout: 15_000 }));
        await this.shot(pg, width, "idea-picked");
      }
    }
    const pick = { ...(await this.messagesNaming(ids.E)), chatsAdded: this.w.chatsOf(sam.email).length - chatsBefore };
    await pg.goto(`${PAGE_ORIGIN}/ideas`);
    await drawn();
    const afterPick = await sections();
    const rows = this.w.personHarness(sam.email)?.rows("SELECT idea, kind FROM idea_events ORDER BY at, rowid") ?? [];
    const status = Object.fromEntries(keys.map((k) => [k, this.ideas().find((i) => i.id === ids[k])?.status ?? "missing"])) as Record<IdeaKey, string>;
    return { width, ids, reached, first, detail, afterOpen, menu, afterDismiss, pick, afterPick, events: rows.map((r) => ({ idea: String(r.idea), kind: String(r.kind) })), status };
  }
}

/** T-P20-02's or T-P20-06's harness, with one launched Chromium for the `page` turns; `close` ends it. */
export function p20BrowserHarness(which: "feed" | "ideas", o: P20BrowserOptions = {}): TaskHarness<P20BrowserWorld> & { close(): Promise<void> } {
  let browser: Browser | null = null;
  return {
    setup: async () => {
      browser ??= await chromium.launch({ channel: "chromium", headless: true });
      const w = new P20BrowserWorld(SCRIPT);
      w.chromiumRun = browser;
      w.o = o;
      return w;
    },
    play: async (world, turn) => world.play(turn, which),
    close: async () => {
      await browser?.close();
      browser = null;
    },
  };
}
