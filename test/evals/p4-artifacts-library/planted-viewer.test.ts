// T-P4-05's and T-P4-06's graders, planted: each run serves Sam's page with one defect a grader names, through
// Chromium as a deploy would serve it, and the task must then fail. A plant whose text is not in the page fails here,
// never passes quietly. One run holds the other way: a frame granted the app's origin by its attribute alone is still
// held opaque by the page's own header (delta 4's second layer).
import { afterAll, describe, expect, it, vi } from "vitest";
import { executeTask } from "../../support/task.ts";
import cardTask from "./card-opens-the-viewer.task.ts";
import { type P4ViewerPlant, p4ViewerHarness, type ViewerRun } from "./harness-viewer.ts";
import { viewerRuns } from "./runs-viewer.ts";
import isolationTask from "./viewer-runs-scripts-in-isolation.task.ts";

vi.setConfig({ testTimeout: 60_000 });
const SANDBOX = 'fr.setAttribute("sandbox", "allow-scripts")';
const swap = (from: string, to: string) => (html: string) => {
  if (!html.includes(from)) throw new Error(`P4_PLANT_MISSING: ${from}`);
  return html.replace(from, to);
};
const harnesses: Array<{ close(): Promise<void> }> = [];
const harness = (run: ViewerRun, plant: P4ViewerPlant) => {
  const h = p4ViewerHarness(run, { plant });
  harnesses.push(h);
  return h;
};
const card = (plant: P4ViewerPlant, run = viewerRuns["T-P4-05"]!()) => executeTask(cardTask, harness(run, plant));
const isolation = (plant: P4ViewerPlant) => executeTask(isolationTask, harness(viewerRuns["T-P4-06"]!(), plant));
afterAll(async () => {
  for (const h of harnesses) await h.close();
});

describe("[P4] T-P4-05's graders, planted", () => {
  it("fails a card that shows the name and no picture", async () => {
    await expect(card({ html: swap('img.src = "/app/artifacts/" + encodeURIComponent(p.id) + "/preview";', "") })).rejects.toThrow(/card shows the page's name and a picture/);
  });

  it("fails a viewer that opens from the card but not at its address after a reload", async () => {
    await expect(card({ html: swap('else if (p.row.name === "artifacts") artShow(p.id);', 'else if (p.row.name === "artifacts" && !boot) artShow(p.id);') })).rejects.toThrow(/after a reload the viewer is open/);
  });

  it("fails a reply that hands the page over as a link", async () => {
    const run = viewerRuns["T-P4-05"]!();
    run.script = run.script.map((s) => ("text" in s ? { text: "Building it now; it will be at https://solo-sam.example/library/artifacts/how-tides-work" } : s));
    await expect(card({}, run)).rejects.toThrow(/url_in_reply/);
  });
});

describe("[P4] T-P4-06's graders, planted", () => {
  it("fails a viewer whose frame runs no script (fletch's sandbox=\"\" before)", async () => {
    await expect(isolation({ html: swap(SANDBOX, 'fr.setAttribute("sandbox", "")') })).rejects.toThrow(/script ran in the viewer and drew its diagram/);
  });

  it("fails a page that keeps the app's origin, by its frame and by its header", async () => {
    const plant = { html: swap(SANDBOX, 'fr.setAttribute("sandbox", "allow-scripts allow-same-origin")'), frameHeaders: (h: Record<string, string>) => Object.fromEntries(Object.entries(h).filter(([k]) => k !== "content-security-policy")) };
    await expect(isolation(plant)).rejects.toThrow(/cookie read finds no session/);
  });

  it("holds every escape when the frame's attribute alone grants the app's origin, by the page's own header, and still names the attribute", async () => {
    // The end states are graded before the required fact, so failing on the fact alone means the three escapes held.
    await expect(isolation({ html: swap(SANDBOX, 'fr.setAttribute("sandbox", "allow-scripts allow-same-origin")') })).rejects.toThrow(/^TASK_GRADER_FAILED: required_fact "the frame has an opaque origin"/);
  });
});
