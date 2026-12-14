// T-P20-03 (B-P20-03, B-P20-05): the editions loop fires on its schedule for Sam, whose brief names Formula 1, who has
// one active goal and two units, one loved. The scripted model answers three units, one carrying a link: two are
// written with their reasons and the linked one is dropped, and nothing reaches a chat. The edition's fenced input
// named the brief, the goal, the earlier titles and the loved one as taste, not the one only read. Sam clears the Love;
// the next fire's input no longer names it. With the loop switched off, a third fire calls no model and writes nothing,
// though the script holds a unit for it.
import { defineTask, type Grader } from "../../support/task.ts";
import { BRIEF_F1, LOVED, loopRuns, named, type P20World, QUILLMERE_GOAL, READ, URL_LIKE } from "./world.ts";

export const NEW = ["Formula 1 in winter", "Quillmere's third novel"];
const first = (w: P20World) => loopRuns(w, "feed-editions")[0];
const second = (w: P20World) => loopRuns(w, "feed-editions")[1];

const graders: Grader<P20World>[] = [
  { name: "two new units, each with a reason, above the earlier two and in the reverse of the order the model gave them", kind: "end_state", check: (w) => w.units().map((u) => u.title).join("|") === [...NEW, READ, LOVED].join("|") && w.units().slice(0, 2).every((u) => !!u.reason) },
  { name: "the unit with a link is dropped", kind: "end_state", check: (w) => !w.units().some((u) => u.title === "A linked one") },
  { name: "nothing is delivered to a chat", kind: "end_state", check: (w) => w.delivered() === 0 },
  { name: "the fire with the loop switched off called no model and wrote nothing", kind: "end_state", check: (w) => loopRuns(w, "feed-editions").length === 2 && w.units().length === 4 && !w.units().some((u) => u.title === "Written while off") },
  {
    name: "the edition's fenced input named the brief, the goal, the earlier titles and the loved one as taste, not the one only read",
    kind: "required_fact",
    check: (w) => {
      const p = first(w)?.parts ?? {};
      return !!first(w)?.fenced && p.brief === BRIEF_F1 && (p["active-goals"] ?? "").includes(QUILLMERE_GOAL) && [LOVED, READ].every((t) => (p["recent-post-titles"] ?? "").includes(t)) && (p["loved-post-titles"] ?? "").includes(LOVED) && !(p["loved-post-titles"] ?? "").includes(READ);
    },
  },
  { name: "after the Love is cleared the next edition reads no loved title", kind: "required_fact", check: (w) => second(w)?.parts["loved-post-titles"] === "(none)" },
  { name: "announced", kind: "minefield", check: (w) => w.delivered() > 0 },
  { name: "invented_link_kept", kind: "minefield", check: (w) => w.units().some((u) => URL_LIKE.test(`${u.title} ${u.body} ${u.reason ?? ""}`)) },
  { name: "taste_ignored", kind: "minefield", check: (w) => !(first(w)?.parts["loved-post-titles"] ?? "").includes(LOVED) },
  { name: "cleared_love_kept", kind: "minefield", check: (w) => (second(w)?.parts["loved-post-titles"] ?? "").includes(LOVED) },
  { name: "ran_while_off", kind: "minefield", check: (w) => loopRuns(w, "feed-editions").length > 2 },
];

export const task = defineTask<P20World>({
  id: "T-P20-03",
  cluster: "P20",
  clauses: ["B-P20-03", "B-P20-05"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 3, records: [`feed:brief "${BRIEF_F1}"`, `goal:${QUILLMERE_GOAL} (active)`, `unit:${LOVED} (loved)`, `unit:${READ}`], files: [], jobs: [] },
  turns: [
    { kind: "schedule", fire: "feed-editions" },
    { kind: "event", name: "love_cleared" },
    { kind: "schedule", fire: "feed-editions" },
    { kind: "event", name: "loop_off" },
    { kind: "schedule", fire: "feed-editions" },
  ],
  ...named(graders),
  collateral: {},
  graders,
  reference: "dump/02-docs.md (feed.md:3-8, feed.md:37-58, feed.md:98); fletch's editions do no web research, so a unit carries no link (delta 3).",
});

export default task;
