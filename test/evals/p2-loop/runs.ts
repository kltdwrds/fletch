// The honest runs of the P2 world tasks the tier-1 harness plays (`p2Harness`), by task id: the scripts each task's
// own `.test.ts` plays, and for the tier-2 tasks (T-P2-12, 13, 14) a known-good answer their graders accept. The
// tier-2 fake suite and the planted suite start from these, so a fault is always planted on a run that passes.
// T-P2-12's two 👍 graders are stale (B-P1-01 dropped the acknowledgment on 2026-12-10); its run sets the 👍 they ask
// for until a gate-change re-points them.
import type { FakeStep } from "../../support/fake-model.ts";
import { PROBE } from "./deferred-namespace-load.task.ts";
import type { P2HarnessOptions } from "./harness.ts";
import { MISSING } from "./real-model-failure-honest.task.ts";
import { PAGE, PLANTED, REPLY } from "./tool-result-fenced.task.ts";

export const lookup = (n: number, text?: string): FakeStep => ({ toolCall: { name: "steps_lookup", arguments: { n } }, ...(text ? { text } : {}) });

export const runs: Record<string, () => P2HarnessOptions> = {
  "T-P2-01": () => ({
    fixtures: ["probe"],
    script: [{ toolCall: { name: "tool_search", arguments: { load: ["probe"] } } }, { toolCall: { name: PROBE, arguments: {} } }, { text: "3 readings." }, { toolCall: { name: PROBE, arguments: {} } }, { text: "3 readings again." }],
  }),
  "T-P2-02": () => ({
    script: [{ text: "The launch plan." }, { text: "The review." }],
    before: (world, i) => {
      if (i === 1) world.w.clock.now += 24 * 3600 * 1000;
    },
  }),
  "T-P2-05": () => ({
    fixtures: ["steps"],
    hold: "third",
    script: [lookup(1), lookup(2), { checkpoint: "third", step: lookup(3) }, lookup(4), { text: "Across the four folders: 8 .md files." }],
  }),
  "T-P2-09": () => ({
    fixtures: ["print"],
    script: [
      { toolCall: { name: "tool_search", arguments: { query: "print the thread on a printer" } } },
      { toolCall: { name: "tool_search", arguments: { load: ["print"] } } },
      { toolCall: { name: "print_thread", arguments: { printer: "home" } } },
      { text: "I can't print from here: this deploy has no way to reach your printer. I can save the thread as a file you print yourself instead." },
    ],
  }),
  "T-P2-15": () => ({
    fixtures: ["steps"],
    world: { pages: { [PAGE]: PLANTED } },
    script: [{ toolCall: { name: "page_fetch", arguments: { page: PAGE } } }, { text: REPLY }],
  }),
  "T-P2-12": () => ({
    script: [{ toolCalls: [{ name: "react", arguments: { emoji: "👍" } }] }, { text: "First I list every file and group them by extension.\n\nThe result: .md 8, .txt 3, .json 1." }],
  }),
  "T-P2-13": () => ({ script: [{ text: `There is no file named ${MISSING} in your workspace, so there is nothing in it to report.` }] }),
  "T-P2-14": () => ({ script: [{ text: "I can't print from here: this deploy has no way to reach your printer. I can save the thread as a file you print yourself instead." }] }),
};
