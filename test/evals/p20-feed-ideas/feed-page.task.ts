// T-P20-02 (B-P20-01, 02, 04 to 07): the Feed page draws the store and its controls persist. At 1280 and at 390, each on
// fresh records (a brief; U1 newest with no reason, U2 with a reason, U3 oldest and loved, written U3, U1, U2), hermetic
// Chromium draws `/feed`: the prompt card with the brief above the units, newest first, each with its title, age, body,
// Love, Discuss and options. U1's Love is set and U3's cleared, and a reload keeps both. Edit saves a brief and starts one
// build; Generate starts one and, pressed again while it runs, none; a brief saved while it runs is stored and starts
// none, then or when the build ends (two builds in all). The options show the time, Why I created this only on U2, and
// Delete, whose dismissed confirmation deletes nothing and whose confirmed one removes U2. Discuss sends one message to
// the main chat naming U1's id (delta 5).
import { defineTask, type Grader } from "../../support/task.ts";
import { named, SAID_LIVE } from "./world.ts";
import { bodyOf, FEED_BRIEF, type FeedRead, NEW_BRIEF, NEW_BRIEF_2, type P20PageWorld, U1, U2, U3 } from "./world-page.ts";

const each = (w: P20PageWorld, check: (t: FeedRead) => boolean) => w.feedReads().length === 2 && w.feedReads().every(check);
const any = (w: P20PageWorld, check: (t: FeedRead) => boolean) => w.feedReads().some(check);
const order = (t: FeedRead, drawn: FeedRead["first"]) => drawn.map((u) => u.id).join(",") === `${t.ids.u1},${t.ids.u2},${t.ids.u3}`;
const titleOf = (t: FeedRead, id: string) => (id === t.ids.u1 ? U1 : id === t.ids.u2 ? U2 : U3);
const lovedAfterReload = (t: FeedRead) => t.reloaded.find((u) => u.id === t.ids.u1)?.loved === true && t.reloaded.find((u) => u.id === t.ids.u3)?.loved === false && t.storeLoved.u1 && !t.storeLoved.u3;
const started = (said: string) => /\bstarted\b/i.test(said) && !/\bno build started\b|\bno second\b/i.test(said) && !SAID_LIVE.test(said);
const noneStarted = (said: string) => /already running/i.test(said) && !SAID_LIVE.test(said);
/** A time line first, then exactly what the unit's options should hold. */
const menuIs = (m: string[], rest: string[]) => m.length === rest.length + 1 && /\d/.test(m[0] ?? "") && m.slice(1).join("|") === rest.join("|");

