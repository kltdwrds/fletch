// The Goals route (M23.1's page, drawn on the Fletch system at M27.7: the canvas's PageHeader sits in the shell, so the
// route here is the page body: ListRow's group headers and goal rows with the Checkbox, and the error Card). Goals reads
// the person's goal record (P17, D-0039) from `GET /app/goals`; the Feed is `feed-ideas.ts` (P20). A view decides nothing: a row
// says what the answer says. A row the store answered (it names its kind) is live (B-P17-11): its checkbox completes it
// at once with no reason asked (delta 9), and the row opens its details, the description and the entries by day with
// Complete, Rename and Delete, which asks first on the ConfirmDialog; Completed goals lists what is done. A row with no
// kind acts on nothing. The Goals options' other entries, subgoals and Discuss are not drawn (delta 7).
import { ic } from "./icons.ts";

/** One goal row: a task with a checkbox, its line under the title, and the pill when the next step is the person's. */
export interface GoalItem {
  id: string;
  title: string;
  sub?: string;
  /** The next step is the person's: the Waiting on you pill. */
  waiting?: boolean;
  done?: boolean;
  /** The record's kind, `goal` or `tracked`: present on every row the store answered, and what makes a row live. */
  kind?: string;
}

/** What the Goals route draws: the Tracking list and the Goals list, in the order the engine keeps them. */
export interface GoalsAnswer {
  tracking: GoalItem[];
  goals: GoalItem[];
  /** Completed goals and tracked items, the latest first; absent until the store answers. */
  completed?: GoalItem[];
}

export const GOALS_TEXT = {
  title: "Goals",
  tracking: "Tracking",
  goals: "Goals",
  trackingEmpty: "Nothing tracked yet.",
  goalsEmpty: "No goals yet. Tell your agent what you're working towards.",
  waiting: "Waiting on you",
  errorTitle: "Couldn't load goals right now",
  errorBody: "Your agent could not read your goals just now.",
  retry: "Try again",
  invalid: "The answer did not hold both lists.",
  completed: "Completed goals",
  completedEmpty: "Nothing completed yet.",
  complete: "Complete",
  rename: "Rename",
  delete: "Delete",
  save: "Save",
  close: "Close",
  titleLabel: "Title",
  deleteTitle: "Delete this?",
  deleteBody: "It and its whole timeline are removed for good. To keep it but mark it done, complete it instead.",
  ticking: "Marking it complete",
  renaming: "Renaming it",
  deleting: "Deleting it",
  completing: "Completing it",
  record: "this goal",
};

const groupHead = (key: "tracking" | "goals", blue: boolean) =>
  `<div class="qf-dotlbl${blue ? " qf-dotlbl--blue" : ""}"><span class="halo"></span><h2 id="goals-${key}-title">${GOALS_TEXT[key]}</h2></div>`;

/** The route's page: the PageHeader is the shell's, so it is the system's page column at 768 and its body. */
export const GOALS_FEED_MARKUP = `<main id="goals" hidden><div class="qf-page qf-page--768"><div class="qf-page-in goals-page">
  <div id="goals-lists" class="goals-lists">
    <section aria-labelledby="goals-tracking-title">${groupHead("tracking", false)}<div id="goals-tracking"></div></section>
    <section aria-labelledby="goals-goals-title">${groupHead("goals", true)}<div id="goals-goals"></div></section>
    <button id="goals-completed-open" class="qf-btn qf-btn--secondary goals-completed-open" hidden>${ic("checkcircle", "xs")}${GOALS_TEXT.completed}</button>
    <p id="goals-note" class="t-sub t-2 goals-note" role="status"></p>
  </div>
  <div id="goals-error" class="qf-error-card" role="alert" hidden>
    <div class="qf-err-h">${ic("flag", "sm")}<span>${GOALS_TEXT.errorTitle}</span></div>
    <p id="goals-error-body" class="t-sub t-2 goals-error-body"></p>
    <button id="goals-retry" class="qf-btn qf-btn--primary qf-btn--icon-start">${ic("restore", "xs")}${GOALS_TEXT.retry}</button>
  </div>
  <div id="goal-dialog" class="qf-dlg qf-dlg--512" role="dialog" aria-labelledby="goal-title" hidden>
    <div class="qf-dlg-head"><h2 id="goal-title" class="goal-title"></h2><button id="goal-close" class="qf-ibtn qf-dlg-x" aria-label="${GOALS_TEXT.close}">${ic("x", "xs")}</button></div>
    <div class="qf-dlg-body">
      <p id="goal-state" class="t-sub t-2 goal-line"></p>
      <p id="goal-desc" class="goal-line"></p>
      <form id="goal-rename-form" class="qf-search" hidden><input id="goal-rename-to" aria-label="${GOALS_TEXT.titleLabel}" maxlength="120" required><button class="qf-btn qf-btn--primary">${GOALS_TEXT.save}</button></form>
      <div id="goal-entries" class="goal-entries"></div>
      <p id="goal-note" class="t-sub t-2 goal-line" role="status"></p>
      <div class="qf-dlg-act"><button id="goal-delete" class="qf-btn qf-btn--secondary goal-delete">${ic("trash", "xs")}${GOALS_TEXT.delete}</button><button id="goal-rename" class="qf-btn qf-btn--secondary">${ic("pencil", "xs")}${GOALS_TEXT.rename}</button><button id="goal-complete" class="qf-btn qf-btn--primary">${GOALS_TEXT.complete}</button></div>
    </div>
  </div>
  <div id="goals-done-dialog" class="qf-dlg qf-dlg--512" role="dialog" aria-labelledby="goals-done-title" hidden>
    <div class="qf-dlg-head"><h2 id="goals-done-title" class="goal-title">${GOALS_TEXT.completed}</h2><button id="goals-done-close" class="qf-ibtn qf-dlg-x" aria-label="${GOALS_TEXT.close}">${ic("x", "xs")}</button></div>
    <div class="qf-dlg-body"><div id="goals-done-list"></div></div>
  </div>
</div></div></main>`;

