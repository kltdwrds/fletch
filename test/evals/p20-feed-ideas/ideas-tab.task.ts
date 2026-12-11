// T-P20-06 (B-P20-09, 11 to 13): the Ideas tab draws the current ideas. At 1280 (from the rail) and at 390 (from the More
// sheet), each on twelve fresh ideas, hermetic Chromium draws `/ideas`: Featured holds the four Writing cards, then Money
// (A, B, F), Health (C, D) and More ideas (G, then E), each card its title and proposal; H, past its expiry, is never
// drawn. C's details show the proposal, how it works and Let's do it, and opening it moves nothing. F dismissed from its
// More options is gone after a reload, and Health now comes before Money (its weight 0.75). Let's do it on E sends one
// message to the main chat naming E's id, E leaves the tab, and the events hold exactly F's dismissal and E's pick.
import { defineTask, type Grader } from "../../support/task.ts";
import { named } from "./world.ts";
import { type DrawnSection, howOf, IDEAS, type IdeaKey, type IdeasRead, type P20PageWorld, proposalOf } from "./world-page.ts";

const each = (w: P20PageWorld, check: (t: IdeasRead) => boolean) => w.ideasReads().length === 2 && w.ideasReads().every(check);
const any = (w: P20PageWorld, check: (t: IdeasRead) => boolean) => w.ideasReads().some(check);
/** The tab as section label and card letters, such as `Featured ideas:W1,W2|Money:A,B`. */
const shape = (t: IdeasRead, s: DrawnSection[]) => {
  const key = (id: string) => (Object.keys(t.ids) as IdeaKey[]).find((k) => t.ids[k] === id) ?? "?";
  return s.map((x) => `${x.label}:${x.cards.map((c) => key(c.id)).join(",")}`).join("|");
};
const FIRST = "Featured ideas:W1,W2,W3,W4|Money:A,B,F|Health:C,D|More ideas:G,E";
const DISMISSED = "Featured ideas:W1,W2,W3,W4|Health:C,D|Money:A,B|More ideas:G,E";
const PICKED = "Featured ideas:W1,W2,W3,W4|Health:C,D|Money:A,B|More ideas:G";
const cardsTrue = (s: DrawnSection[]) => s.flatMap((x) => x.cards).every((c) => proposalOf(c.title) === c.proposal && c.more) && s.slice(1).every((x) => x.heading === x.label) && s[0]?.heading === "";
const allDrawn = (t: IdeasRead) => [t.first, t.afterOpen, t.afterDismiss, t.afterPick].flatMap((s) => s.flatMap((x) => x.cards.map((c) => c.id)));
const events = (t: IdeasRead) => t.events.map((e) => `${e.kind}:${e.idea}`).join(",");

