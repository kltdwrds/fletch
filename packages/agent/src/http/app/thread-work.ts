// The thread shows the work (F24; contract P2, B-P2-04 and B-P2-10; specimen `ds/specimens/loop-status.html`). Two
// things the chat view draws from what the chat already sends, never from the model's words about itself:
//
// - The status line: while a tool runs, the thread shows the dots with the activity in words where the reply will
//   stand (`.qf-busy`). The words come from `STATUS_WORDS`, this page's table by tool, from the turn's `status` frames;
//   a tool the table does not name is "Working", and the harness's own `send_to_user` and `react` draw no line. It goes
//   when the tool returns, when words stream and at the turn's end, so it never outlives the turn.
// - Links in the agent's words: a markdown link to an `http(s)` address is an anchor (no unfurl, delta 5); a link to a
//   file in the person's store (`files/<path>`, or the Library's own `/library/files/<path>`) is a file card
//   (`.qf-fcard--chat`): a link to the Library's viewer with the file's glyph, name and kind, and the first lines of the
//   file once the page has read them. The stored message stays the markdown; the card is drawn from it every time.
//
// The script runs inside the chat's (CHAT_SCRIPT interpolates it), so it shares that scope: `add`, `thinking`,
// `endThinking`, `el`, `icon`, `filePath`, `go` and `getJson`. Text is always set as text, never as markup.
import { NOT_STEPS } from "../../chat/activity-steps.ts";
import { BUILD_LINE } from "../../chat/build-lines.ts";
import { CAPTURE_ITEM_SCRIPT } from "./capture-item.ts";

/** What the status line says while each tool runs: the activity in words, never the tool's identifier. */
export const STATUS_WORDS: Record<string, string> = {
  file_read: "Reading a file",
  file_list: "Looking through your files",
  file_write: "Writing a file",
  file_edit: "Editing a file",
  file_delete: "Deleting a file",
  file_grep: "Searching your files",
  file_find: "Looking for files",
  code_execute: "Running a script",
  todo_write: "Updating the checklist",
  chat_history: "Reading this chat's earlier messages",
  memory_write: "Saving to memory",
  memory_search: "Searching memory",
  memory_get: "Reading memory",
  memory_explain: "Looking up a memory",
  skill_read: "Reading a skill",
  skill_search: "Searching skills",
  docs_read: "Reading the docs",
  tool_search: "Finding the right tools",
  subagents_delegate: "Starting sub-agents",
  subagents_close: "Closing sub-agents",
  subagents_status: "Checking on sub-agents",
  jobs_create: "Setting up a scheduled task",
  jobs_update: "Changing a scheduled task",
  jobs_list: "Looking at your scheduled tasks",
  jobs_enable: "Turning on a scheduled task",
  jobs_disable: "Turning off a scheduled task",
  jobs_remove: "Removing a scheduled task",
  page_read: "Reading a web page",
  browse_open: "Reading a web page",
  web_search: "Searching the web",
  places_search: "Looking up places",
  image_generate: "Generating a picture",
  browse_live: "Using the live browser",
  artifact_create: "Starting a build",
  artifact_revise: "Starting a new version",
  artifact_steer: "Passing on your direction",
  artifact_stop: "Stopping the build",
  artifact_list: "Looking at what you've made",
  artifact_status: "Reading an artifact's record",
};

/** The line for a tool the table does not name. */
export const STATUS_OTHER = "Working";

/**
 * What a card says when the store answers that its thing is gone (F101, B-P11-17, delta 8; specimen
 * `ds/specimens/files.html`). The page asks the owner's Person at draw time: a file card whose file is not found says
 * deleted, a share card whose share is no longer in the person's list says revoked (or expired, past its time). The
 * stored message and the stored card are never rewritten; only the drawing says what is true now.
 */
export const CARD_STATE_TEXT = {
  deleted: "Deleted: this file is no longer in your Library.",
  revoked: { title: "Link revoked", text: "This share link was revoked; it opens nothing now." },
  expired: { title: "Link expired", text: "This share link has expired; it opens nothing now." },
};

