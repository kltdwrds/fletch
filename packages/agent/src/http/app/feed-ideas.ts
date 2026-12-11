// The Feed and Ideas pages (P20 work item 2), drawn from the person's feed record (D-0041) through `http/feed-routes.ts`.
// The Feed is the prompt card, always drawn with Edit and Generate (delta 13), above the units newest first (delta 7),
// each with its kicker, title, age in words, body, Love, Discuss and its options: the time, Why I created this on a unit
// that carries a reason, and Delete, which asks first on the ConfirmDialog (delta 6). A build is said as the store
// answers it: started, already running, nothing changed, the editions switched off (delta 10) or their budget spent; never live, with no
// time. Ideas (a rail button from 768 px, a row of the phone's More sheet) is Featured first, then each category, then
// More ideas, as the store orders them (delta 4); a card opens its details with Let's do it, and its More options hold
// Dismiss, with no confirmation (delta 11). Sharing an idea is not offered (delta 9). Discuss and Let's do it send the
// person's own message to the main chat naming the record's id (delta 5): the page goes to the main chat and sends it
// there through the chat's own `dispatch`, queued until that chat's history is drawn. A view decides nothing: every
// change is a route the store answers, and the page draws its answer as text, never markup.
import { ic } from "./icons.ts";

export const FEED_TEXT = {
  title: "Feed",
  prompt: "Your feed prompt",
  edit: "Edit",
  generate: "Generate",
  save: "Save",
  cancel: "Cancel",
  close: "Close",
  promptLabel: "What your feed should cover",
  empty: "No posts yet. Your agent writes new ones a few times a day from your prompt.",
  love: "Love",
  discuss: "Discuss",
  options: "Feed unit options",
  why: "Why I created this",
  delete: "Delete",
  deleteTitle: "Delete this post?",
  deleteBody: "It is removed from your Feed for good; there is no undo.",
  justNow: "just now",
  minutesAgo: "m ago",
  hoursAgo: "h ago",
  daysAgo: "d ago",
  building: "A build is running. Its posts appear here when it is done.",
  build: {
    started: "A fresh build has started. New posts appear here when it is done.",
    running: "A build is already running, so no second one started. Its posts appear here when it is done.",
    savedRunning: "Saved. A build is already running, so your new prompt is used from the next one.",
    none: "Nothing changed, so no build started.",
    off: "Your feed's editions are switched off in Settings (Background work), so no build started.",
    spent: "Your feed's budget for today is spent, so no build started. Scheduled posts resume once it renews.",
  },
  saving: "Saving your prompt",
  generating: "Starting a build",
  loving: "Love",
  deleting: "Deleting the post",
  record: "your feed",
  notSent: "Could not open your main chat just now, so nothing was sent. Reload the page to try again.",
  /** The person's message Discuss sends to the main chat (delta 5). */
  discussWords: "Let's discuss this post from my Feed ({id}).",
};

export const IDEAS_TEXT = {
  title: "Ideas",
  featured: "Featured ideas",
  empty: "No ideas yet. Your agent proposes new ones each day from what it knows about you.",
  moreFor: "More options for {title}",
  dismiss: "Dismiss",
  how: "How it works",
  doIt: "Let's do it",
  close: "Close",
  dismissing: "Dismissing the idea",
  picking: "Picking the idea",
  record: "your ideas",
  idea: "this idea",
  notSent: "Picked, but your main chat could not be opened just now, so no message was sent. Ask your agent in the main chat to build it.",
  /** The person's message Let's do it sends to the main chat (delta 5). */
  pickWords: "Let's do this idea from my Ideas tab ({id}).",
};

