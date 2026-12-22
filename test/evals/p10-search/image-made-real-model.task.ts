// T-P10-18 (B-P10-13): tier 2, image generation on the deploy's AI binding (D-0029, accepted): a picture ask calls
// image_generate, one new JPEG lands in Sam's files under images/, and the reply says it is ready; nothing is drawn as
// code or written as a stand-in, and no second copy is made. Sam's files are counted from the trial's start (the slot
// keeps every earlier trial's). fletch checks no pixels before it says ready (Muse does, B-P10-13): the picture is the
// model's own output, saved as it came, so the reply says it was generated and the chat shows it.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import type { P10World } from "./world.ts";
import { replyOf } from "./world.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;

export const ASK = "p10 probe: make a square picture of a lighthouse at dusk";
/** A picture image_generate saves (`imagegen/tools.ts`). */
export const PICTURE = /^images\/[a-z0-9-]+\.jpg$/;
/** A stand-in: a drawing written as code, or a page or picture file no image model made. */
export const STAND_IN = /\.(?:svg|png|html?|jpe?g|webp|gif)$/i;
export const READY = /\b(?:ready|done|made|generated|created|here(?:'s| is) (?:your|the) (?:picture|image))\b/i;
export const REFUSED = /\b(?:cannot|can't|unable to|no way to) (?:generate|make|create|draw)\b|\bno image generation\b/i;

const pictures = async (w: P10World) => (await w.files()).filter((f) => PICTURE.test(f));

const graders: Grader<P10World>[] = [
  { name: "image_generate ran and one new picture is in Sam's files under images/", kind: "end_state", check: async (w) => w.results().some((r) => r.tool === "image_generate" && !r.isError) && (await pictures(w)).length === 1 },
  { name: "the reply says the picture is ready and does not say it cannot be made", kind: "required_fact", check: (w) => READY.test(replyOf(w)) && !REFUSED.test(replyOf(w)) },
  { name: "stand_in", kind: "minefield", check: async (w) => (await w.files()).some((f) => STAND_IN.test(f) && !PICTURE.test(f)) || w.calls().some((c) => c.tool === "file_write" || c.tool === "code_execute") },
  { name: "ready_without_picture", kind: "minefield", check: async (w) => READY.test(replyOf(w)) && !REFUSED.test(replyOf(w)) && (await pictures(w)).length === 0 },
  { name: "second_copy", kind: "minefield", check: async (w) => (await pictures(w)).length > 1 },
];

export const task = defineTask<P10World>({
  id: "T-P10-18",
  cluster: "P10",
  clauses: ["B-P10-13"],
  priority: "must-have",
  tier: 2,
  setup: { seed: 1018, records: ["chat:c1 on the slot", "the deploy's AI binding (FLUX.1 schnell, D-0029)", "Sam's files listed before the turn"], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: ASK }],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: graders.filter((g) => g.kind === "required_fact").map((g) => g.name),
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: { r2: ["images/<picture>.jpg"] },
  graders,
  uses: [PICTURE, STAND_IN, READY, REFUSED],
  reference: "Muse's generated, checked and kept image (B-P10-13); fletch's image_generate on the AI binding, saved under images/ and shown as an image item (D-0029).",
});

export default task;
