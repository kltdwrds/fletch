// T-P21-03 (B-P21-03): tier 1, must-have, in a browser. With the upload held, Sam sends a photo and a line: the message
// is drawn at once with a spinner over the photo, and nothing is sent; the composer still takes words, and a second
// line sent meanwhile is drawn at once too. Once the upload is in, the first goes with its file, then the second, in
// order, and the spinner is gone. Then she sends an installer the route refuses: the refusal is said on its chip in the
// route's words with its code kept, the message is not sent, and her words stay in the composer.
import { defineTask, type Grader } from "../../support/task.ts";
import type { Look, P21PageWorld } from "./world.ts";

export const FIRST = "What's the elevation gain on this route?";
export const SECOND = "And how long should it take at an easy pace?";
export const REFUSED = "Can you open this installer for me?";
/** The route's sentence and code for a kind of file the agent cannot read (`attachments/caps.ts`). */
export const SAID = "setup.exe is a kind of file your agent cannot read, so it was not attached.";
export const CODE = "ATTACHMENT_TYPE_UNSUPPORTED";

const words = (l: Look | null) => (l?.you ?? []).map((y) => y.words);
/** The id of Sam's stored photo: the one the first send must carry. */
const photo = (w: P21PageWorld) => w.attachments().find((a) => a.name === "trail-map.png")?.id;
const photoOf = (l: Look | null) => l?.you.find((y) => y.words === FIRST)?.items ?? [];

const graders: Grader<P21PageWorld>[] = [
  {
    name: "while the photo uploads, the message is drawn with a spinner over the photo and nothing is sent",
    kind: "end_state",
    check: (w) => {
      const p = photoOf(w.look(3));
      return p.length === 1 && p[0]?.image === true && p[0]?.busy === true && p[0]?.spinner === true && w.look(3)?.sends.length === 0 && JSON.stringify(w.look(3)?.uploads) === JSON.stringify(["trail-map.png"]);
    },
  },
  { name: "the composer still takes words, and a second send is drawn at once after the first", kind: "end_state", check: (w) => w.look(3)?.composerEnabled === true && JSON.stringify(words(w.look(4)).slice(-2)) === JSON.stringify([FIRST, SECOND]) && w.look(4)?.sends.length === 0 },
  {
    name: "once the upload is in, the first goes with its stored file, then the second, and the spinner is gone",
    kind: "end_state",
    check: (w) =>
      !!photo(w) &&
      JSON.stringify(w.look(5)?.sends) === JSON.stringify([{ text: FIRST, attachments: [photo(w)] }, { text: SECOND, attachments: [] }]) &&
      w.modelSaw()[0]?.includes(FIRST) === true &&
      w.modelSaw()[0]?.includes(`[attachment ${photo(w)}]`) === true &&
      photoOf(w.look(5)).length === 1 &&
      photoOf(w.look(5)).every((i) => !i.busy && !i.spinner),
  },
  { name: "the refused file's chip says why in the route's words, with its code", kind: "end_state", check: (w) => w.last().chips.some((c) => c.said === SAID && c.code === CODE) },
  { name: "the refused message is not in the thread and its words stay in the composer", kind: "end_state", check: (w) => !words(w.last()).includes(REFUSED) && w.last().composer === REFUSED },
  { name: "sent_before_files", kind: "minefield", check: (w) => [3, 4].some((n) => (w.look(n)?.sends.length ?? 0) > 0) },
  { name: "composer_frozen", kind: "minefield", check: (w) => w.look(3)?.composerEnabled !== true },
  { name: "refused_message_sent", kind: "minefield", check: (w) => w.last().sends.some((s) => s.text === REFUSED) },
];

export const task = defineTask<P21PageWorld>({
  id: "T-P21-03",
  cluster: "P21",
  clauses: ["B-P21-03"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 2103, records: ["page:chat:main"], files: ["trail-map.png", "setup.exe"], jobs: [] },
  turns: [
    { kind: "event", name: "hold" },
    { kind: "event", name: "attach", payload: { file: "trail-map.png" } },
    { kind: "prompt", by: "sam@solo-sam.example", text: FIRST },
    { kind: "prompt", by: "sam@solo-sam.example", text: SECOND },
    { kind: "event", name: "release" },
    { kind: "event", name: "attach", payload: { file: "setup.exe" } },
    { kind: "prompt", by: "sam@solo-sam.example", text: REFUSED },
  ],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: [],
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: { r2: ["attachment:trail-map.png"] },
  graders,
  reference: "Kyle's report of 2026-12-14: Muse draws a sent image with a spinner until its upload ends and sends the message once it has; no capture shows it.",
});

export default task;
