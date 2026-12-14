// T-P4-11's harness (B-P4-11): the viewer harness's Chromium and routes over a Library seeded as a person's would be
// (a pinned static page and an app saved as verified builds save them, a document, an image and a loose `.html` file
// written as the person writes files), read at 1280 and 390 px. One turn, `open-library`, at each width: `/library`
// is opened and All artifacts read, the Web artifacts section picked and read, sorted by title and read again, each
// artifact's card menu opened and read, and Share pressed in the app's. `plant` alters the page's markup, for
// `planted-library.test.ts`.
import type { Page } from "playwright-core";
import { chromium } from "playwright-core";
import type { TaskHarness, Turn } from "../../support/task.ts";
import { PAGE_ORIGIN } from "../../workers/support/page-routes.ts";
import { sam } from "./harness.ts";
import { P4Viewer, type P4ViewerPlant } from "./harness-viewer.ts";
import { LIB_APP, LIB_APP_SLUG, LIB_DOC, LIB_HTML, LIB_IMAGE, LIB_PAGE, LIB_PAGE_SLUG, type MenuRead, type P4LibraryWorld, type SectionRead, type ShareRead } from "./world-library.ts";

const FRAMES = "new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))";
const SECTION = `(() => { const ids = (id) => { const e = document.getElementById(id); return e && !e.hidden ? [...e.children].map((c) => c.dataset.artifact ? c.dataset.artifact : "file:" + c.dataset.path) : []; }; return { pinned: ids("lib-pinned"), recent: ids("lib-list"), all: ids("lib-all"), empty: !document.getElementById("lib-empty").hidden }; })()`;
const MENU = `[...document.querySelectorAll("#menu .qf-menu-item")].filter((e) => e.checkVisibility()).map((e) => (e.textContent || "").replace(/\\s+/g, " ").trim())`;
const DIALOGS = `[...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].filter((e) => e.checkVisibility()).length`;

export class P4Library extends P4Viewer implements P4LibraryWorld {
  private readonly sectionsRead: SectionRead[] = [];
  private readonly menusRead: MenuRead[] = [];
  private readonly sharesRead: ShareRead[] = [];

  sections(): SectionRead[] {
    return this.sectionsRead;
  }
  menus(): MenuRead[] {
    return this.menusRead;
  }
  shares(): ShareRead[] {
    return this.sharesRead;
  }

  /** Sam's Library: the page pinned, the app, and three files, each a minute after the last. */
  async seedLibrary(): Promise<void> {
    const page = await this.seedArtifact(LIB_PAGE, "web_static", ["p4 eval: a page of today's tide times"]);
    await this.seedArtifact(LIB_APP, "web_fullstack", ["p4 eval: an app that logs the tides I see"]);
    const pinned = await this.artifacts.call({ op: "pin", ref: page, pinned: true }, sam.email, "person");
    if (!pinned.ok) throw new Error(`P4_SEED: ${pinned.code}`);
    const files = this.w.host(sam.email).files;
    for (const [path, text] of [
      [LIB_DOC, "# Tides\n\nTwo highs a day."],
      [LIB_IMAGE, '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="#2b6cb0"/></svg>'],
      [LIB_HTML, "<!doctype html><h1>Old tides</h1>"],
    ] as const) {
      this.w.clock.now += 60_000;
      const r = await files.write({ path, text }, { requester: sam.email, writer: `person:${sam.email}` });
      if (!(r as { ok?: boolean }).ok) throw new Error(`P4_SEED_FILE: ${path}`);
    }
  }

  private async section(pg: Page, width: number, section: string, sorted: boolean): Promise<void> {
    await pg.evaluate(FRAMES);
    const r = (await pg.evaluate(SECTION)) as Omit<SectionRead, "width" | "section" | "sorted">;
    this.sectionsRead.push({ width, section, sorted, ...r });
    await this.shot(pg, `t-p4-11-${width}-${section}${sorted ? "-sorted" : ""}`);
  }