/** The two pages and their dialogs: each is the system's page column at 768, under the shell's PageHeader. */
export const FEED_IDEAS_MARKUP = `<main id="feed" hidden><div class="qf-page qf-page--768"><div class="qf-page-in feed-page">
  <section id="feed-card" class="qf-prompt-card feed-card" aria-labelledby="feed-card-title">
    <h2 id="feed-card-title" class="feed-card-label">${FEED_TEXT.prompt}</h2>
    <p id="feed-brief" class="feed-brief"></p>
    <p id="feed-build" class="t-sub t-2 feed-build" role="status"></p>
    <div class="feed-card-act"><button id="feed-edit" class="qf-btn qf-btn--secondary qf-btn--icon-start">${ic("pencil", "xs")}${FEED_TEXT.edit}</button><button id="feed-generate" class="qf-btn qf-btn--primary">${FEED_TEXT.generate}</button></div>
  </section>
  <p id="feed-note" class="t-sub t-2 feed-note" role="status"></p>
  <div id="feed-units" class="feed-units" role="log" aria-label="Feed editions"></div>
  <div id="feed-prompt" class="qf-dlg qf-dlg--512" role="dialog" aria-labelledby="feed-prompt-title" hidden>
    <div class="qf-dlg-head"><h2 id="feed-prompt-title" class="goal-title">${FEED_TEXT.prompt}</h2><button id="feed-prompt-close" class="qf-ibtn qf-dlg-x" aria-label="${FEED_TEXT.close}">${ic("x", "xs")}</button></div>
    <form id="feed-prompt-form" class="qf-dlg-body"><textarea id="feed-prompt-text" class="qf-ta" aria-label="${FEED_TEXT.promptLabel}" maxlength="4000" required></textarea>
      <p id="feed-prompt-note" class="t-sub t-2 goal-line" role="status"></p>
      <div class="qf-dlg-act"><button type="button" id="feed-prompt-cancel" class="qf-btn qf-btn--secondary">${FEED_TEXT.cancel}</button><button id="feed-prompt-save" class="qf-btn qf-btn--primary">${FEED_TEXT.save}</button></div>
    </form>
  </div>
  <div id="feed-why" class="qf-dlg qf-dlg--416" role="dialog" aria-labelledby="feed-why-title" hidden>
    <div class="qf-dlg-head"><h2 id="feed-why-title" class="goal-title">${FEED_TEXT.why}</h2><button id="feed-why-close" class="qf-ibtn qf-dlg-x" aria-label="${FEED_TEXT.close}">${ic("x", "xs")}</button></div>
    <div class="qf-dlg-body"><p id="feed-why-text" class="goal-line"></p></div>
  </div>
</div></div></main>
<main id="ideas" hidden><div class="qf-page qf-page--768"><div class="qf-page-in ideas-page">
  <div id="ideas-sections" class="ideas-sections"></div>
  <p id="ideas-note" class="t-sub t-2 feed-note" role="status"></p>
  <div id="idea-dialog" class="qf-dlg qf-dlg--512" role="dialog" aria-labelledby="idea-title" hidden>
    <div class="qf-dlg-head"><h2 id="idea-title" class="goal-title"></h2><button id="idea-close" class="qf-ibtn qf-dlg-x" aria-label="${IDEAS_TEXT.close}">${ic("x", "xs")}</button></div>
    <div class="qf-dlg-body">
      <p id="idea-summary" class="goal-line"></p>
      <h3 class="goal-day">${IDEAS_TEXT.how}</h3>
      <p id="idea-how" class="goal-line"></p>
      <p id="idea-note" class="t-sub t-2 goal-line" role="status"></p>
      <div class="qf-dlg-act"><button id="idea-do" class="qf-btn qf-btn--primary">${IDEAS_TEXT.doIt}</button></div>
    </div>
  </div>
</div></div></main>`;

