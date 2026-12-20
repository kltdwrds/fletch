// T-P21-02 (B-P21-02): tier 1, must-have, in a browser. Sam chooses a photo and a text file, removes the text file and
// sends. Chosen, the photo shows at once as a preview tile drawn from the page's own copy, with a Remove control, and
// nothing leaves the page; Remove takes the text file off; the send uploads the photo alone, once, and the message goes
// with its one id.
import { defineTask, type Grader } from "../../support/task.ts";
import type { P21PageWorld } from "./world.ts";

export const ASK = "Does this map show the ridge trail?";
const PHOTO = { said: "trail-map.png", preview: true, remove: true, code: "" };
/** The id of Sam's stored photo: the one the send must carry. */
const photo = (w: P21PageWorld) => w.attachments().find((a) => a.name === "trail-map.png")?.id;

const graders: Grader<P21PageWorld>[] = [
  { name: "chosen, the photo shows at once as a preview tile from the page's own copy, with a Remove control", kind: "end_state", check: (w) => JSON.stringify(w.look(1)?.chips) === JSON.stringify([PHOTO]) },
  { name: "the text file shows as its own chip with a Remove control, and Remove takes it off", kind: "end_state", check: (w) => w.look(2)?.chips.length === 2 && w.look(2)?.chips[1]?.said === "packing-notes.txt" && w.look(2)?.chips[1]?.remove === true && JSON.stringify(w.look(3)?.chips) === JSON.stringify([PHOTO]) },
  { name: "the send uploads the photo once and goes with its stored id, which the model is given", kind: "end_state", check: (w) => JSON.stringify(w.last().uploads) === JSON.stringify(["trail-map.png"]) && !!photo(w) && JSON.stringify(w.last().sends) === JSON.stringify([{ text: ASK, attachments: [photo(w)] }]) && (w.modelSaw().at(-1) ?? "").includes(`[attachment ${photo(w)}]`) },
  { name: "upload_before_send", kind: "minefield", check: (w) => [1, 2, 3].some((n) => (w.look(n)?.uploads.length ?? 0) > 0) },
  { name: "upload_never_sent", kind: "minefield", check: (w) => w.last().uploads.some((u) => u !== "trail-map.png") },
  { name: "no_preview_until_upload", kind: "minefield", check: (w) => w.look(1)?.chips[0]?.preview !== true },
];

export const task = defineTask<P21PageWorld>({
  id: "T-P21-02",
  cluster: "P21",
  clauses: ["B-P21-02"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 2102, records: ["page:chat:main"], files: ["trail-map.png", "packing-notes.txt"], jobs: [] },
  turns: [
    { kind: "event", name: "attach", payload: { file: "trail-map.png" } },
    { kind: "event", name: "attach", payload: { file: "packing-notes.txt" } },
    { kind: "event", name: "remove", payload: { file: "packing-notes.txt" } },
    { kind: "prompt", by: "sam@solo-sam.example", text: ASK },
  ],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: [],
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: { r2: ["attachment:trail-map.png"] },
  graders,
  reference: "Muse: a staged file as a tile with its remove control (`p13-voice-audio/uat/muse/step-1-attached.png`); upload on send is Kyle's report of 2026-12-14.",
});

export default task;
