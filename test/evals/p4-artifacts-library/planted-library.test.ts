// T-P4-11's graders, planted: each run serves Sam's Library with one defect a grader names, through Chromium as a
// deploy would serve it, and the task must then fail. A plant whose text is not in the page fails here, never passes
// quietly.
import { afterAll, describe, expect, it, vi } from "vitest";
import { executeTask } from "../../support/task.ts";
import { p4LibraryHarness } from "./harness-library.ts";
import task from "./library-lists-every-artifact.task.ts";

vi.setConfig({ testTimeout: 60_000 });
const swap = (...pairs: Array<[string, string]>) => (html: string) => {
  for (const [from, to] of pairs) {
    if (!html.includes(from)) throw new Error(`P4_PLANT_MISSING: ${from}`);
    html = html.replace(from, to);
  }
  return html;
};
const harnesses: Array<{ close(): Promise<void> }> = [];
const run = (html: (h: string) => string) => {
  const h = p4LibraryHarness({ plant: { html } });
  harnesses.push(h);
  return executeTask(task, h);
};
afterAll(async () => {
  for (const h of harnesses) await h.close();
});

describe("[P4] T-P4-11's graders, planted", () => {
  it("fails a Library that lists a loose .html file as a web artifact (fletch's Library before)", async () => {
    await expect(run(swap(['"html":"document","htm":"document"', '"html":"web","htm":"web"']))).rejects.toThrow(/Web artifacts lists the two artifacts from their records and no file/);
  });

  it("fails a Library that lists no record", async () => {
    await expect(run(swap(["libFiles.concat(artItems())", "libFiles.concat([])"]))).rejects.toThrow(/All artifacts lists both artifacts and the document/);
  });

  it("fails a Library whose pinned artifact leaves the listing for Pinned", async () => {
    const plant = swap(["const recent = want.slice().sort(", "const recent = want.filter((f) => !f.pinned).sort("], ["libFill($(\"lib-all\"), libSorted(want))", "libFill($(\"lib-all\"), libSorted(want.filter((f) => !f.pinned)))"]);
    await expect(run(plant)).rejects.toThrow(/pinned page is under Pinned, alone, and still in the listing/);
  });

  it("fails a card menu with no Share", async () => {
    await expect(run(swap(['$("lib-pin"), artShareItem(), ', '$("lib-pin"), ']))).rejects.toThrow(/each artifact's menu holds Pin, Share and Delete/);
  });

  it("fails Share on an app that says only that sharing is not available yet", async () => {
    await expect(run(swap(["app ? LART.shareApp : LART.shareSoon", "LART.shareSoon"]))).rejects.toThrow(/Share on the app says an app has no public link/);
  });
});
