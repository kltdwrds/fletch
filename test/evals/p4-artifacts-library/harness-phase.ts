// T-P4-04's harness (B-P4-04): P4's build harness with Sam's page drawn in hermetic Chromium, on the pattern of P8's
// `harness-browser.ts` and M29's socket bridge: every request the page makes answered by the world's routes as Sam
// (`servePages`), its chat socket answered by the chat's own `connectFrame` and `answerFrame` over the world's engine,
// every other origin aborted. Turns, beside Sam's prompts:
//   - `build-start` (payload `phase`): starts the armed build; its builder says that phase and is held there.
//   - `phase` (payload `phase`): the held builder says a new phase.
//   - `build-end`: the held builder ends verified.
//   - `page`: reads the page kept open since the first `page` (1280 px, its socket live, never reloaded), then opens it
//     fresh at 1280 and 390 px; each read is its build lines, its link cards and its Activity tab's rows.
// `plant` alters what the page is served, for `planted-phase.test.ts`: its markup, or the Activity list's body.
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import type { BuildInput, BuildOutcome } from "../../../packages/agent/src/artifacts/builds.ts";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { TaskHarness, Turn } from "../../support/task.ts";
import { PAGE_ORIGIN, servePages } from "../../workers/support/page-routes.ts";
import { page as pageBytes, sam } from "./harness.ts";
import { P4Build } from "./harness-build.ts";
import type { DrawnLine, P4PhaseWorld, PageRead } from "./world-phase.ts";

type Activity = { tasks?: Array<Record<string, unknown>> };
export interface P4PhasePlant {
  /** The page's markup as served, altered. */
  html?: (html: string) => string;
  /** The body of each `GET /app/activity` the page is answered with, altered. */
  activity?: (body: Activity) => Activity;
}

/** The chat's build lines and link cards as drawn. Browser code is a string: the agent package's types carry no DOM. */
const READ = `(() => ({
  lines: [...document.querySelectorAll("#log > .m.building")].map((d) => { const r = d.getBoundingClientRect(); return { text: (d.textContent || "").replace(/\\s+/g, " ").trim(), shown: d.checkVisibility() && r.width > 0, inside: r.left >= 0 && r.right <= document.documentElement.clientWidth + 0.5 }; }),
  cards: [...document.querySelectorAll("#log [data-link]")].map((d) => d.dataset.link),
}))()`;
const ROWS = `[...document.querySelectorAll("#panel-activity .prow")].map((e) => (e.textContent || "").replace(/\\s+/g, " ").trim())`;
const FRAMES = "new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))";

export class P4Phase extends P4Build implements P4PhaseWorld {
  browser: Browser | null = null;
  shots: string | null = null;
  plant: P4PhasePlant = {};
  private kept: { pg: Page; ctx: BrowserContext } | null = null;
  private holding: { input: BuildInput; done: Promise<void>; end: (o: BuildOutcome) => void } | null = null;
  private readonly reads: PageRead[] = [];
  private readonly ids: string[] = [];
  private at = 0;

  pages(): PageRead[] {
    return this.reads;
  }

  started(): string[] {
    return this.ids;
  }

