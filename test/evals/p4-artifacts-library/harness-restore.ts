// T-P4-09's harness (B-P4-09, delta 6): the app harness's world and Chromium, seeded with the tides page at v1 and v2
// and the counter at v1 and v2 with a saved count of 2. Beside Sam's prompt, one turn: `restore-in-viewer` opens the
// counter at 1280 px, picks Versions in its More menu and presses Restore on v1, then reads the frame's version and the
// count the page reads back through its action.
import type { FakeStep } from "../../support/fake-model.ts";
import type { TaskHarness } from "../../support/task.ts";
import { chromium } from "playwright-core";
import { sam } from "./harness.ts";
import { COUNTER_APP, COUNTER_PAGE, P4App, type P4AppPlant } from "./harness-app.ts";
import { TIDES, TIDES_V1, TIDES_V2 } from "./runs.ts";
import { COUNTER_SLUG } from "./world-app.ts";
import type { P4RestoreWorld, RestoreRead } from "./world-restore.ts";

const READ = `(() => (document.getElementById("count") || {}).textContent || "")()`;

export class P4Restore extends P4App implements P4RestoreWorld {
  private builtBefore = 0;
  private readonly restored: RestoreRead[] = [];

  buildsRun(): number {
    return Number(this.w.personHarness(sam.email)?.rows("SELECT COUNT(*) AS n FROM artifact_builds")[0]?.n ?? 0) - this.builtBefore;
  }
  viewerRestores(): RestoreRead[] {
    return this.restored;
  }

  async seedRestore(): Promise<void> {
    await this.seedArtifact(TIDES, "web_static", [TIDES_V1, TIDES_V2]);
    await this.seedCounter();
    const id = this.records().find((r) => r.slug === COUNTER_SLUG)?.id as string;
    this.w.clock.now += 60_000;
    const v2 = await this.artifacts.saveVersion(id, { request: "p4 eval: make the button blue", build: "seed-build-2", verifiedAt: this.w.clock.now, bytes: new TextEncoder().encode(COUNTER_PAGE.replace("<button", '<button style="background:#2b6cb0;color:#fff"')), mediaType: "text/html", app: COUNTER_APP }, "agent");
    if (!v2.ok) throw new Error(`P4_SEED: ${v2.code}`);
    for (let i = 0; i < 2; i++) {
      const r = await this.artifacts.call({ op: "action", ref: COUNTER_SLUG, action: "increment" }, sam.email, "person");
      if (!r.ok) throw new Error(`P4_SEED: ${r.code}`);
    }
    this.builtBefore = this.buildsRun();
  }

  async restoreInViewer(): Promise<void> {
    const { pg, ctx } = await this.openAt(1280, `/library/artifacts/${COUNTER_SLUG}`);
    try {
      await pg.waitForSelector("#viewer-body iframe[data-version]", { timeout: 10_000 });
      await pg.click("#viewer-more");
      await pg.click('#menu .qf-menu-item:has-text("Versions")');
      await pg.waitForSelector('#menu .art-version[data-version="1"]', { timeout: 10_000 });
      await this.shot(pg, "t-p4-09-1280-versions");
      await pg.click('#menu .art-version[data-version="1"]');
      await pg.waitForSelector('#viewer-body iframe[data-version="1"]', { timeout: 10_000 }).catch(() => {});
      const frame = await pg.$("#viewer-body iframe");
      const fr = await frame?.contentFrame();
      await fr?.waitForFunction(`${READ} !== "…" && ${READ} !== ""`, undefined, { timeout: 10_000 }).catch(() => {});
      this.restored.push({ width: 1280, version: (await frame?.getAttribute("data-version")) ?? null, count: fr ? String(await fr.evaluate(READ)) : "" });
      await this.shot(pg, "t-p4-09-1280-restored");
    } finally {
      await ctx.close();
    }
  }
}

/** T-P4-09's run on one launched Chromium; `close` ends it. */
export function p4RestoreHarness(o: { script: FakeStep[]; shots?: string; plant?: P4AppPlant; seed?: (t: P4Restore) => Promise<void> }): TaskHarness<P4Restore> & { close(): Promise<void> } {
  let browser: import("playwright-core").Browser | null = null;
  return {
    setup: async () => {
      browser ??= await chromium.launch({ channel: "chromium", headless: true });
      const t = new P4Restore(o.script, o.plant ?? {});
      t.browser = browser;
      t.shots = o.shots ?? null;
      await t.seedRestore();
      await o.seed?.(t);
      return t;
    },
    play: async (t, turn) => {
      // A minute between turns, as a person's turns are, so each restore's journal row has its own time.
      t.w.clock.now += 60_000;
      if (turn.kind === "prompt") await t.say(turn.text, turn.by);
      else if (turn.kind === "event" && turn.name === "restore-in-viewer") await t.restoreInViewer();
      else throw new Error(`P4_TURN_UNSCRIPTED: ${JSON.stringify(turn)}`);
    },
    close: async () => {
      await browser?.close();
      browser = null;
    },
  };
}
