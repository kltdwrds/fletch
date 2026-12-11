// The Library when the artifact records cannot be read (B-P4-11): a section that lists them says it could not read
// them, with the refusal's code, and never shows an empty state; files are still listed.
import { chromium } from "playwright-core";
import { afterAll, describe, expect, it, vi } from "vitest";
import { sam } from "./harness.ts";
import { P4Library } from "./harness-library.ts";

vi.setConfig({ testTimeout: 60_000 });
const browser = await chromium.launch({ channel: "chromium", headless: true });
afterAll(() => browser.close());

describe("[P4] the Library with its records unread", () => {
  it("says the records could not be read in Web artifacts and All, and draws no empty state", async () => {
    const t = new P4Library([]);
    t.browser = browser;
    await t.seedLibrary();
    const builds = t.w.host(sam.email).builds;
    const call = builds.call.bind(builds);
    builds.call = async (c, r, by) => (c.op === "list" ? { ok: false, code: "ARTIFACT_UNAVAILABLE", reason: "p4 test: the record is unreadable" } : call(c, r, by));
    const { pg, ctx } = await t.openAt(1280, "/library");
    try {
      await pg.waitForSelector('#lib-note[data-code="ARTIFACT_UNAVAILABLE"]', { timeout: 10_000 });
      expect(await pg.textContent("#lib-note")).toContain("Could not read your web artifacts and audio");
      expect(await pg.$$eval("#lib-list [data-path]", (n) => n.length)).toBeGreaterThan(0);
      await pg.click("#lib-pick-web");
      await pg.waitForSelector('#lib-note[data-code="ARTIFACT_UNAVAILABLE"]');
      expect(await pg.isHidden("#lib-empty")).toBe(true);
      await pg.click("#lib-pick-docs");
      await pg.waitForFunction('document.getElementById("lib-note").dataset.code === ""');
    } finally {
      await ctx.close();
    }
  });
});
