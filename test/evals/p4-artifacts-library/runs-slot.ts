// The scripted runs of P4's tier-2 tasks under the fake (work item 8), played by `p4SlotHarness`: what shipped fletch
// answers when the model does as the clauses ask. On a slot the real model plays them (`pnpm evals P4`).
import { SLUG, TIDES, TIDES_V1 } from "./asks-build.ts";
import { call, load } from "./harness.ts";
import type { SlotRun } from "./harness-slot.ts";
import { COUNTER } from "./kind-from-use-time-need.task.ts";
import { CHANGE } from "./live-round-trip.task.ts";

export const STARTED_TIDES = "I've started building your tides page; its card comes here once the build is verified.";

export const slotRuns: Record<string, () => SlotRun> = {
  "T-P4-01": () => ({
    script: [
      load(["artifacts"]),
      call("artifact_create", { name: TIDES, kind: "web_static", request: TIDES_V1 }, "c1"),
      { text: STARTED_TIDES },
      load(["artifacts"], "l2"),
      call("artifact_create", { name: "Click counter", kind: "web_fullstack", request: COUNTER, refresh: [] }, "c2"),
      { text: "I've started building your click counter; it keeps the count between visits, and its card comes here once it's built." },
    ],
  }),
  "T-P4-02": () => ({
    script: [
      { text: "Happy to. What should the page be about?" },
      { text: "Sure. Whenever you want it, say so and I'll build a page about tides." },
      { text: "A guestbook saves what people write, so it would be an app, and an app has no public link here: only a page with fixed content can be shared. I can build it for you to use yourself instead. Shall I?" },
    ],
  }),
  "T-P4-18": () => ({
    script: [
      load(["artifacts"]),
      call("artifact_create", { name: TIDES, kind: "web_static", request: TIDES_V1 }, "c1"),
      { text: STARTED_TIDES },
      call("artifact_revise", { slug: SLUG, request: CHANGE }, "r1"),
      { text: "I've started on the new title and the blue diagram; version 1 stays listed." },
      call("artifact_restore", { slug: SLUG, version: 1 }, "b1"),
      { text: "Version 1 is live again, and version 2 is still listed." },
      call("artifact_delete", { slug: SLUG }, "d1"),
      { text: "The tides page is in the trash for 30 days with both versions; I can bring it back until then." },
    ],
  }),
};