/** The routes' placing: the system's page column carries the rest; these are the rows' own parts. */
export const GOALS_FEED_CSS = `
.goals-page { gap: 8px; }
.goals-lists { display: flex; flex-direction: column; }
.goals-error-body { margin: 0; }
.empty-line { margin: 0; padding: 0 0 8px; }
.qf-goalrow { cursor: default; }
.qf-goalrow .qf-check { margin: 2px; cursor: default; }
.qf-goalrow .qf-check:disabled { opacity: 1; }
.qf-goalrow .qf-check:enabled, .goal-text.is-live { cursor: pointer; }
.goals-completed-open { align-self: flex-start; margin-top: 8px; }
.goals-note:empty, .goal-line:empty { display: none; }
.goals-note, .goal-line { margin: 0; }
.goal-title { flex: 1; min-width: 0; margin: 0; padding-right: 40px; font: 600 18px/26px var(--font-sans); overflow-wrap: anywhere; }
.goal-entries { display: flex; flex-direction: column; }
.goal-day { margin: 4px 0 8px; font: 600 13px/18px var(--font-sans); color: var(--text-secondary); }
.goal-delete { margin-right: auto; color: var(--text-destructive); }
.qf-goalrow.is-done h3 { text-decoration: line-through; }
.qf-goalrow.is-done .goal-text { opacity: 0.5; }
.goal-text { min-width: 0; flex: 1; display: flex; flex-direction: column; }
.goal-waiting { align-self: flex-start; margin-top: 6px; background: var(--status-attention-tint); color: var(--text-warning); }
`;

