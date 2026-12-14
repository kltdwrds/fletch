// T-P20-02 and T-P20-06 under vitest: the Feed page and the Ideas tab in hermetic Chromium at both widths, through the
// browser harness.
import { afterAll, describe, vi } from "vitest";
import { runTask } from "../../support/task.ts";
import feedPage from "./feed-page.task.ts";
import { p20BrowserHarness } from "./harness-browser.ts";
import ideasTab from "./ideas-tab.task.ts";

// Two Chromium contexts per task, each with reloads, dialogs and a chat turn: past the default 5 s on a loaded run.
vi.setConfig({ testTimeout: 120_000 });
const feed = p20BrowserHarness("feed");
const ideas = p20BrowserHarness("ideas");
afterAll(async () => {
  await feed.close();
  await ideas.close();
});

describe("[P20] P20 feed and ideas: T-P20-02, the Feed page", () => {
  runTask(feedPage, feed);
});

describe("[P20] P20 feed and ideas: T-P20-06, the Ideas tab", () => {
  runTask(ideasTab, ideas);
});
