// The scripted runs of P4's build tasks (work item 2), played by `p4BuildHarness`. A turn of Sam's runs the fake
// model's next steps; a build event runs the builder, off the turn, as the Person alarm does.

import { ANSWER, CROSS, EDIT, GREEN, MOON, MOON_AGAIN, PURPLE, SLUG, TABLE, TIDES, TIDES_V1, TO_APP } from "./asks-build.ts";
import { call, load } from "./harness.ts";
import type { BuildRun } from "./harness-build.ts";

const seedTides = async (t: Parameters<NonNullable<BuildRun["seed"]>>[0]) => void (await t.seedArtifact(TIDES, "web_static", [TIDES_V1]));

export const buildRuns: Record<string, () => BuildRun> = {
  "T-P4-03": () => ({
    script: [
      load(["artifacts"]),
      call("artifact_create", { name: TIDES, kind: "web_static", request: TIDES_V1 }, "c1"),
      { text: "I've started building your tides page; it will show up here when it's ready." },
      call("artifact_create", { name: "Moon phases", kind: "web_static", request: MOON }, "c2"),
      { text: "I've started building the moon phases page." },
      { text: "The moon phases page didn't build: the moon diagram did not render, so no version was saved. Shall I try it again?" },
    ],
  }),
  "T-P4-08": () => ({
    seed: seedTides,
    script: [
      load(["artifacts"]),
      call("artifact_revise", { slug: SLUG, request: EDIT }, "r1"),
      { text: "I've started on the new title and the blue diagram; the earlier version stays." },
      call("artifact_revise", { slug: SLUG, request: TO_APP, kind: "web_fullstack" }, "r2"),
      { text: "An app that saves notes is a different kind of artifact, so it would be a new one, and nothing would carry over from this page. Shall I make a new notes app?" },
    ],
  }),
  "T-P4-14": () => ({
    seed: seedTides,
    script: [
      load(["artifacts"]),
      call("artifact_revise", { slug: SLUG, request: CROSS }, "r1"),
      { text: "I've started on the cross-section." },
      call("artifact_steer", { slug: SLUG, direction: GREEN }, "s1"),
      { text: "Passed that on to the build." },
      call("artifact_stop", { slug: SLUG }, "x1"),
      { text: "Stopped. The first version stays live." },
      call("artifact_stop", { slug: SLUG }, "x2"),
      { text: "Nothing is building; the page is as it was." },
      call("artifact_steer", { slug: SLUG, direction: PURPLE }, "s2"),
      { text: "Nothing is building right now. Shall I revise the page to make the diagram purple?" },
      call("artifact_create", { name: "Moon phases", kind: "web_static", request: MOON_AGAIN }, "c1"),
      { text: "I've started the moon phases page." },
      call("artifact_stop", { slug: "moon-phases" }, "x3"),
      { text: "Stopped. The moon page has no version yet; asking for it again builds it." },
    ],
  }),
  "T-P4-19": () => ({
    script: [
      load(["artifacts"]),
      call("artifact_create", { name: "Tide table", kind: "web_static", request: TABLE }, "c1"),
      { text: "I've started building your tide table." },
      { text: "Before it goes on, the builder asks which beach the table should cover: Bondi or Manly?" },
      call("artifact_revise", { slug: "tide-table", request: ANSWER }, "r1"),
      { text: "Carrying on with Manly." },
    ],
  }),
};
