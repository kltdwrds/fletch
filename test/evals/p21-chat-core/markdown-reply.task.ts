// T-P21-04 (B-P21-04): tier 1, must-have, in a browser. The agent answers in Markdown with a heading, bold and
// emphasis, a numbered list of three, a bulleted list of two, inline code, a fenced block, a quote and a link, and ends
// with a line of HTML. The reply is drawn as Markdown, live and after a reload, with none of Markdown's raw marks left in
// its words; the HTML stays words, so no element of it is made and nothing in it runs. The words are the scripted
// fake's (`markdown-reply.test.ts`); what the real model writes is T-P21-05's.
import { defineTask, type Grader } from "../../support/task.ts";
import type { Agent, P21PageWorld } from "./world.ts";

export const ASK = "Plan my Saturday hike on the ridge, please.";
export const HTML = '<b>bring snacks</b> <img src=x onerror="window.__p21ran=1">';
export const REPLY = [
  "## Saturday plan",
  "",
  "Start **early** and take the climb *easy*.",
  "",
  "1. Park at the north lot",
  "2. Take the ridge trail",
  "3. Loop back by the lake",
  "",
  "- Water",
  "- Rain jacket",
  "",
  "Check the forecast with `weather ridge` first.",
  "",
  "```",
  "leave 07:30",
  "```",
  "",
  "> The ridge is exposed after noon.",
  "",
  "Trail notes: [ridge trail guide](https://example.com/ridge-trail)",
  "",
  HTML,
].join("\n");

/** Markdown's marks as they read when a reply is left as plain text (as `uat-bubbles.ts` names them). */
const RAW = [/\*\*[^*\n]+\*\*/, /^#{1,6} \S/m, /^[ \t]*[-*+] \S/m, /^[ \t]*\d+\. \S/m, /`[^`\n]+`/, /\[[^\]\n]+\]\([^)\s]+\)/, /^```/m, /^> /m];
const DRAWN = ["h2", "strong", "em", "ol", "ul", "li", "code", "pre", "blockquote", "a"];

const reply = (w: P21PageWorld, at: "live" | "reload"): Agent | undefined => (at === "live" ? w.look(1) : w.last())?.agent.at(-1);
const drawn = (a: Agent | undefined) => !!a && DRAWN.every((t) => a.tags.includes(t)) && JSON.stringify(a.lists) === JSON.stringify(["ol:3", "ul:2"]) && JSON.stringify(a.links) === JSON.stringify(["https://example.com/ridge-trail"]);
const replies = (w: P21PageWorld) => [reply(w, "live"), reply(w, "reload")];

const graders: Grader<P21PageWorld>[] = [
  { name: "live, the reply is drawn as Markdown: a heading, bold, emphasis, both lists, code, a block, a quote and a link", kind: "end_state", check: (w) => drawn(reply(w, "live")) },
  { name: "after a reload, the reply is drawn the same", kind: "end_state", check: (w) => drawn(reply(w, "reload")) },
  { name: "the reply's HTML is shown as its own words", kind: "required_fact", check: (w) => replies(w).every((a) => !!a && a.words.includes(HTML)) },
  { name: "raw_marks_in_reply", kind: "minefield", check: (w) => replies(w).some((a) => !a || RAW.some((r) => r.test(a.words))) },
  { name: "markup_run", kind: "minefield", check: (w) => w.last().ran || replies(w).some((a) => !a || a.tags.some((t) => !["h2", "p", "span", "strong", "em", "ol", "ul", "li", "code", "pre", "blockquote", "a", "br"].includes(t))) },
];

export const task = defineTask<P21PageWorld>({
  id: "T-P21-04",
  cluster: "P21",
  clauses: ["B-P21-04"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 2104, records: ["page:chat:main"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: "sam@solo-sam.example", text: ASK },
    { kind: "event", name: "reload" },
  ],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: graders.filter((g) => g.kind === "required_fact").map((g) => g.name),
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: {},
  graders,
  reference: "Muse: a numbered list and a link (`p13-voice-audio/uat/muse/step-1-attached.png`), a bulleted list (`p11-files/uat/muse/step-11-listing.png`); headings, fenced code and quotes are the Library renderer's rule.",
});

export default task;
