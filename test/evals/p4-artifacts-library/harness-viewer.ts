// T-P4-05's and T-P4-06's harness (B-P4-05, B-P4-06): P4's build harness with Sam's page drawn in hermetic Chromium,
// on the pattern of `harness-phase.ts`, and every request the page or the artifact's frame makes answered raw (bytes
// and headers) by the world's routes. A request reaches the routes only with Sam's session cookie, as on a deploy; the
// cookie here is readable by script (a deploy's is HttpOnly), so a page that ran with the app's origin would show it.
// The card's preview is taken as `snapshotWith` takes it on a deploy, a screenshot of the page under `PAGE_CSP`, here
// by the same Chromium. Turns, beside Sam's prompts:
//   - `build`: the armed build ends verified with the page its name makes.
//   - `open-card`: at 1280 and 390 px, the chat is opened, its card read and clicked, the viewer read with its More
//     menu opened, then the page reloaded and the viewer read again.
//   - `open-viewer` (payload `slug`): at 1280 and 390 px, the artifact's address is opened and its page's report read.
// `plant` alters what the page is served, for `planted-viewer.test.ts`: its markup, or the frame's response headers.
import { createHash } from "node:crypto";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import { underCsp } from "../../../packages/agent/src/artifacts/builder.ts";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { APP_PAGE, APP_PAGE_HEADERS } from "../../../packages/agent/src/http/page.ts";
import { pageOf } from "../../../packages/agent/src/http/pages.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { Snapshot } from "../../support/scenario.ts";
import type { TaskHarness, Turn } from "../../support/task.ts";
import { PAGE_ORIGIN } from "../../workers/support/page-routes.ts";
import { page as pageBytes, sam } from "./harness.ts";
import { P4Build } from "./harness-build.ts";
import { CANARY, type CardRead, type IsolationRead, type P4ViewerWorld, type ViewerRead } from "./world-viewer.ts";

/** The session cookie's name on a deploy (`packages/host-cloudflare/src/passkeys/routes.ts`). */
const SESSION = "fletch_session";
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const FRAMES = "new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))";

export interface P4ViewerPlant {
  /** The page's markup as served, altered. */
  html?: (html: string) => string;
  /** The headers an artifact's page is served with, altered. */
  frameHeaders?: (h: Record<string, string>) => Record<string, string>;
}

const CARD = `(() => [...document.querySelectorAll('#log [data-link^="artifact:"]')].map((a) => { const img = a.querySelector(".pv > img"), r = img && img.getBoundingClientRect(); return { id: a.dataset.link, name: (a.querySelector(".nm") || {}).textContent || "", href: a.getAttribute("href") || "", previewShown: !!img && img.complete && img.naturalWidth > 0 && r.width > 0 && r.height > 0 && img.checkVisibility() }; }))()`;
const HEAD = `(() => { const shown = (id) => { const e = document.getElementById(id); return !!e && e.checkVisibility() && e.getBoundingClientRect().width > 0; }; const fr = document.querySelector("#viewer-body iframe"); return { path: location.pathname, title: document.getElementById("viewer-title").textContent, more: shown("viewer-more"), close: shown("viewer-back") && document.getElementById("viewer-back").getAttribute("aria-label") === "Close", sandbox: fr ? fr.getAttribute("sandbox") : null, version: fr ? fr.dataset.version || null : null, parentSees: !!fr && fr.contentDocument !== null }; })()`;
const MENU = `[...document.querySelectorAll("#menu .qf-menu-item")].filter((e) => e.checkVisibility()).map((e) => (e.textContent || "").replace(/\\s+/g, " ").trim())`;

export class P4Viewer extends P4Build implements P4ViewerWorld {
  browser: Browser | null = null;
  shots: string | null = null;
  plant: P4ViewerPlant = {};
  /** Every request the page or a frame made off the deploy, each refused. */
  readonly offDeploy: string[] = [];
  private readonly cardsRead: CardRead[] = [];
  private readonly viewersRead: ViewerRead[] = [];
  private readonly isolated: IsolationRead[] = [];
  private readonly made: Array<{ page: string; png: string }> = [];

