// The UAT checks' bubble rule (`uat-bubbles.ts`) in Chromium: it names the model's attachment line in the person's
// bubble and each raw Markdown mark in an agent reply, and passes a thread drawn as chat core draws it.
import { type Browser, chromium } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bubbleFaults } from "./uat-bubbles.ts";

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
});
afterAll(async () => {
  await browser.close();
});

const thread = (you: string, agent: string) => `<div id="log"><div class="m you"><div class="qf-bubble" style="white-space:pre-line">${you}</div></div><div class="m agent"><div class="qf-bubble" style="white-space:pre-line">${agent}</div></div></div>`;

async function faultsOf(html: string): Promise<string[]> {
  const pg = await browser.newPage();
  try {
    await pg.setContent(html);
    return await bubbleFaults(pg);
  } finally {
    await pg.close();
  }
}

describe("[P21] the UAT checks' bubble rule", () => {
  it("names the attachment line in the person's bubble and each raw mark in a reply", async () => {
    const raw = "## Rows\n**Two** rows:\n- pears\n1. plums\nSee `rows.csv` or [the sheet](https://sheet.test).";
    const faults = await faultsOf(thread("[attachment a1] rows.png is at work/uploads/a1/rows.png\nthe rows", raw));
    expect(faults.map((f) => f.split(":")[0])).toEqual([
      "the person's bubble shows the attachment line",
      "an agent reply shows raw Markdown (bold)",
      "an agent reply shows raw Markdown (heading)",
      "an agent reply shows raw Markdown (bullet)",
      "an agent reply shows raw Markdown (numbered)",
      "an agent reply shows raw Markdown (inline code)",
      "an agent reply shows raw Markdown (link)",
    ]);
  });

  it("passes a thread drawn as chat core draws it, with a file card's preview and a code block as they are, and a page with no thread", async () => {
    const drawn =
      "<h2>Rows</h2><p><strong>Two</strong> rows:</p><ul><li>pears</li></ul><ol><li>plums</li></ol><p>See <code>rows.csv</code> or <a href='https://sheet.test'>the sheet</a>.</p>" +
      "<a class='qf-fcard'><span>rows.md</span><span># Rows\n- pears</span></a><pre>- a list in code</pre>";
    expect(await faultsOf(thread("the rows", drawn))).toEqual([]);
    expect(await faultsOf("<main>Library</main>")).toEqual([]);
  });
});
