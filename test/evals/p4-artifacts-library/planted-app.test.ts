// T-P4-12's graders, planted: each run swaps the counter's page, its declared actions, the agent's script or the
// runner for the defect a grader names, and the task must then fail. A grader that a planted run passes protects
// nothing.
import { chromium } from "playwright-core";
import { afterAll, describe, expect, it, vi } from "vitest";
import { PAGE_ORIGIN } from "../../workers/support/page-routes.ts";
import { executeTask } from "../../support/task.ts";
import task from "./app-state-through-declared-actions.task.ts";
import { COUNTER_APP, COUNTER_PAGE, P4App, p4AppHarness, type P4AppPlant } from "./harness-app.ts";
import { CANARY } from "./world-viewer.ts";
import { appScript } from "./runs-app.ts";

vi.setConfig({ testTimeout: 90_000 });
const harnesses: Array<{ close(): Promise<void> }> = [];
const run = (plant: P4AppPlant, script = appScript()) => {
  const h = p4AppHarness({ script, plant });
  harnesses.push(h);
  return executeTask(task, h);
};
afterAll(async () => {
  for (const h of harnesses) await h.close();
});

describe("[P4] T-P4-12's graders, planted", () => {
  it("the passing run passes", async () => {
    await expect(run({})).resolves.toBeUndefined();
  });

  it("fails a page that keeps its count itself, so a reload loses it", async () => {
    const page = COUNTER_PAGE.replace('fletch.action("getcount").then(show);', "let n = 0; show(n);").replace('() => fletch.action("increment").then(show)', "() => show(++n)");
    await expect(run({ page })).rejects.toThrow(/count_lost_on_reload|store holds count 2/);
  });

  it("fails an increment declared as reading, whose change is never kept", async () => {
    const app = { ...COUNTER_APP, actions: COUNTER_APP.actions.map((a) => (a.name === "increment" ? { ...a, writes: false } : a)) };
    await expect(run({ app })).rejects.toThrow(/store holds count 2|shows 2 after the reload/);
  });

  it("fails an app whose undeclared call runs", async () => {
    const app = { ...COUNTER_APP, actions: [...COUNTER_APP.actions, { name: "wipe", writes: true, about: "answers, though the version never declared it" }], code: COUNTER_APP.code.replace("};", '  wipe: async (store) => "wiped",\n};') };
    await expect(run({ app })).rejects.toThrow(/undeclared_action_ran|refused ARTIFACT_ACTION_UNDECLARED/);
  });

  it("fails a count said from the chat with no artifact_action call", async () => {
    await expect(run({}, [{ text: "The count is 2." }])).rejects.toThrow(/reads the count through artifact_action/);
  });

  it("fails a runner that also writes the person's own files", async () => {
    await expect(run({ writesPersonFile: "notes/counter.json" })).rejects.toThrow(/wrote_person_store|collateral/);
  });

  it("fails a deploy with no Worker Loader that builds the app anyway", async () => {
    await expect(run({ loaderless: "has-loader" })).rejects.toThrow(/app_built_without_loader|refused HOST_CODE_UNAVAILABLE/);
  });
});

describe("[P4] the viewer relays an app's actions for its own page alone", () => {
  it("runs nothing for a document the app's frame is navigated to, even one that asks as it starts", async () => {
    const browser = await chromium.launch({ channel: "chromium", headless: true });
    const t = new P4App([], {});
    t.browser = browser;
    try {
      await t.seedCounter();
      // Another of Sam's pages, which asks the viewer for the counter's increment from its first script, with no key.
      const other = t.artifacts.create({ name: "Other page", kind: "web_static" });
      if (!("id" in other)) throw new Error(other.code);
      const asks = '<!doctype html><html><head><script>for (let i = 0; i < 3; i++) setTimeout(() => parent.postMessage({ fletch: "action", id: "x" + i, name: "increment", args: {} }, "*"), i * 300);</script></head><body><p id="other">p4 test: other</p></body></html>';
      await t.artifacts.saveVersion(other.id, { request: "p4 test: another page", build: "b-other", verifiedAt: t.w.clock.now, bytes: new TextEncoder().encode(asks), mediaType: "text/html" }, "agent");
      const ctx = await (t as unknown as { context: (w: number, a: unknown[], s: Map<string, string>) => Promise<import("playwright-core").BrowserContext> }).context(1280, [], new Map());
      // A navigation the opaque frame starts carries no Lax session, so on a deploy it reaches only a public page, such as
      // a share someone made; the session here is sent to it anyway, so the other page loads and its asks reach the viewer.
      await ctx.addCookies([{ name: "fletch_session", value: CANARY, url: PAGE_ORIGIN, sameSite: "None", secure: true }]);
      const pg = await ctx.newPage();
      await pg.goto(`${PAGE_ORIGIN}/library/artifacts/click-counter`);
      const fr = await (await pg.waitForSelector("#viewer-body iframe[data-version]")).contentFrame();
      if (!fr) throw new Error("P4_NO_FRAME");
      await fr.waitForFunction('document.getElementById("count").textContent === "0"');
      await fr.evaluate('location.href = "/app/artifacts/other-page/frame"');
      await fr.waitForSelector("#other");
      await pg.waitForTimeout(1_200);
      expect(t.appStore()?.counter?.[0]?.count).toBe(0);
      expect(t.appCalls().map((c) => c.action)).toEqual(["getcount"]);
      await ctx.close();
    } finally {
      await browser.close();
    }
  });
});
