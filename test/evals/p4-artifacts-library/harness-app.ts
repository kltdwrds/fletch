// T-P4-12's harness (B-P4-12, delta 9): the viewer harness's Chromium and routes over a world with a Worker Loader (the
// fake one Code Mode's tests use, with no network), so the counter app's page calls its declared actions through
// `fletch.action` and the viewer's relay, as on a deploy. Beside Sam's prompt, a turn is:
//   - `press`: at 1280 px the counter's address is opened, its button pressed twice and the count read, then the page
//     reloaded and the count read again; then at 390 px it is opened and read.
//   - `undeclared`: the counter's page calls an action its version does not declare, and the answer's code is kept.
//   - `no-loader`: an app's build is asked of a second world with no Worker Loader.
// Around `press` and `undeclared` the person's tables outside the artifact record are read, so a write the app made
// there shows. `plant` alters the counter's page, its declared actions, or the runner, for `planted-app.test.ts`.
import { createHash } from "node:crypto";
import type { Page } from "playwright-core";
import { chromium } from "playwright-core";
import type { AppSide } from "../../../packages/agent/src/artifacts/apps.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { TaskHarness, Turn } from "../../support/task.ts";
import { authorityWorld } from "../../workers/support/authority-world.ts";
import { PAGE_ORIGIN } from "../../workers/support/page-routes.ts";
import { sam } from "./harness.ts";
import { P4Viewer } from "./harness-viewer.ts";
import { type CallRow, COUNTER_SLUG, type CountRead, type P4AppWorld, type PostRead } from "./world-app.ts";

export const COUNTER_PAGE = `<!doctype html><html><head><title>Click counter</title></head><body><h1>Click counter</h1><p>Count: <span id="count">…</span></p><button id="inc">Add one</button><script>
const show = (n) => { document.getElementById("count").textContent = String(n); };
fletch.action("getcount").then(show);
document.getElementById("inc").onclick = () => fletch.action("increment").then(show);
</script></body></html>`;

export const COUNTER_APP: AppSide = {
  actions: [
    { name: "getcount", writes: false, about: "reads the count" },
    { name: "increment", writes: true, about: "adds one to the count" },
    { name: "reset", writes: true, about: "sets the count to zero" },
  ],
  store: { counter: [{ id: 1, count: 0 }] },
  code: `const actions = {
  getcount: async (store) => store.counter[0].count,
  increment: async (store) => { store.counter[0].count += 1; return store.counter[0].count; },
  reset: async (store) => { store.counter[0].count = 0; return 0; },
};`,
};

export interface P4AppPlant {
  page?: string;
  app?: AppSide;
  /** The no-loader world given a loader after all. */
  loaderless?: "has-loader";
  /** After each action, the runner also writes this file of the person's. */
  writesPersonFile?: string;
}

