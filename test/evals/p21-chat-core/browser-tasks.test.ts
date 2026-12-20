// T-P21-01 to 04 under vitest: each task played on Sam's own page in hermetic Chromium (`harness-browser.ts`), over her
// real Chat and attachments route, the model the scripted fake: a plain reply to each send, and for T-P21-04 the
// Markdown reply the task names.
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, vi } from "vitest";
import { runTask } from "../../support/task.ts";
import own from "./attachments-own-items.task.ts";
import { launchP21, p21Harness } from "./harness-browser.ts";
import markdown, { REPLY } from "./markdown-reply.task.ts";
import staged from "./staged-preview.task.ts";
import upload from "./upload-then-send.task.ts";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

let browser: Browser;
beforeAll(async () => {
  browser = await launchP21();
});
afterAll(async () => {
  await browser?.close();
});

const said = (text: string) => ({ text });

describe("[P21] chat core in Chromium: attachments as their own items, the staged preview, upload on send, Markdown replies", () => {
  runTask(own, p21Harness(() => browser, [said("Got both: the map and your notes.")]));
  runTask(staged, p21Harness(() => browser, [said("It does: the ridge trail is the dashed line.")]));
  runTask(upload, p21Harness(() => browser, [said("About 450 metres."), said("Around four hours.")]));
  runTask(markdown, p21Harness(() => browser, [said(REPLY)]));
});