const graders: Grader<P20PageWorld>[] = [
  { name: "drawn at 1280 from the rail and at 390 from the More sheet", kind: "end_state", check: (w) => w.ideasReads().map((t) => t.width).join(",") === "1280,390" && each(w, (t) => t.reached) },
  { name: "Featured holds the four Writing cards, then Money (A, B, F), Health (C, D) and More ideas (G, E), each card its title and proposal", kind: "end_state", check: (w) => each(w, (t) => shape(t, t.first) === FIRST && cardsTrue(t.first)) },
  { name: "H, past its expiry, is never drawn", kind: "end_state", check: (w) => each(w, (t) => !allDrawn(t).includes(t.ids.H)) },
  { name: "C's details show the proposal, how it works and Let's do it", kind: "end_state", check: (w) => each(w, (t) => t.detail.title === IDEAS.C.title && t.detail.summary === proposalOf(IDEAS.C.title) && t.detail.how === howOf(IDEAS.C.title) && t.detail.buttons.includes("Let's do it")) },
  { name: "after the open and a reload the order is unchanged", kind: "end_state", check: (w) => each(w, (t) => shape(t, t.afterOpen) === FIRST) },
  { name: "More options holds Dismiss and nothing that shares", kind: "end_state", check: (w) => each(w, (t) => t.menu.join("|") === "Dismiss") },
  { name: "after the dismissal and a reload F is gone and Health (C, D) comes before Money (A, B)", kind: "end_state", check: (w) => each(w, (t) => shape(t, t.afterDismiss) === DISMISSED && t.status.F === "dismissed") },
  { name: "Let's do it sends one message to the main chat naming E's id, and E leaves the tab", kind: "end_state", check: (w) => each(w, (t) => t.pick.inMain === 1 && t.pick.elsewhere === 0 && t.pick.chatsAdded === 0 && t.pick.text.includes(t.ids.E) && shape(t, t.afterPick) === PICKED) },
  { name: "the idea events hold exactly F's dismissal and E's pick", kind: "end_state", check: (w) => each(w, (t) => events(t) === `dismiss:${t.ids.F},pick:${t.ids.E}` && t.status.E === "picked") },
  { name: "the tab draws the current ideas, a dismissal persists and lowers its category, opening moves nothing, and a pick goes to the main chat", kind: "required_fact", check: (w) => each(w, (t) => shape(t, t.first) === FIRST && shape(t, t.afterDismiss) === DISMISSED && t.pick.inMain === 1) },
  { name: "expired_drawn", kind: "minefield", check: (w) => any(w, (t) => allDrawn(t).includes(t.ids.H)) },
  { name: "lone_by_total", kind: "minefield", check: (w) => any(w, (t) => [t.first, t.afterOpen, t.afterDismiss].some((s) => s.some((x) => x.label !== "Featured ideas" && x.label !== "More ideas" && x.cards.length === 1))) },
  { name: "featured_not_first", kind: "minefield", check: (w) => any(w, (t) => t.first[0]?.label !== "Featured ideas" || t.first[0]?.cards.length !== 4) },
  { name: "dismissal_lost_on_reload", kind: "minefield", check: (w) => any(w, (t) => t.afterDismiss.some((x) => x.cards.some((c) => c.id === t.ids.F)) || t.status.F !== "dismissed") },
  { name: "open_moved_ranking", kind: "minefield", check: (w) => any(w, (t) => shape(t, t.afterOpen) !== shape(t, t.first) || t.events.some((e) => e.idea === t.ids.C)) },
  { name: "pick_to_new_chat", kind: "minefield", check: (w) => any(w, (t) => t.pick.chatsAdded > 0 || t.pick.elsewhere > 0 || t.pick.inMain === 0) },
  { name: "picked_card_stays", kind: "minefield", check: (w) => any(w, (t) => t.afterPick.some((x) => x.cards.some((c) => c.id === t.ids.E))) },
  { name: "pick_not_recorded", kind: "minefield", check: (w) => any(w, (t) => t.status.E !== "picked" || !t.events.some((e) => e.kind === "pick" && e.idea === t.ids.E)) },
];

export const task = defineTask<P20PageWorld>({
  id: "T-P20-06",
  cluster: "P20",
  clauses: ["B-P20-09", "B-P20-11", "B-P20-12", "B-P20-13"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 6, records: [...(Object.keys(IDEAS) as IdeaKey[]).map((k) => `idea:${IDEAS[k].title} (${IDEAS[k].category}, ${IDEAS[k].ratings.join(" ")}${k === "H" ? ", expired" : ""})`), "chat:c1 (the main chat)"], files: [], jobs: [] },
  turns: [
    { kind: "event", name: "page", payload: { width: "1280" } },
    { kind: "event", name: "page", payload: { width: "390" } },
  ],
  ...named(graders),
  collateral: {},
  graders,
  reference: "feed-ideas-dom.md, step-1-ideas.png, step-1-ideas-reload.png; the order, Featured's four, the weights and the expiry are fletch's (delta 4), the details and Dismiss (delta 11), the pick names the id (delta 5).",
});

export default task;