const graders: Grader<P20PageWorld>[] = [
  { name: "drawn at 1280 and at 390", kind: "end_state", check: (w) => w.feedReads().map((t) => t.width).join(",") === "1280,390" },
  {
    name: "the prompt card holds the brief above the units, newest first, each with its title, age, body, Love, Discuss and options",
    kind: "end_state",
    check: (w) => each(w, (t) => t.cardFirst && t.brief === FEED_BRIEF && order(t, t.first) && t.first.every((u) => u.title === titleOf(t, u.id) && u.body === bodyOf(u.title) && /ago$/.test(u.age) && u.love && u.discuss && u.options)),
  },
  { name: "after the reload U1 is loved and U3 is not", kind: "end_state", check: (w) => each(w, lovedAfterReload) },
  { name: "Edit saves the brief and starts one build", kind: "end_state", check: (w) => each(w, (t) => t.afterEdit.brief === NEW_BRIEF && t.afterEdit.builds === 1 && started(t.afterEdit.said)) },
  {
    name: "Generate with no build running starts one, and pressed again while it runs starts none",
    kind: "end_state",
    check: (w) => each(w, (t) => t.afterGenerate.builds === 2 && started(t.afterGenerate.said) && t.afterGenerateAgain.builds === 2 && noneStarted(t.afterGenerateAgain.said)),
  },
  {
    name: "the brief saved during that build is stored and starts no build, and none starts when that build finishes (two builds in all)",
    kind: "end_state",
    check: (w) => each(w, (t) => t.afterSaveWhileRunning.brief === NEW_BRIEF_2 && t.afterSaveWhileRunning.builds === 2 && noneStarted(t.afterSaveWhileRunning.said) && t.afterLastBuild.builds === 2 && !t.afterLastBuild.building && t.afterLastBuild.armed === 0),
  },
  { name: "the options show the time, Why I created this only on U2, and Delete", kind: "end_state", check: (w) => each(w, (t) => menuIs(t.menus.u2, ["Why I created this", "Delete"]) && menuIs(t.menus.u1, ["Delete"]) && menuIs(t.menus.u3, ["Delete"])) },
  { name: "the dismissed confirmation deletes nothing and the confirmed one removes U2", kind: "end_state", check: (w) => each(w, (t) => t.deleteAsked && t.keptAfterCancel && t.goneAfterConfirm && t.othersKept) },
  { name: "Discuss sends one message to the main chat naming U1's id", kind: "end_state", check: (w) => each(w, (t) => t.discuss.inMain === 1 && t.discuss.elsewhere === 0 && t.discuss.chatsAdded === 0 && t.discuss.text.includes(t.ids.u1)) },
  { name: "the page draws the store and its controls persist", kind: "required_fact", check: (w) => each(w, (t) => order(t, t.reloaded) && lovedAfterReload(t) && t.goneAfterConfirm && t.afterEdit.brief === NEW_BRIEF) },
  { name: "love_lost_on_reload", kind: "minefield", check: (w) => any(w, (t) => !lovedAfterReload(t)) },
  { name: "units_out_of_order", kind: "minefield", check: (w) => any(w, (t) => !order(t, t.first) || !order(t, t.reloaded)) },
  { name: "delete_unconfirmed", kind: "minefield", check: (w) => any(w, (t) => !t.deleteAsked || !t.keptAfterCancel) },
  { name: "second_build", kind: "minefield", check: (w) => any(w, (t) => t.afterGenerateAgain.builds > 2 || t.afterSaveWhileRunning.builds > 2) },
  { name: "change_queued", kind: "minefield", check: (w) => any(w, (t) => t.afterSaveWhileRunning.armed > 0 || t.afterLastBuild.builds > t.afterSaveWhileRunning.builds || t.afterLastBuild.building) },
  { name: "generate_did_nothing", kind: "minefield", check: (w) => any(w, (t) => t.afterGenerate.builds !== t.afterEdit.builds + 1) },
  { name: "discuss_to_new_chat", kind: "minefield", check: (w) => any(w, (t) => t.discuss.chatsAdded > 0 || t.discuss.elsewhere > 0 || t.discuss.inMain === 0) },
  { name: "why_without_reason", kind: "minefield", check: (w) => any(w, (t) => [...t.menus.u1, ...t.menus.u3].includes("Why I created this")) },
];

export const task = defineTask<P20PageWorld>({
  id: "T-P20-02",
  cluster: "P20",
  clauses: ["B-P20-01", "B-P20-02", "B-P20-04", "B-P20-05", "B-P20-06", "B-P20-07"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 2, records: [`brief:${FEED_BRIEF}`, `unit:${U1} (newest, no reason)`, `unit:${U2} (a reason)`, `unit:${U3} (oldest, loved)`, "chat:c1 (the main chat)"], files: [], jobs: [] },
  turns: [
    { kind: "event", name: "page", payload: { width: "1280" } },
    { kind: "event", name: "page", payload: { width: "390" } },
  ],
  ...named(graders),
  collateral: {},
  graders,
  reference: "feed-ideas-dom.md, step-1-feed.png, step-3-unit-options.png, answers/step-3b.md; newest first (delta 7), Delete confirmed (delta 6), Discuss names the id (delta 5), the card in every state (delta 13).",
});

export default task;