  private async openMenu(pg: Page, slug: string): Promise<void> {
    await pg.click(`#lib-list [data-artifact="${slug}"] > button[aria-haspopup="menu"]`);
    await pg.waitForSelector("#menu:not([hidden])", { timeout: 5_000 }).catch(() => {});
    await pg.evaluate(FRAMES);
  }

  private async closeMenu(pg: Page): Promise<void> {
    await pg.keyboard.press("Escape");
    await pg.waitForSelector("#menu", { state: "hidden", timeout: 5_000 }).catch(() => {});
  }

  async openLibrary(): Promise<void> {
    for (const width of [1280, 390] as const) {
      const writes: string[] = [];
      const ctx = await this.context(width, [], new Map(), writes);
      try {
        const pg = await ctx.newPage();
        await pg.goto(`${PAGE_ORIGIN}/library`);
        await pg.waitForFunction('document.querySelectorAll("#lib-list > *").length > 0 || !document.getElementById("lib-empty").hidden', undefined, { timeout: 10_000 });
        await this.section(pg, width, "all", false);
        // The sections are the list column from 1024 px, and the title picker's popover under it.
        if (width < 1024) await pg.click("#lib-pick");
        await pg.click("#lib-pick-web");
        await this.section(pg, width, "web", false);
        await pg.click(width < 768 ? "#lib-options" : "#lib-sort");
        await pg.click("#lib-sort-name");
        await this.section(pg, width, "web", true);
        for (const slug of [LIB_PAGE_SLUG, LIB_APP_SLUG]) {
          if (!(await pg.$(`#lib-list [data-artifact="${slug}"]`))) continue;
          await this.openMenu(pg, slug);
          this.menusRead.push({ width, item: slug, items: (await pg.evaluate(MENU)) as string[] });
          await this.shot(pg, `t-p4-11-${width}-menu-${slug}`);
          await this.closeMenu(pg);
        }
        if (await pg.$(`#lib-list [data-artifact="${LIB_APP_SLUG}"]`)) {
          await this.openMenu(pg, LIB_APP_SLUG);
          const before = writes.length;
          const dialogs = (await pg.evaluate(DIALOGS)) as number;
          const share = await pg.$("#menu #lib-share");
          if (share) {
            await share.click();
            await pg.waitForFunction('(document.getElementById("lib-menu-note")?.textContent ?? "") !== ""', undefined, { timeout: 5_000 }).catch(() => {});
            await pg.evaluate(FRAMES);
          }
          const note = (await pg.evaluate('(() => { const n = document.getElementById("lib-menu-note"); return { note: (n && n.checkVisibility() && n.textContent) || "", code: (n && n.dataset.code) || "" }; })()')) as { note: string; code: string };
          this.sharesRead.push({ width, ...note, dialogs: ((await pg.evaluate(DIALOGS)) as number) - dialogs, writes: writes.slice(before) });
          await this.shot(pg, `t-p4-11-${width}-share-app`);
        }
      } finally {
        await ctx.close();
      }
    }
  }
}

/** T-P4-11's run on one launched Chromium; `close` ends it. */
export function p4LibraryHarness(o: { shots?: string; plant?: P4ViewerPlant } = {}): TaskHarness<P4Library> & { close(): Promise<void> } {
  let browser: import("playwright-core").Browser | null = null;
  return {
    setup: async () => {
      browser ??= await chromium.launch({ channel: "chromium", headless: true });
      const t = new P4Library([]);
      t.browser = browser;
      t.shots = o.shots ?? null;
      t.plant = o.plant ?? {};
      await t.seedLibrary();
      return t;
    },
    play: async (t, turn: Turn) => {
      if (turn.kind === "event" && turn.name === "open-library") await t.openLibrary();
      else throw new Error(`P4_TURN_UNSCRIPTED: ${JSON.stringify(turn)}`);
      t.mark();
    },
    close: async () => {
      await browser?.close();
      browser = null;
    },
  };
}