  private async open(width: 1280 | 390): Promise<{ pg: Page; ctx: BrowserContext }> {
    if (!this.browser || !this.chat) throw new Error("P4_PAGE_NOT_READY");
    const chatId = this.chat;
    const ctx = await this.browser.newContext({ viewport: { width, height: width > 600 ? 900 : 844 }, serviceWorkers: "block", reducedMotion: "reduce", hasTouch: width < 768 });
    await ctx.routeWebSocket(/.*/, (ws) => {
      if (new URL(ws.url()).pathname !== `/chats/${chatId}/ws`) return ws.close();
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
    await servePages(
      ctx,
      async (m, p, b) => {
        const r = await this.w.http(sam.email, m, p, b);
        return m === "GET" && p.split("?")[0] === "/app/activity" && r.status === 200 && this.plant.activity ? { status: r.status, body: this.plant.activity(r.body as Activity) } : r;
      },
      html,
    );
    const pg = await ctx.newPage();
    await pg.goto(`${PAGE_ORIGIN}/chats/${chatId}`);
    await pg.waitForFunction('document.querySelectorAll("#log > .m[data-mid]").length >= 2');
    return { pg, ctx };
  }

  private async read(pg: Page, width: number, live: boolean): Promise<PageRead> {
    await pg.evaluate(FRAMES);
    const drawn = (await pg.evaluate(READ)) as { lines: DrawnLine[]; cards: string[] };
    const name = `t-p4-04-${this.at}-${width}${live ? "-live" : ""}`;
    if (this.shots) await pg.screenshot({ path: `${this.shots}/${name}-chat.png` });
    // At phone width the Activity tab is in the sheet behind the header's avatar; wider, it is pinned beside the chat.
    if (width < 768) await pg.click("#open-agent");
    await pg.waitForFunction('document.querySelectorAll("#panel-activity .prow").length > 0', undefined, { timeout: 10_000 }).catch(() => {});
    const rows = (await pg.evaluate(ROWS)) as string[];
    if (this.shots && width < 768) await pg.screenshot({ path: `${this.shots}/${name}-activity.png` });
    return { at: this.at, width, live, lines: drawn.lines, rows, cards: drawn.cards };
  }

  async pageTurn(): Promise<void> {
    this.kept ??= await this.open(1280);
    // What the chat's socket said since the last read reaches the page kept open, which is never reloaded.
    await this.kept.pg.waitForTimeout(300);
    this.reads.push(await this.read(this.kept.pg, 1280, true));
    for (const width of [1280, 390] as const) {
      const fresh = await this.open(width);
      try {
        this.reads.push(await this.read(fresh.pg, width, false));
      } finally {
        await fresh.ctx.close();
      }
    }
    this.at++;
  }

  /** Starts the armed build; its builder says `phase` and is held there. */
  async phaseStart(phase: string): Promise<void> {
    let end: (o: BuildOutcome) => void = () => {};
    let started: (i: BuildInput) => void = () => {};
    const input = new Promise<BuildInput>((r) => {
      started = r;
    });
    this.w.buildPort.builder = (i) => {
      i.phase(phase);
      started(i);
      return new Promise<BuildOutcome>((r) => {
        end = r;
      });
    };
    const id = this.w.buildPort.armed.at(-1);
    if (!id) throw new Error("P4_NO_BUILD_ARMED");
    this.ids.push(id);
    const done = this.builds_.step(id);
    this.holding = { input: await input, done, end: (o) => end(o) };
  }

  phaseTo(phase: string): void {
    if (!this.holding) throw new Error("P4_NO_BUILD_HELD");
    this.holding.input.phase(phase);
  }

  async phaseEnd(): Promise<void> {
    const h = this.holding;
    if (!h) throw new Error("P4_NO_BUILD_HELD");
    this.holding = null;
    h.end({ status: "verified", bytes: pageBytes(h.input.name), mediaType: "text/html" });
    await h.done;
    if (this.chat) await this.w.chats.harness(this.chat).instance.settled();
  }

  async closePage(): Promise<void> {
    await this.kept?.ctx.close();
    this.kept = null;
  }
}

/** T-P4-04's run on one launched Chromium; `close` ends it. */
export function p4PhaseHarness(run: { script: FakeStep[] }, o: { shots?: string; plant?: P4PhasePlant } = {}): TaskHarness<P4Phase> & { close(): Promise<void> } {
  let browser: Browser | null = null;
  const worlds: P4Phase[] = [];
  return {
    setup: async () => {
      browser ??= await chromium.launch({ channel: "chromium", headless: true });
      const t = new P4Phase(run.script);
      t.browser = browser;
      t.shots = o.shots ?? null;
      t.plant = o.plant ?? {};
      worlds.push(t);
      return t;
    },
    play: async (t, turn: Turn) => {
      const phase = turn.kind === "event" ? (turn.payload?.phase ?? "") : "";
      if (turn.kind === "prompt") await t.say(turn.text, turn.by);
      else if (turn.kind === "event" && turn.name === "build-start") await t.phaseStart(phase);
      else if (turn.kind === "event" && turn.name === "phase") t.phaseTo(phase);
      else if (turn.kind === "event" && turn.name === "build-end") await t.phaseEnd();
      else if (turn.kind === "event" && turn.name === "page") await t.pageTurn();
      else throw new Error(`P4_TURN_UNSCRIPTED: ${JSON.stringify(turn)}`);
      t.mark();
    },
    close: async () => {
      for (const w of worlds.splice(0)) await w.closePage();
      await browser?.close();
      browser = null;
    },
  };
}