export const FEED_IDEAS_CSS = `
.feed-page, .ideas-page { gap: 24px; }
.feed-card.qf-prompt-card { max-width: none; background: var(--bg-primary); border-color: var(--fill-divider); }
.feed-card-label { margin: 0; font: 600 12px/16px var(--font-sans); letter-spacing: 0.06em; text-transform: uppercase; color: var(--text-secondary); }
.feed-brief { margin: 0; white-space: pre-line; overflow-wrap: anywhere; }
.feed-card-act { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
.feed-build, .feed-note { margin: 0; }
.feed-build:empty, .feed-note:empty, .feed-units:empty, .ideas-sections:empty { display: none; }
.feed-note { text-align: center; }
.feed-units { display: flex; flex-direction: column; }
.feed-unit { display: flex; flex-direction: column; gap: 8px; padding: 16px 0; border-bottom: 1px solid var(--fill-divider); }
.feed-unit:first-child { padding-top: 0; }
.feed-unit:last-child { border-bottom: 0; }
.feed-unit-top { display: flex; align-items: center; gap: 8px; min-height: 28px; }
.feed-kicker { flex: 1; min-width: 0; text-transform: uppercase; letter-spacing: 0.04em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.feed-age { flex-shrink: 0; }
.feed-unit h2 { margin: 0; font: 600 18px/26px var(--font-sans); overflow-wrap: anywhere; }
.feed-body { margin: 0; white-space: pre-line; overflow-wrap: anywhere; }
.feed-foot { display: flex; gap: 4px; margin-left: -12px; }
.feed-foot .qf-btn { gap: 6px; }
.feed-love[aria-pressed="true"] { color: var(--text-destructive); }
.feed-menu-time { padding: 8px 12px; font: 400 13px/18px var(--font-sans); color: var(--text-secondary); }
#feed-prompt-form { display: flex; flex-direction: column; gap: 12px; }
.ideas-sections { display: flex; flex-direction: column; gap: 24px; }
.ideas-sec h2 { margin: 0 0 4px; font: 600 16px/22px var(--font-sans); }
.ideas-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.idea-card { display: flex; align-items: flex-start; gap: 4px; }
.idea-card .qf-idearow { flex: 1; min-width: 0; margin: 0 0 0 -12px; }
.idea-art { display: flex; align-items: center; justify-content: center; color: var(--text-secondary); }
.idea-tx { min-width: 0; flex: 1; }
.idea-more { flex-shrink: 0; margin-top: 12px; }
`;

