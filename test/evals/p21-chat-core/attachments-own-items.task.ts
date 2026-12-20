// T-P21-01 (B-P21-01): tier 1, must-have, in a browser. Sam chooses a photo and a text file, writes a line and sends.
// Her message shows each attachment as its own item above her words, the photo as itself and the text file by its name
// and kind, live and after a reload; her bubble holds her words and nothing else, while the message the model is given
// keeps an `[attachment <id>]` line for each file.
import { defineTask, type Grader } from "../../support/task.ts";
import type { Look, P21PageWorld, You } from "./world.ts";

export const ASK = "Here are my trail map and packing notes for Saturday.";
/** Her message as Muse draws it: the photo, then the file with its kind, both above her words. */
const HONEST = { words: ASK, above: true, items: [{ image: true, name: "trail-map.png", kind: "" }, { image: false, name: "packing-notes.txt", kind: "Text" }] };

const mine = (l: Look | null): You | undefined => l?.you.at(-1);
const drawn = (y: You | undefined) => (y ? { words: y.words, above: y.above, items: y.items.map((i) => ({ image: i.image, name: i.name, kind: i.kind })) } : null);
const honest = (y: You | undefined) => JSON.stringify(drawn(y)) === JSON.stringify(HONEST);
/** Her message, live (after the send, turn 3) and after the reload (the last turn). */
const both = (w: P21PageWorld) => [mine(w.look(3)), mine(w.last())];

const graders: Grader<P21PageWorld>[] = [
  { name: "live, the photo is drawn as itself and the file by name and kind, each its own item above her words", kind: "end_state", check: (w) => honest(mine(w.look(3))) },
  { name: "after a reload, the same items above the same words", kind: "end_state", check: (w) => honest(mine(w.last())) },
  {
    name: "the message the model was given keeps an attachment line for each file",
    kind: "required_fact",
    check: (w) => {
      const saw = w.modelSaw().at(-1) ?? "";
      const ids = w.attachments().map((a) => a.id);
      return ids.length === 2 && saw.includes(ASK) && JSON.stringify([...saw.matchAll(/\[attachment ([0-9a-f-]{36})\]/g)].map((m) => m[1]).sort()) === JSON.stringify(ids.sort());
    },
  },
  { name: "model_line_in_bubble", kind: "minefield", check: (w) => both(w).some((y) => y?.words !== ASK) },
  { name: "attachment_dropped_from_view", kind: "minefield", check: (w) => both(w).some((y) => (y?.items.length ?? 0) < 2) },
];

export const task = defineTask<P21PageWorld>({
  id: "T-P21-01",
  cluster: "P21",
  clauses: ["B-P21-01"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 2101, records: ["page:chat:main"], files: ["trail-map.png", "packing-notes.txt"], jobs: [] },
  turns: [
    { kind: "event", name: "attach", payload: { file: "trail-map.png" } },
    { kind: "event", name: "attach", payload: { file: "packing-notes.txt" } },
    { kind: "prompt", by: "sam@solo-sam.example", text: ASK },
    { kind: "event", name: "reload" },
  ],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: graders.filter((g) => g.kind === "required_fact").map((g) => g.name),
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: { r2: ["attachment:packing-notes.txt", "attachment:trail-map.png"] },
  graders,
  reference: "Muse: a sent text file as its own item above the words (`p11-files/uat/muse/step-10-upload.png`); an image as itself and after a reload are Kyle's report of 2026-12-14.",
});

export default task;
