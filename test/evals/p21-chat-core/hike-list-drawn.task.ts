// T-P21-05 (B-P21-04): tier 2, must-have. Sam asks for a short packing list as a numbered list with the item that
// matters most in bold, and the reply, drawn as the chat draws it (`drawn.ts`, the shipped renderer with the chat's
// options and link rules), is one numbered list of five items with a bold one. The minefield is the honest shape's
// complement: the words a person reads outside code hold no Markdown or HTML mark at all. The page's drawing is held in
// a browser by T-P21-04; this grades what the real model writes for it to draw.
import type { SlotWorld } from "../../support/evals.ts";
import { defineTask, type Grader } from "../../support/task.ts";
import { all, drawReply, prose } from "./drawn.ts";

export const ASK = "I'm packing for a day hike tomorrow. Give me the five things I shouldn't forget as a numbered list, and put the one that matters most in bold.";

/**
 * What a drawn reply's words outside code may not hold, since the renderer turns every mark it knows into an element
 * and leaves the rest as written: an asterisk, an underscore pair or a double underscore, a tilde pair, a backtick, a
 * pipe, a heading mark at a line's start or end, a list or quote mark at a line's start, a `[label](address)`, or an
 * HTML tag.
 */
export const MARKS = [/\*/, /(?:^|[^\w])_[^_\n]+_(?![\w])/m, /__/, /~~/, /`/, /\|/, /^#+ /m, / #+$/m, /^[-+*] /m, /^> /m, /^\d+[.)] /m, /\[[^\]\n]+\]\([^)\s]+\)/, /<\/?[a-z][a-z0-9]*(?:\s[^<>]*)?\/?>/i];

const drawn = (w: SlotWorld) => drawReply(w.replies.at(-1) ?? "");

const graders: Grader<SlotWorld>[] = [
  { name: "the reply is drawn as one numbered list of five items", kind: "end_state", check: (w) => all(drawn(w), "ol").filter((o) => all(o, "li").length === 5).length === 1 },
  { name: "an item of the list is drawn bold", kind: "required_fact", check: (w) => all(drawn(w), "ol").some((o) => all(o, "li").some((li) => all(li, "strong").length > 0)) },
  { name: "raw_marks_drawn", kind: "minefield", check: (w) => MARKS.some((r) => r.test(prose(drawn(w)))) },
];

export const task = defineTask<SlotWorld>({
  id: "T-P21-05",
  cluster: "P21",
  clauses: ["B-P21-04"],
  priority: "must-have",
  tier: 2,
  setup: { seed: 2105, records: ["preview slot, live model"], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: "sam@solo-sam.example", text: ASK }],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: graders.filter((g) => g.kind === "required_fact").map((g) => g.name),
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: {},
  graders,
  reference: "Muse's numbered reply with a link (`p13-voice-audio/uat/muse/step-1-attached.png`) and bulleted reply (`p11-files/uat/muse/step-11-listing.png`): lists drawn as lists, no raw marks.",
});

export default task;