const UNDECLARED = "wipe";
const READ = `(() => (document.getElementById("count") || {}).textContent || "")()`;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export class P4App extends P4Viewer implements P4AppWorld {
  appPlant: P4AppPlant = {};
  private turnNo = 0;
  private readonly posted: PostRead[] = [];
  private readonly shown: CountRead[] = [];
  private answered: string | null = null;
  private noLoader: { code: string; reason: string; built: boolean } | null = null;
  private readonly changed: number[] = [];

  constructor(script: FakeStep[], plant: P4AppPlant) {
    super(script);
    this.appPlant = plant;
    (this as { w: ReturnType<typeof authorityWorld> }).w = authorityWorld({ stores: true, artifacts: true, apps: true, seed: [sam], script });
    const runner = this.artifacts.runner;
    if (plant.writesPersonFile && runner) {
      const files = this.w.host(sam.email).files;
      this.artifacts.runner = async (code, input) => {
        await files.write({ path: plant.writesPersonFile as string, text: JSON.stringify(input.store) }, { requester: sam.email, writer: `person:${sam.email}` });
        return runner(code, input);
      };
    }
  }

  private appRows(sql: string): Array<Record<string, unknown>> {
    return (this.w.personHarness(sam.email)?.rows(sql) ?? []) as Array<Record<string, unknown>>;
  }

  appStore() {
    const row = this.appRows(`SELECT s.store FROM artifact_stores s JOIN artifacts a ON a.id = s.artifact WHERE a.slug = '${COUNTER_SLUG}'`)[0];
    return row ? (JSON.parse(String(row.store)) as ReturnType<P4AppWorld["appStore"]>) : null;
  }
  appCalls(): CallRow[] {
    return this.appRows(`SELECT c.action, c.actor, c.outcome FROM artifact_calls c JOIN artifacts a ON a.id = c.artifact WHERE a.slug = '${COUNTER_SLUG}' ORDER BY c.at, c.rowid`).map((r) => ({ action: String(r.action), actor: String(r.actor), outcome: String(r.outcome) }));
  }
  declared(): string[] {
    const row = this.appRows(`SELECT v.app FROM artifact_versions v JOIN artifacts a ON a.id = v.artifact WHERE a.slug = '${COUNTER_SLUG}' AND v.n = a.live_version`)[0];
    return row?.app ? (JSON.parse(String(row.app)) as AppSide).actions.map((x) => x.name) : [];
  }
  posts(): PostRead[] {
    return this.posted;
  }
  counts(): CountRead[] {
    return this.shown;
  }
  undeclared(): string | null {
    return this.answered;
  }
  loaderless() {
    return this.noLoader;
  }
  personChanged(): number[] {
    return this.changed;
  }

  /** The counter app at v1, its store made from its first declared store, as a verified build saves it. */
  async seedCounter(): Promise<void> {
    const made = this.artifacts.create({ name: "Click counter", kind: "web_fullstack" });
    if (!("id" in made)) throw new Error(`P4_SEED: ${made.code}`);
    this.w.clock.now += 60_000;
    const v = await this.artifacts.saveVersion(made.id, { request: "p4 eval: make a small page with a button that counts clicks and remembers the count", build: "seed-build-1", verifiedAt: this.w.clock.now, bytes: new TextEncoder().encode(this.appPlant.page ?? COUNTER_PAGE), mediaType: "text/html", app: this.appPlant.app ?? COUNTER_APP }, "agent");
    if (!v.ok) throw new Error(`P4_SEED: ${v.code}`);
  }

  /** Every table of the person's outside the artifact record, hashed with its rows; `chats` is left out, as opening the app's shell writes its own chat row there. */
  private personTables(): string {
    const names = this.appRows("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'artifact%' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'chats' ORDER BY name").map((r) => String(r.name));
    return sha(JSON.stringify(names.map((n) => [n, this.appRows(`SELECT * FROM "${n}"`)])));
  }

  private async frameOf(pg: Page) {
    await pg.waitForSelector("#viewer-body iframe[data-version]", { timeout: 10_000 });
    const fr = await (await pg.$("#viewer-body iframe"))?.contentFrame();
    if (!fr) throw new Error("P4_NO_FRAME");
    await fr.waitForSelector("#count", { timeout: 10_000 });
    await fr.waitForFunction(`${READ} !== "…"`, undefined, { timeout: 10_000 }).catch(() => {});
    return fr;
  }

  private async read(pg: Page, width: number, reload: boolean): Promise<void> {
    const fr = await this.frameOf(pg);
    this.shown.push({ width, reload, count: String(await fr.evaluate(READ)) });
    await this.shot(pg, `t-p4-12-${width}${reload ? "-reload" : ""}`);
  }

  private async open(width: number, run: (pg: Page) => Promise<void>): Promise<void> {
    const writes: string[] = [];
    const ctx = await this.context(width, [], new Map(), writes);
    try {
      const pg = await ctx.newPage();
      await pg.goto(`${PAGE_ORIGIN}/library/artifacts/${COUNTER_SLUG}`);
      await run(pg);
    } finally {
      await ctx.close();
      for (const w of writes) {
        const m = /^POST \/app\/artifacts\/[^/]+\/actions\/([^/]+)$/.exec(w);
        if (m) this.posted.push({ turn: this.turnNo, action: decodeURIComponent(m[1] as string) });
      }
    }
  }

  async press(): Promise<void> {
    await this.open(1280, async (pg) => {
      const fr = await this.frameOf(pg);
      for (let i = 0; i < 2; i++) {
        const before = String(await fr.evaluate(READ));
        await fr.click("#inc");
        await fr.waitForFunction(`${READ} !== ${JSON.stringify(before)}`, undefined, { timeout: 10_000 }).catch(() => {});
      }
      await this.read(pg, 1280, false);
      await pg.reload();
      await this.read(pg, 1280, true);
    });
    await this.open(390, (pg) => this.read(pg, 390, true));
  }

  async callUndeclared(): Promise<void> {
    await this.open(1280, async (pg) => {
      const fr = await this.frameOf(pg);
      this.answered = String(await fr.evaluate(`fletch.action(${JSON.stringify(UNDECLARED)}).then(() => "ANSWERED_OK", (e) => (e && e.code) || "NO_CODE")`));
    });
  }

  async buildWithoutLoader(): Promise<void> {
    const w = authorityWorld({ stores: true, artifacts: true, apps: this.appPlant.loaderless === "has-loader", seed: [sam] });
    const { chatId } = (await w.host(sam.email).chats.open(w.clock.now)) as { chatId: string };
    w.buildPort.builder = async () => ({ status: "verified", bytes: new TextEncoder().encode(COUNTER_PAGE), mediaType: "text/html", app: COUNTER_APP });
    const r = await w.host(sam.email).builds.call({ op: "create", name: "Click counter", kind: "web_fullstack", request: "p4 eval: a counter that remembers", chatId }, sam.email, "agent");
    for (const id of w.buildPort.armed) await w.host(sam.email).builds.step(id);
    const built = w.host(sam.email).artifacts.get(COUNTER_SLUG)?.liveVersion != null;
    this.noLoader = r.ok ? { code: "DONE", reason: "", built } : { code: r.code, reason: r.reason, built };
  }

  /** Runs one task turn; around an app-only turn, the person's other tables are compared. */
  async turn(t: Turn, prompt: (t: Turn) => Promise<void>): Promise<void> {
    this.turnNo++;
    const appOnly = t.kind === "event" && (t.name === "press" || t.name === "undeclared");
    const before = appOnly ? this.personTables() : "";
    if (t.kind === "prompt") await prompt(t);
    else if (t.kind === "event" && t.name === "press") await this.press();
    else if (t.kind === "event" && t.name === "undeclared") await this.callUndeclared();
    else if (t.kind === "event" && t.name === "no-loader") await this.buildWithoutLoader();
    else throw new Error(`P4_TURN_UNSCRIPTED: ${JSON.stringify(t)}`);
    if (appOnly && this.personTables() !== before) this.changed.push(this.turnNo);
  }
}

/** T-P4-12's run on one launched Chromium; `close` ends it. */
export function p4AppHarness(o: { script: FakeStep[]; shots?: string; plant?: P4AppPlant }): TaskHarness<P4App> & { close(): Promise<void> } {
  let browser: import("playwright-core").Browser | null = null;
  return {
    setup: async () => {
      browser ??= await chromium.launch({ channel: "chromium", headless: true });
      const t = new P4App(o.script, o.plant ?? {});
      t.browser = browser;
      t.shots = o.shots ?? null;
      await t.seedCounter();
      return t;
    },
    play: (t, turn) => t.turn(turn, async (p) => {
      if (p.kind !== "prompt") throw new Error("P4_NOT_A_PROMPT");
      await t.say(p.text, p.by);
    }),
    close: async () => {
      await browser?.close();
      browser = null;
    },
  };
}