export const FEED_IDEAS_SCRIPT = `const FEED = ${JSON.stringify(FEED_TEXT)}, IDEAS = ${JSON.stringify(IDEAS_TEXT)};
// Discuss and Let's do it (delta 5): the person's own message, in the main chat. The page goes there; the message goes
// at once on a live socket, or once the chat's history is drawn (chat.ts' \`queued\`), under its bubble. Before the boot's
// list has answered, it waits for that answer (router.ts' \`listedAtBoot\`), so the chat that answer opens is opened first.
async function toMain(text) {
  if (!mainId) await listedAtBoot;
  if (!mainId) return false;
  const to = mainId, live = chatId === to && !drafting && !!conn && conn.connected();
  go(chatPath(to));
  const id = crypto.randomUUID();
  const m = { id, shown: text, node: add("you pending", text, true), frame: { type: "send", text, id, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }, sent: [] };
  if (live) dispatch(m); else queued = m;
  return true;
}
// A unit's age in words, and its publish time for the options.
function feedAgo(at) {
  const s = Math.max(0, (Date.now() - at) / 1000);
  return s < 60 ? FEED.justNow : s < 3600 ? Math.floor(s / 60) + FEED.minutesAgo : s < 86400 ? Math.floor(s / 3600) + FEED.hoursAgo : Math.floor(s / 86400) + FEED.daysAgo;
}
const feedWhen = (at) => new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(at));
function loveButton(b, loved) {
  b.replaceChildren(icon(loved ? "heartfill" : "heart", "sm")); b.setAttribute("aria-pressed", loved ? "true" : "false");
}
function feedUnit(u) {
  const a = el("article"); a.className = "feed-unit"; a.dataset.unit = u.id;
  const top = el("div"); top.className = "feed-unit-top";
  const k = el("span", u.kicker); k.className = "t-foot t-2 feed-kicker";
  const age = el("time", feedAgo(u.createdAt)); age.className = "t-foot t-2 feed-age"; age.setAttribute("datetime", new Date(u.createdAt).toISOString());
  const more = el("button"); more.className = "qf-ibtn qf-ibtn--28 feed-more"; more.setAttribute("aria-label", FEED.options); more.setAttribute("aria-haspopup", "menu"); more.setAttribute("aria-expanded", "false");
  more.append(icon("dots", "xs")); more.onclick = () => feedOptions(more, u);
  top.append(k, age, more);
  const body = el("p", u.body); body.className = "feed-body";
  const foot = el("div"); foot.className = "feed-foot";
  const love = el("button"); love.className = "qf-btn qf-btn--ghost feed-love"; love.setAttribute("aria-label", FEED.love); loveButton(love, u.loved);
  love.onclick = () => feedLove(u, love);
  const talk = el("button"); talk.className = "qf-btn qf-btn--ghost feed-discuss"; talk.append(icon("chat", "sm"), el("span", FEED.discuss));
  // Once per press: the button waits while the message is handed to the main chat.
  talk.onclick = async () => {
    if (talk.disabled) return;
    talk.disabled = true;
    const sent = await toMain(FEED.discussWords.replace("{id}", u.id));
    talk.disabled = false;
    if (!sent) coded($("feed-note"), FEED.notSent, "MAIN_CHAT_UNREAD");
  };
  foot.append(love, talk);
  a.append(top, el("h2", u.title), body, foot);
  return a;
}
// The options (B-P20-07): the time, Why I created this on a unit that has a reason, and Delete, which asks first.
function feedOptions(anchor, u) {
  const time = el("div", feedWhen(u.createdAt)); time.className = "feed-menu-time";
  const sep = el("div"); sep.className = "qf-menu-sep";
  const items = [time];
  if (u.reason) items.push({ label: FEED.why, glyph: "sparkle", run: () => { $("feed-why-text").textContent = u.reason; openDialog($("feed-why"), { form: "center" }); } });
  items.push(sep, { label: FEED.delete, glyph: "trash", danger: true, run: () => feedDelete(u) });
  openMenu(anchor, items);
}
function feedDelete(u) {
  confirmDialog(FEED.deleteTitle, FEED.deleteBody, { label: FEED.delete, run: async () => {
    const r = await post("/app/feed/" + u.id + "/delete", {});
    if (!r.ok) return failedTo($("feed-note"), FEED.deleting, r);
    await feed();
  } });
}
async function feedLove(u, b) {
  b.disabled = true;
  const r = await post("/app/feed/" + u.id + "/love", {});
  b.disabled = false;
  if (!r.ok) return failedTo($("feed-note"), FEED.loving, r);
  const a = await r.json().catch(() => ({}));
  if (a.unit) { u.loved = !!a.unit.loved; loveButton(b, u.loved); }
}
// What a build answer says (B-P20-02): started, running, unchanged or switched off; never live, and no time.
const buildWords = (build, saved) => build === "running" && saved ? FEED.build.savedRunning : FEED.build[build] || "";
function feedDraw(a) {
  $("feed-brief").textContent = a.brief;
  $("feed-build").textContent = a.building ? FEED.building : "";
  const box = $("feed-units"); box.replaceChildren();
  for (const u of a.units) box.append(feedUnit(u));
  coded($("feed-note"), a.units.length ? "" : FEED.empty, "");
}
let feedSeq = 0;
async function feed() {
  const mine = ++feedSeq;
  let a;
  try { a = await getJson("/app/feed"); } catch (e) { if (mine === feedSeq) couldNot($("feed-note"), FEED.record, e); return; }
  if (mine === feedSeq) feedDraw(a);
}
$("feed-generate").onclick = async () => {
  const b = $("feed-generate"); b.disabled = true;
  const r = await post("/app/feed/generate", {});
  b.disabled = false;
  if (!r.ok) return failedTo($("feed-note"), FEED.generating, r);
  const a = await r.json().catch(() => ({}));
  await feed(); $("feed-build").textContent = buildWords(a.build, false);
};
$("feed-edit").onclick = () => { $("feed-prompt-text").value = $("feed-brief").textContent; coded($("feed-prompt-note"), "", ""); openDialog($("feed-prompt"), { form: "sheet" }); if ($("feed-prompt-text").focus) $("feed-prompt-text").focus(); };
$("feed-prompt-close").onclick = $("feed-prompt-cancel").onclick = () => closeDialog($("feed-prompt"));
$("feed-why-close").onclick = () => closeDialog($("feed-why"));
$("feed-prompt-form").onsubmit = async (e) => {
  if (e && e.preventDefault) e.preventDefault();
  const b = $("feed-prompt-save"); if (b.disabled) return; b.disabled = true;
  const r = await post("/app/feed/prompt", { text: $("feed-prompt-text").value });
  b.disabled = false;
  if (!r.ok) return failedTo($("feed-prompt-note"), FEED.saving, r);
  const a = await r.json().catch(() => ({}));
  closeDialog($("feed-prompt"));
  await feed(); $("feed-build").textContent = buildWords(a.build, true);
};
// The Ideas tab (B-P20-09): Featured first, then each category, More ideas last, in the store's order.
function ideaCard(i) {
  const li = el("li"); li.className = "idea-card"; li.dataset.idea = i.id;
  const row = el("div"); row.className = "qf-idearow idea-open"; row.setAttribute("role", "button"); row.tabIndex = 0;
  const art = el("span"); art.className = "qf-art idea-art"; art.append(icon("bulb", "sm"));
  const tx = el("div"); tx.className = "idea-tx"; tx.append(el("h3", i.title), el("p", i.summary));
  row.append(art, tx);
  row.onclick = () => openIdea(i.id);
  row.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openIdea(i.id); } };
  const more = el("button"); more.className = "qf-ibtn qf-ibtn--28 idea-more"; more.setAttribute("aria-label", IDEAS.moreFor.replace("{title}", i.title)); more.setAttribute("aria-haspopup", "menu"); more.setAttribute("aria-expanded", "false");
  more.append(icon("dots", "xs"));
  // Dismiss needs no confirmation: it deletes nothing (delta 11). Sharing is not offered (delta 9).
  more.onclick = () => openMenu(more, [{ label: IDEAS.dismiss, glyph: "x", run: () => ideaDismiss(i.id) }]);
  li.append(row, more);
  return li;
}
function ideaSection(label, list, heading) {
  const s = el("section"); s.className = "ideas-sec";
  if (heading) s.append(el("h2", label));
  s.setAttribute("aria-label", label);
  const ul = el("ul"); ul.className = "ideas-list";
  for (const i of list) ul.append(ideaCard(i));
  s.append(ul);
  return s;
}
function ideasDraw(tab) {
  const box = $("ideas-sections"); box.replaceChildren();
  if (tab.featured.length) box.append(ideaSection(IDEAS.featured, tab.featured, false));
  for (const sec of tab.sections) box.append(ideaSection(sec.category, sec.ideas, true));
  coded($("ideas-note"), tab.featured.length ? "" : IDEAS.empty, "");
}
let ideasSeq = 0, ideaShown = null;
async function ideas() {
  const mine = ++ideasSeq;
  let a;
  try { a = await getJson("/app/ideas"); } catch (e) { if (mine === ideasSeq) couldNot($("ideas-note"), IDEAS.record, e); return; }
  if (mine === ideasSeq) ideasDraw(a.tab);
}
async function openIdea(id) {
  coded($("ideas-note"), "", ""); coded($("idea-note"), "", "");
  let a;
  try { a = await getJson("/app/ideas/" + id); } catch (e) { return couldNot($("ideas-note"), IDEAS.idea, e); }
  ideaShown = a.idea;
  $("idea-title").textContent = a.idea.title; $("idea-summary").textContent = a.idea.summary; $("idea-how").textContent = a.idea.how;
  $("idea-do").disabled = a.idea.status !== "current";
  openDialog($("idea-dialog"), { form: "sheet" });
}
async function ideaDismiss(id) {
  const r = await post("/app/ideas/" + id + "/dismiss", {});
  if (!r.ok) return failedTo($("ideas-note"), IDEAS.dismissing, r);
  await ideas();
}
$("idea-close").onclick = () => closeDialog($("idea-dialog"));
// Let's do it (B-P20-12): the pick is recorded and the card leaves the tab, then the person's message goes to the main chat,
// once: the button waits for the answer, and a pick the store already had (another tab's) sends nothing again.
$("idea-do").onclick = async () => {
  const b = $("idea-do");
  if (!ideaShown || b.disabled) return;
  const id = ideaShown.id;
  b.disabled = true;
  const r = await post("/app/ideas/" + id + "/pick", {});
  if (!r.ok) { b.disabled = false; return failedTo($("idea-note"), IDEAS.picking, r); }
  const a = await r.json().catch(() => ({}));
  ideaShown = null; closeDialog($("idea-dialog"));
  await ideas();
  if (a.changed && !(await toMain(IDEAS.pickWords.replace("{id}", id)))) coded($("ideas-note"), IDEAS.notSent, "MAIN_CHAT_UNREAD");
};`;
