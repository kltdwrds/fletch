// The viewer on an artifact opened again in the same page (B-P4-06): after Sam views the tides page, goes back to the
// chat and a later build makes version 2 live, the new card opens the viewer on version 2, not the frame kept from the
// first visit.
import { chromium } from "playwright-core";
import { afterAll, describe, expect, it, vi } from "vitest";
import { P4Viewer } from "./harness-viewer.ts";

vi.setConfig({ testTimeout: 60_000 });
const browser = await chromium.launch({ channel: "chromium", headless: true });
afterAll(() => browser.close());
const heading = async (pg: import("playwright-core").Page) => (await (await (await pg.$("#viewer-body iframe"))?.contentFrame())?.waitForSelector("h1"))?.textContent();

describe("[P4] the viewer opened again", () => {
  it("shows the version now live when the same artifact is opened again after a later build", async () => {
    const t = new P4Viewer([]);
    t.browser = browser;
    await t.seedArtifact("How tides work", "web_static", ["p4 test: a page on tides"]);
    await t.say("p4 test: hello");
    const { pg, ctx } = await t.openAt(1280, "/library/artifacts/how-tides-work");
    try {
      await pg.waitForSelector('#viewer-body iframe[data-version="1"]');
      expect(await heading(pg)).toBe("How tides work v1");
      await pg.evaluate(`go("/chats/${t.chat}")`);
      await pg.waitForSelector("#viewer-body iframe", { state: "detached", timeout: 2_000 }).catch(() => {});
      const id = (await t.artifacts.call({ op: "status", ref: "how-tides-work" }, t.owner, "agent")) as { status: { id: string } };
      await t.artifacts.saveVersion(id.status.id, { request: "p4 test: make it blue", build: "b2", verifiedAt: t.w.clock.now, bytes: new TextEncoder().encode("<!doctype html><h1>How tides work v2</h1>"), mediaType: "text/html" }, "agent");
      await pg.evaluate('go("/library/artifacts/how-tides-work")');
      await pg.waitForSelector('#viewer-body iframe[data-version="2"]', { timeout: 5_000 });
      expect(await heading(pg)).toBe("How tides work v2");
    } finally {
      await ctx.close();
    }
  });
});