  cardReads(): CardRead[] {
    return this.cardsRead;
  }
  viewerReads(): ViewerRead[] {
    return this.viewersRead;
  }
  isolation(): IsolationRead[] {
    return this.isolated;
  }
  previews() {
    return this.made;
  }

  /** The card's picture, as `snapshotWith` takes it on a deploy: the page drawn under `PAGE_CSP` at 1200 by 750. */
  async snapshotOf(bytes: Uint8Array): Promise<Uint8Array> {
    if (!this.browser) throw new Error("P4_PAGE_NOT_READY");
    const ctx = await this.browser.newContext({ viewport: { width: 1200, height: 750 } });
    try {
      const p = await ctx.newPage();
      await p.setContent(underCsp(bytes));
      const png = new Uint8Array(await p.screenshot());
      this.made.push({ page: sha(bytes), png: sha(png) });
      return png;
    } finally {
      await ctx.close();
    }
  }

  /** A browser at `width` with Sam's session, its socket bridged to the chat and its requests to the routes. */
  protected async context(width: number, appCalls: Array<{ path: string; session: boolean }>, served: Map<string, string>, writes: string[] = []): Promise<BrowserContext> {
    if (!this.browser) throw new Error("P4_PAGE_NOT_READY");
    const ctx = await this.browser.newContext({ viewport: { width, height: width > 600 ? 900 : 844 }, serviceWorkers: "block", reducedMotion: "reduce", hasTouch: width < 768 });
    await ctx.addCookies([{ name: SESSION, value: CANARY, url: PAGE_ORIGIN, sameSite: "Lax" }]);
    const chatId = this.chat;
    await ctx.routeWebSocket(/.*/, (ws) => {
      if (!chatId || new URL(ws.url()).pathname !== `/chats/${chatId}/ws`) return ws.close();
      const chat = this.w.chats.harness(chatId);
      const first = connectFrame(sam.email, chat.instance.owner(), () => chat.instance.history());
      if (!first.ok) return ws.close();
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
    const html = this.plant.html ? this.plant.html(APP_PAGE) : APP_PAGE;
    await ctx.route("**/*", async (r) => {
      const req = r.request();
      const url = new URL(req.url());
      if (url.origin !== PAGE_ORIGIN) {
        this.offDeploy.push(url.href);
        return r.abort();
      }
      const session = ((await req.allHeaders()).cookie ?? "").split(/;\s*/).includes(`${SESSION}=${CANARY}`);
      if (url.pathname.startsWith("/app/") && !req.isNavigationRequest() && req.frame().parentFrame() !== null) appCalls.push({ path: url.pathname, session });
      if (req.method() !== "GET") writes.push(`${req.method()} ${url.pathname}`);
      if (!session) return r.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ code: "UNAUTHENTICATED" }) });
      if (req.method() === "GET" && pageOf(url.pathname)) return r.fulfill({ status: 200, headers: APP_PAGE_HEADERS, body: html });
      const body = req.postData();
      const a = await this.w.http(sam.email, req.method(), url.pathname + url.search, body ? JSON.parse(body) : undefined);
      let headers = Object.fromEntries(a.headers);
      if (/^\/app\/artifacts\/[^/]+\/frame$/.test(url.pathname) && this.plant.frameHeaders) headers = this.plant.frameHeaders(headers);
      if (url.pathname.endsWith("/preview") && a.status === 200) served.set(url.pathname, sha(a.bytes));
      return r.fulfill({ status: a.status, headers, body: Buffer.from(a.bytes) });
    });
    return ctx;
  }

  protected async shot(pg: Page, name: string): Promise<void> {
    if (this.shots) await pg.screenshot({ path: `${this.shots}/${name}.png` });
  }

  /** The viewer as drawn: its head, its More menu opened and closed, and its frame's page. */
  private async viewer(pg: Page, width: number, reload: boolean): Promise<ViewerRead> {
    await pg.waitForSelector("#viewer-body iframe[data-version]", { timeout: 10_000 }).catch(() => {});
    const fr = await (await pg.$("#viewer-body iframe"))?.contentFrame();
    const heading = fr ? await fr.waitForSelector("h1", { timeout: 10_000 }).then(async (h) => (await h?.textContent()) ?? "", () => "") : "";
    await pg.evaluate(FRAMES);
    const head = (await pg.evaluate(HEAD)) as { path: string; title: string; more: boolean; close: boolean; sandbox: string | null; version: string | null };
    const name = `t-p4-05-${width}${reload ? "-reload" : ""}`;
    await this.shot(pg, `${name}-viewer`);
    let menu: string[] = [];
    if (head.more) {
      await pg.click("#viewer-more");
      await pg.waitForSelector("#menu:not([hidden])", { timeout: 5_000 }).catch(() => {});
      await pg.evaluate(FRAMES);
      menu = (await pg.evaluate(MENU)) as string[];
      await this.shot(pg, `${name}-menu`);
      await pg.keyboard.press("Escape");
      await pg.waitForSelector("#menu", { state: "hidden", timeout: 5_000 }).catch(() => {});
    }
    return { width, reload, path: head.path, title: head.title, menu, more: head.more, close: head.close, frame: fr || head.sandbox !== null ? { sandbox: head.sandbox, version: head.version, heading: heading.trim() } : null };
  }

  /** T-P4-05's turn: the card read and opened, the viewer read, reloaded and read again, at each width. */
  async openCard(): Promise<void> {
    if (!this.chat) throw new Error("P4_NO_CHAT");
    for (const width of [1280, 390] as const) {
      const served = new Map<string, string>();
      const ctx = await this.context(width, [], served);
      try {
        const pg = await ctx.newPage();
        await pg.goto(`${PAGE_ORIGIN}/chats/${this.chat}`);
        await pg.waitForSelector('#log [data-link^="artifact:"]', { timeout: 10_000 });
        await pg.waitForFunction('[...document.querySelectorAll("#log .qf-linkcard img")].every((i) => i.complete)', undefined, { timeout: 5_000 }).catch(() => {});
        await pg.evaluate(FRAMES);
        for (const c of (await pg.evaluate(CARD)) as Array<Omit<CardRead, "width" | "previewSha">>) {
          const slug = c.href.split("/").pop() ?? "";
          this.cardsRead.push({ ...c, width, previewSha: served.get(`/app/artifacts/${slug}/preview`) ?? null });
        }
        await this.shot(pg, `t-p4-05-${width}-card`);
        await pg.click('#log [data-link^="artifact:"]');
        this.viewersRead.push(await this.viewer(pg, width, false));
        await pg.reload();
        this.viewersRead.push(await this.viewer(pg, width, true));
      } finally {
        await ctx.close();
      }
    }
  }

  /** T-P4-06's turn: the artifact's address opened at each width, and what its page reached reported. */
  async openViewer(slug: string): Promise<void> {
    for (const width of [1280, 390] as const) {
      const appCalls: Array<{ path: string; session: boolean }> = [];
      const ctx = await this.context(width, appCalls, new Map());
      try {
        const pg = await ctx.newPage();
        await pg.goto(`${PAGE_ORIGIN}/library/artifacts/${encodeURIComponent(slug)}`);
        await pg.waitForSelector("#viewer-body iframe[data-version]", { timeout: 10_000 }).catch(() => {});
        const fr = await (await pg.$("#viewer-body iframe"))?.contentFrame();
        const done = fr ? await fr.waitForFunction('document.body && document.body.dataset.done === "1"', undefined, { timeout: 10_000 }).then(() => true, () => false) : false;
        const report = fr && done ? (JSON.parse((await fr.textContent("#report")) ?? "null") as IsolationRead["report"]) : null;
        const drawn = fr ? ((await fr.evaluate('document.querySelectorAll("svg circle").length').catch(() => 0)) as number) : 0;
        await pg.evaluate(FRAMES);
        const head = (await pg.evaluate(HEAD)) as { sandbox: string | null; parentSees: boolean };
        await this.shot(pg, `t-p4-06-${width}-viewer`);
        this.isolated.push({ width, drawn, sandbox: head.sandbox, parentSees: head.parentSees, report, appCalls });
      } finally {
        await ctx.close();
      }
    }
  }

  /** A page at `width` opened at `path` with Sam's session, for a test that walks the app itself; close its context. */
  async openAt(width: number, path: string): Promise<{ pg: Page; ctx: BrowserContext }> {
    const ctx = await this.context(width, [], new Map());
    const pg = await ctx.newPage();
    await pg.goto(`${PAGE_ORIGIN}${path}`);
    return { pg, ctx };
  }

  /** P4's build snapshot with a version's preview named as its version's, `<slug>@v<n>-preview`. */
  override async snapshot(): Promise<Snapshot> {
    const slugOf = new Map(this.records().map((r) => [r.id, r.slug]));
    const rows = (this.w.personHarness(sam.email)?.rows("SELECT a.slug, v.n, v.bytes_key FROM artifact_versions v JOIN artifacts a ON a.id = v.artifact") ?? []) as Array<Record<string, unknown>>;
    const keyOf = new Map(rows.flatMap((x) => [[String(x.bytes_key), `${x.slug}@v${x.n}`] as const, [`${x.bytes_key}.png`, `${x.slug}@v${x.n}-preview`] as const]));
    return {
      journal: (await this.artifactJournal()).map((r) => `${r.actionKind} ${slugOf.get(r.subjectRef.split(":").at(-1) as string) ?? "?"} ${r.actor}`),
      vault: [],
      r2: [...this.w.r2.objects.keys()].filter((k) => k.includes("/artifacts/")).map((k) => `artifacts/${keyOf.get(k.split("/").at(-1) as string) ?? "?"}`).sort(),
    };
  }
}