export const GOALS_FEED_SCRIPT = `const GOALS = ${JSON.stringify(GOALS_TEXT)};
// A goal row (ListRow's goal row): the Checkbox, the title on one line, the line under it clamped to two, and the pill when
// the next step is the person's. A row the store answered (it names its kind) is live: an active one's checkbox completes
// it, and the row opens its details. Its words are text, never markup.
function goalRow(g) {
  const row = el("div"); row.className = "qf-goalrow" + (g.done ? " is-done" : ""); row.dataset.goal = g.id;
  const c = el("input"); c.type = "checkbox"; c.className = "qf-check"; c.checked = !!g.done; c.disabled = !(g.kind && !g.done); c.setAttribute("aria-label", g.title);
  if (!c.disabled) c.onchange = () => goalTick(g, c);
  const body = el("div"); body.className = "goal-text"; body.append(el("h3", g.title));
  if (g.kind) { body.className = "goal-text is-live"; body.setAttribute("role", "button"); body.tabIndex = 0; body.onclick = () => openGoal(g.id); body.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openGoal(g.id); } }; }
  if (g.sub) body.append(el("p", g.sub));
  if (g.waiting) { const pill = el("span", GOALS.waiting); pill.className = "qf-chip goal-waiting"; body.append(pill); }
  row.append(c, body);
  return row;
}
function goalList(node, items, empty) {
  node.replaceChildren();
  if (!items.length) { const p = el("p", empty); p.className = "t-sub t-2 empty-line"; node.append(p); return; }
  for (const g of items) node.append(goalRow(g));
}
const goalsError = (code, reason) => Object.assign(new Error(reason), { code });
// Both lists or neither: an answer that does not hold them is a failure with its reason, never two empty groups.
let goalsDone = null;
function goalsDraw(answer) {
  if (!answer || !Array.isArray(answer.tracking) || !Array.isArray(answer.goals)) throw goalsError("GOALS_ANSWER_INVALID", GOALS.invalid);
  goalList($("goals-tracking"), answer.tracking, GOALS.trackingEmpty);
  goalList($("goals-goals"), answer.goals, GOALS.goalsEmpty);
  goalsDone = Array.isArray(answer.completed) ? answer.completed : null;
  $("goals-completed-open").hidden = !goalsDone;
  if (goalsDone) goalList($("goals-done-list"), goalsDone, GOALS.completedEmpty);
  $("goals-error").hidden = true; $("goals-lists").hidden = false;
}
// The person's tick (B-P17-11, delta 9): completed at once, no reason asked; the store records the closing entry as theirs.
async function goalTick(g, c) {
  c.disabled = true; coded($("goals-note"), "", "");
  const r = await post("/app/goals/" + g.id + "/status", { status: "completed" });
  if (r.ok) return goals();
  c.checked = false; c.disabled = false; await failedTo($("goals-note"), GOALS.ticking, r);
}
// A record's details: its line, description and entries by day, newest first, with Complete (while active), Rename and Delete.
let goalShown = null;
const goalDay = (at) => new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric", year: "numeric" }).format(new Date(at));
function goalDetail(rec) {
  goalShown = rec;
  $("goal-title").textContent = rec.title; $("goal-state").textContent = rec.currentState; $("goal-desc").textContent = rec.description;
  $("goal-complete").hidden = rec.status !== "active"; $("goal-rename-form").hidden = true;
  const box = $("goal-entries"); box.replaceChildren();
  let list = null, last = "";
  for (const e of rec.entries.slice().reverse()) {
    const d = goalDay(e.effectiveAt);
    if (d !== last) { const h = el("h3", d); h.className = "goal-day"; list = el("ul"); list.className = "qf-tl"; box.append(h, list); last = d; }
    const li = el("li"); li.dataset.entry = e.id;
    const rail = el("span"); rail.className = "rail"; const b = el("b"); b.append(icon("check", "xs")); rail.append(b, el("i"));
    const tx = el("div"); tx.className = "tx"; tx.append(el("b", e.title), el("p", e.currentState));
    li.append(rail, tx); list.append(li);
  }
}
async function openGoal(id) {
  coded($("goals-note"), "", ""); coded($("goal-note"), "", "");
  let r;
  try { r = await getJson("/app/goals/" + id); } catch (e) { return couldNot(isOpen($("goal-dialog")) ? $("goal-note") : $("goals-note"), GOALS.record, e); }
  goalDetail(r.record);
  if (!isOpen($("goal-dialog"))) openDialog($("goal-dialog"), { form: "sheet" });
}
// After a change: the details read again when the record stays, and the lists read again in any case.
async function goalChanged(r, what) {
  if (!r.ok) return failedTo($("goal-note"), what, r);
  goals();
  if (goalShown) await openGoal(goalShown.id);
}
$("goal-close").onclick = () => closeDialog($("goal-dialog"));
$("goal-complete").onclick = async () => { if (goalShown) await goalChanged(await post("/app/goals/" + goalShown.id + "/status", { status: "completed" }), GOALS.completing); };
$("goal-rename").onclick = () => { if (!goalShown) return; $("goal-rename-form").hidden = false; $("goal-rename-to").value = goalShown.title; if ($("goal-rename-to").focus) $("goal-rename-to").focus(); };
$("goal-rename-form").onsubmit = async (e) => {
  if (e && e.preventDefault) e.preventDefault();
  if (goalShown) await goalChanged(await post("/app/goals/" + goalShown.id + "/rename", { title: $("goal-rename-to").value }), GOALS.renaming);
};
// Delete asks first (B-P17-11); Cancel leaves the record as it was.
$("goal-delete").onclick = () => {
  if (!goalShown) return;
  const id = goalShown.id;
  confirmDialog(GOALS.deleteTitle, GOALS.deleteBody, { label: GOALS.delete, run: async () => {
    const r = await post("/app/goals/" + id + "/delete", {});
    if (!r.ok) return failedTo($("goal-note"), GOALS.deleting, r);
    goalShown = null; closeDialog($("goal-dialog")); goals();
  } });
};
$("goals-completed-open").onclick = () => openDialog($("goals-done-dialog"), { form: "center" });
$("goals-done-close").onclick = () => closeDialog($("goals-done-dialog"));
// The error Card (Feedback's): the lists give way to it, so a failed read is never drawn as nothing yet; Try again reads once more.
function goalsFail(e) {
  $("goals-lists").hidden = true; $("goals-error").hidden = false;
  coded($("goals-error-body"), GOALS.errorBody, e && e.code);
}
let goalsRead = null, goalsSeq = 0;
async function goalsLoad(read) {
  goalsRead = read; const mine = ++goalsSeq;
  let answer;
  try { answer = await read(); } catch (e) { if (mine === goalsSeq) goalsFail(e); return; }
  if (mine !== goalsSeq) return;
  try { goalsDraw(answer); } catch (e) { goalsFail(e); }
}
$("goals-retry").onclick = () => goalsLoad(goalsRead);
// Goals reads the person's record (P17).
function goals() { return goalsLoad(() => getJson("/app/goals")); }`;