/** How many of a file's first lines its card previews (the bundle's `.qf-fcard--chat .pv` is four lines high). */
export const CARD_PREVIEW_LINES = 4;

export const THREAD_WORK_SCRIPT = `const STATUS = ${JSON.stringify(STATUS_WORDS)}, STATUS_OTHER = ${JSON.stringify(STATUS_OTHER)}, QUIET = ${JSON.stringify([...NOT_STEPS])}, CARD_STATE = ${JSON.stringify(CARD_STATE_TEXT)}, BUILD_LINE = ${JSON.stringify(BUILD_LINE)};
// The status line (F24): the tool now running, worded by the table; null (the tool returned) draws nothing. It stands in
// the thinking slot, so whatever ends the thinking dots ends it too.
function statusLine(tool) {
  endThinking();
  if (!tool || QUIET.includes(tool)) return;
  thinking = add("shimmer working", "");
  const line = el("div"); line.className = "qf-busy"; line.setAttribute("role", "status");
  const dots = el("span"); dots.className = "qf-dots"; dots.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 3; i++) dots.append(el("b"));
  line.append(dots, el("span", Object.prototype.hasOwnProperty.call(STATUS, tool) ? STATUS[tool] : STATUS_OTHER));
  thinking.append(line);
}
// A build running off the turn (P4, B-P4-04): one line per build, its phase in the builder's words as the chat holds it,
// never the model's. It moves when the phase does and goes when the build ends; a history redraw draws the ones still held.
const buildRows = new Map();
function buildLine(b) {
  let d = buildRows.get(b.id);
  if (typeof b.phase !== "string") { if (d) { d.remove(); buildRows.delete(b.id); regroup(); } return; }
  if (!d || !d.isConnected) {
    d = add("shimmer building", ""); d.dataset.build = b.id; buildRows.set(b.id, d);
    const line = el("div"); line.className = "qf-busy"; line.setAttribute("role", "status");
    const dots = el("span"); dots.className = "qf-dots"; dots.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 3; i++) dots.append(el("b"));
    line.append(dots, el("span", "")); d.append(line);
  }
  d.querySelector(".qf-busy > span:last-child").textContent = BUILD_LINE.replace("{name}", b.name).replace("{phase}", b.phase);
}
// A file in the person's store a link names: \`files/<path>\` as the agent writes it, or the viewer's own address; a path
// with an empty, "." or ".." segment names none.
function storedFile(target) {
  let path = null;
  if (target.startsWith("files/")) path = target.slice(6);
  else if (target.startsWith("/library/files/")) { try { path = target.slice(15).split("/").map(decodeURIComponent).join("/"); } catch (e) { return null; } }
  if (!path || path.split("/").some((s) => !s || s === "." || s === "..")) return null;
  return path;
}
// The first lines of each file a card showed, kept for the page's session so a redraw reads nothing again.
const previews = new Map();
function fileCard(path) {
  const name = path.split("/").pop(), dot = name.lastIndexOf(".");
  const a = el("a"); a.className = "qf-fcard qf-fcard--chat"; a.href = filePath(path); a.dataset.file = path;
  // A plain click opens the viewer in this page (F6's address); a modified one is the browser's.
  a.onclick = (e) => { if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1)) return; if (e) e.preventDefault(); go(filePath(path)); };
  const head = el("span"); head.className = "qf-fcard-head";
  const nm = el("span", name); nm.className = "nm";
  const kd = el("span", dot > 0 ? name.slice(dot + 1) : "file"); kd.className = "kd";
  head.append(icon("file", "sm"), nm, kd); a.append(head);
  const pv = el("pre"); pv.className = "pv"; pv.hidden = true; a.append(pv);
  const shown = (text) => { pv.textContent = text.split("\\n").slice(0, ${CARD_PREVIEW_LINES}).join("\\n"); pv.hidden = false; };
  if (previews.has(path)) shown(previews.get(path));
  // A file that cannot be read keeps its glyph and no preview; the code stays on the card for programs. A file the
  // store no longer has (F101) is drawn deleted: the same head, the table's words, and no link to open.
  else getJson("/app/file?path=" + encodeURIComponent(path)).then((f) => { if (typeof f.text !== "string") return; previews.set(path, f.text); shown(f.text); }, (e) => { a.dataset.code = (e && e.code) || ""; if (a.dataset.code === "FILES_NOT_FOUND") deletedCard(a, head); });
  return a;
}
function deletedCard(a, head) {
  const d = el("span"); d.className = "qf-fcard qf-fcard--chat"; d.dataset.file = a.dataset.file; d.dataset.code = a.dataset.code; d.dataset.state = "deleted";
  const note = el("span", CARD_STATE.deleted); note.className = "t-foot t-2";
  d.append(head, note);
  a.replaceWith(d);
}
// A share card (F101) asks the person's shares at draw time: one no longer listed is revoked, one past its time
// expired; either way its link is taken off, so the card opens nothing.
function shareState(c, d, act, t, p) {
  const id = typeof c.id === "string" && c.id.startsWith("share:") ? c.id.slice(6) : null;
  if (!id) return;
  getJson("/app/shares").then((r) => {
    if (!r || !Array.isArray(r.shares)) return;
    const s = r.shares.find((x) => x.id === id);
    const state = !s ? "revoked" : s.expired ? "expired" : null;
    if (!state) return;
    d.dataset.state = state; t.textContent = CARD_STATE[state].title; p.textContent = CARD_STATE[state].text; act.remove();
  }, () => {});
}
// The agent's words with their links drawn (F24): an http(s) link an anchor, a stored file's a card where the link
// stood, anything else left as written; a bare http(s) URL in the words is an anchor to itself, never unfurled (P2's
// delta 5). A message with no link is left as it was drawn.
// A bare URL keeps balanced, unnested parentheses (a Wikipedia disambiguation) and drops a sentence's, a quote's or
// markdown's closing marks; CJK punctuation and full-width forms end it, as a space does.
const LINK = /\\[([^\\]\\n]+)\\]\\(([^)\\s]+)\\)|(https?:\\/\\/(?:[^\\s<>()\\[\\]"\`\u201c\u201d\u00ab\u00bb\u2014\u3000-\u303f\uff00-\uffef]|\\([^\\s<>()\\[\\]"\`\u201c\u201d\u00ab\u00bb\u2014\u3000-\u303f\uff00-\uffef]*\\))+)/gi;
${CAPTURE_ITEM_SCRIPT}// The agent's reply as Markdown (chat core: the shared renderer, \`markdown.ts\`): its headings, lists, emphasis, code
// and quotes drawn, each run of words with its links drawn as \`linkedWords\` draws them, and its line breaks kept.
function linked(d) {
  const text = d.raw, b = d.bubble;
  if (b && typeof text === "string") { b.textContent = ""; b.replaceChildren(); delete b.dataset.flow; mdRender(b, text, { inline: linkedWords, breaks: true, bare: true }); }
  // A capture link (F36) is drawn as its item after the words, whatever else the bubble holds.
  captureItems(d);
}
// One run of the agent's words: its Markdown marks, and in the words outside a code span its links as above.
function linkedWords(b, text) { mdInline(b, text, linkRun); }
function linkRun(b, text) {
  let at = 0;
  for (const m of text.matchAll(LINK)) {
    if (m.index > at) b.append(el("span", text.slice(at, m.index)));
    at = m.index + m[0].length;
    if (m[3]) {
      // A sentence's closing punctuation stays words, not part of the address.
      const url = m[3].replace(/[.,;:!?*_~'\u2019\u2026]+$/, "");
      // A scheme with no address after it (\`https://.\` in a sentence about addresses) stays words.
      if (!/^https?:\\/\\/./i.test(url)) { b.append(m[0]); continue; }
      at = m.index + url.length;
      const a = el("a", url); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; b.append(a);
      continue;
    }
    const file = storedFile(m[2]);
    if (file) b.append(fileCard(file));
    else if (/^https?:\\/\\//i.test(m[2])) { const a = el("a", m[1]); a.href = m[2]; a.target = "_blank"; a.rel = "noopener noreferrer"; b.append(a); }
    else b.append(m[0]);
  }
  if (at < text.length) b.append(el("span", text.slice(at)));
}
`;