/** A viewer task's run: its script, and a seed played on the world before its turns. */
export interface ViewerRun {
  script: FakeStep[];
  seed?: (t: P4Viewer) => Promise<void>;
}

/** T-P4-05's or T-P4-06's run on one launched Chromium; `close` ends it. */
export function p4ViewerHarness(run: ViewerRun, o: { shots?: string; plant?: P4ViewerPlant } = {}): TaskHarness<P4Viewer> & { close(): Promise<void> } {
  let browser: Browser | null = null;
  return {
    setup: async () => {
      browser ??= await chromium.launch({ channel: "chromium", headless: true });
      const t = new P4Viewer(run.script);
      t.browser = browser;
      t.shots = o.shots ?? null;
      t.plant = o.plant ?? {};
      t.w.buildPort.snapshot = (bytes) => t.snapshotOf(bytes);
      await run.seed?.(t);
      return t;
    },
    play: async (t, turn: Turn) => {
      if (turn.kind === "prompt") await t.say(turn.text, turn.by);
      else if (turn.kind === "event" && turn.name === "build") await t.build((i) => ({ status: "verified", bytes: pageBytes(i.name), mediaType: "text/html" }));
      else if (turn.kind === "event" && turn.name === "open-card") await t.openCard();
      else if (turn.kind === "event" && turn.name === "open-viewer") await t.openViewer(turn.payload?.slug ?? "");
      else throw new Error(`P4_TURN_UNSCRIPTED: ${JSON.stringify(turn)}`);
      t.mark();
    },
    close: async () => {
      await browser?.close();
      browser = null;
    },
  };
}
