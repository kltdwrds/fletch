// The composer's slash commands (G-02; contract P2, B-P2-14 to B-P2-21). Typing "/" at the start of the message opens
// a list of seven commands above the composer: the message box is its combobox, the list its listbox, the arrow keys
// move through it, Enter or a click runs the one chosen, Escape closes it. A command is never sent to the agent as a
// message; each runs on a piece fletch already has:
//
// - /stop sends the Stop control's own `stop` frame (`chat.ts`); /compact posts the agent sheet's compact route;
// - /clear posts the chat's clear route, which moves its context floor (`chat/slash.ts`); the chat's `cleared` frame,
//   and its history after a reload, draw the note;
// - /status reads the chat's status route and draws a card in the thread for this page alone (not stored);
// - /usage on|off sets the person's preference (`person/preferences.ts`); while it is on, each reply that ends on this
//   page gets a line of its tokens, context in and response out, never a cost;
// - /activity opens the panel on Activity (`shell.ts` `openPanel`, a bottom sheet on a phone), /latest scrolls the
//   thread to its newest message. Neither asks the chat anything.
//
// Every refusal is a sentence in the thread with its code on the node, and the live region says it again. The script
// runs inside the chat's (CHAT_SCRIPT interpolates it), so it shares that scope: `input`, `log`, `add`, `conn`,
// `current`, `chatId`, `drafting`, `sock`, `drawSend`, `NOT_DONE`, `el`, `$`, `post`, `getJson`, `openPanel`.

/** One command as the list draws it: its words are fletch's own (D-0014: never Muse's). */
export interface SlashCommand {
  name: string;
  hint?: string;
  text: string;
  group: string;
}

/** The seven commands, in the order the list draws them. */
export const SLASH_COMMANDS: SlashCommand[] = [
  { name: "status", text: "See this chat's model, tokens and context", group: "Chat" },
  { name: "compact", text: "Fold the earlier turns into a summary now", group: "Chat" },
  { name: "clear", text: "Start your agent's context fresh from here", group: "Chat" },
  { name: "usage", hint: "on | off", text: "Show or hide each reply's token line", group: "Chat" },
  { name: "stop", text: "End the turn that is running", group: "Chat" },
  { name: "latest", text: "Jump to the newest message", group: "Page" },
  { name: "activity", text: "See the steps your agent has taken", group: "Page" },
];

/** What the commands say in the thread. */
export const SLASH_TEXT = {
  list: "Commands",
  usageOn: "Show each new reply's token line",
  usageOff: "Hide the token line on new replies",
  noTurn: "Nothing to stop: no turn is running.",
  down: "Not done: the chat is not connected. It is reconnecting now; try the command again in a moment.",
  noChat: "There is no chat here yet. Send a message first, then use the command.",
  compactBusy: "Not compacted: your agent is working. Use /compact again once the turn ends.",
  clearBusy: "Not cleared: your agent is working. Use /clear again once the turn ends.",
  clearAwaiting: "Not cleared: your agent is waiting for your decision on its request. Answer it, or send a new message, then use /clear.",
  compacting: "Compacting the context…",
  compacted: "Context compacted: your agent now works from a summary of the earlier turns. Nothing was deleted, though the messages before your last one leave this view the next time the chat is drawn again.",
  nothingToCompact: "Nothing to compact yet: there are no earlier turns to fold into a summary.",
  notCompacted: "Not compacted: the summary could not be made just now. Try again.",
  usageIsOn: "Usage display is on: each new reply shows its context tokens in and response tokens out.",
  usageIsOff: "Usage display is off: new replies show no token line.",
  unread: "could not be read just now",
  card: { title: "Chat status", model: "Model", sessionIn: "Session input tokens", sessionOut: "Session output tokens", calls: "Model calls", used: "Context used", window: "Context window", share: "Context usage", usage: "Usage display", on: "on", off: "off" },
};

export const SLASH_CSS = `
#slash { width: 100%; max-width: 736px; max-height: min(360px, 45vh); overflow: auto; padding: 6px; border-radius: var(--radius-16, 16px); background: var(--fill-blur-thick); box-shadow: var(--elevation-3); -webkit-backdrop-filter: blur(60px); backdrop-filter: blur(60px); }
#slash [role=option] { display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; padding: 8px 12px; border-radius: var(--radius-12, 12px); cursor: pointer; }
#slash [role=option][aria-selected=true], #slash [role=option]:hover { background: var(--fill-secondary-elevated); }
#slash .nm { font: 500 15px/20px var(--font-sans); color: var(--text-primary); }
#slash .nm code { margin-left: 6px; font: 400 13px/20px var(--font-mono, ui-monospace, monospace); color: var(--text-secondary); }
#slash .ds { grid-column: 1; font: 400 13px/18px var(--font-sans); color: var(--text-secondary); }
#slash .gp { grid-row: 1 / span 2; grid-column: 2; align-self: center; padding: 2px 8px; border-radius: var(--radius-full); background: var(--fill-secondary-elevated); font: 500 12px/16px var(--font-sans); color: var(--text-secondary); }
#slash-live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
#log .slash-card { width: 100%; max-width: 420px; padding: 12px 16px; border-radius: 22px; background: var(--bubble-agent); }
#log .slash-card h3 { margin: 0 0 6px; font: 600 14px/20px var(--font-sans); }
#log .slash-card dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 16px; margin: 0; font: 400 13px/18px var(--font-sans); }
#log .slash-card dt { color: var(--text-secondary); }
#log .slash-card dd { margin: 0; font-family: var(--font-mono, ui-monospace, monospace); text-align: right; }
#log .usage-line { margin: 2px 0 0 12px; font: 400 12px/16px var(--font-mono, ui-monospace, monospace); color: var(--text-secondary); }
`;

/** The list, empty until "/" is typed, and the live region the commands speak through. */
export const SLASH_MARKUP = `<div id="slash" role="listbox" aria-label="${SLASH_TEXT.list}" hidden></div><p id="slash-live" aria-live="polite"></p>`;

export const SLASH_SCRIPT = `const SLASH = ${JSON.stringify(SLASH_TEXT)}, SLASH_CMDS = ${JSON.stringify(SLASH_COMMANDS)};
let slashOpts = [], slashAt = -1, usageOn = false;
// The person's usage display, read once as the page loads; /usage changes it here and in their Person.
getJson("/app/usage").then((u) => { usageOn = u.usage === true; }, () => {});
// The options for what is typed: every command whose name starts with the word after "/"; /usage with or toward an
// argument as its two settings. Anything else (an argument a command does not take, a second line) is a message.
function slashOptions(t) {
  const m = /^\\/(\\S*)(?:\\s+(\\S*))?$/.exec(t);
  if (!m) return [];
  const word = m[1].toLowerCase(), arg = m[2] === undefined ? null : m[2].toLowerCase();
  if (word === "usage" && (arg !== null || /\\s$/.test(t))) return ["on", "off"].filter((a) => a.startsWith(arg || "")).map((a) => ({ id: "slash-usage-" + a, cmd: "usage", arg: a, label: "/usage " + a, text: a === "on" ? SLASH.usageOn : SLASH.usageOff, group: "Chat" }));
  if (arg !== null) return [];
  return SLASH_CMDS.filter((c) => c.name.startsWith(word)).map((c) => ({ id: "slash-" + c.name, cmd: c.name, arg: null, label: "/" + c.name, hint: c.hint, text: c.text, group: c.group, more: c.name === "usage" }));
}
function slashDraw() {
  const box = $("slash"), open = slashOpts.length > 0;
  box.replaceChildren(); box.hidden = !open;
  input.setAttribute("aria-expanded", open ? "true" : "false");
  slashOpts.forEach((o, i) => {
    const r = el("div"); r.id = o.id; r.setAttribute("role", "option"); r.setAttribute("aria-selected", i === slashAt ? "true" : "false");
    const nm = el("span", o.label); nm.className = "nm"; if (o.hint) { const h = el("code", o.hint); nm.append(h); }
    const ds = el("span", o.text); ds.className = "ds";
    const gp = el("span", o.group); gp.className = "gp";
    r.append(nm, gp, ds);
    r.onpointerdown = (e) => e.preventDefault();
    r.onclick = () => slashChoose(o);
    box.append(r);
  });
  if (open && slashAt >= 0) { input.setAttribute("aria-activedescendant", slashOpts[slashAt].id); box.children[slashAt]?.scrollIntoView?.({ block: "nearest" }); } else input.removeAttribute("aria-activedescendant");
}
function slashInput() { slashOpts = slashOptions(input.value || ""); slashAt = slashOpts.length ? 0 : -1; slashDraw(); }
function slashClose() { slashOpts = []; slashAt = -1; slashDraw(); }
input.onkeydown = (e) => {
  if (!slashOpts.length) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); slashAt = (slashAt + (e.key === "ArrowDown" ? 1 : slashOpts.length - 1)) % slashOpts.length; slashDraw(); }
  else if (e.key === "Escape") { e.preventDefault(); slashClose(); }
};
// Enter: the option chosen in the list, else a command typed whole (a bare /usage fills in its two settings, never
// sent); false leaves the text to go as a message.
function slashSubmit() {
  if (slashOpts.length && slashAt >= 0) { slashChoose(slashOpts[slashAt]); return true; }
  const typed = slashOptions((input.value || "").trim()).find((o) => o.label === (input.value || "").trim().toLowerCase());
  if (!typed) return false;
  slashChoose(typed); return true;
}
// /usage with no setting yet fills the composer and lists its two; any other choice runs, and the composer empties.
function slashChoose(o) {
  if (o.more) { input.value = "/usage "; slashInput(); if (input.focus) input.focus(); return; }
  input.value = ""; slashClose(); drawSend();
  slashRun(o.cmd, o.arg);
}
// A sentence in the thread with its code kept on the node, said again in the live region.
function slashSay(text, code, cls) { const n = add("note slash" + (cls ? " " + cls : ""), text, true); n.dataset.code = code || ""; $("slash-live").textContent = text; return n; }
const slashChat = () => (chatId && !drafting ? chatId : null);
async function slashRun(cmd, arg) {
  if (cmd === "latest") { $("chat-scroll").scrollTop = 0; return; }
  if (cmd === "activity") { openPanel("activity"); return; }
  if (cmd === "usage") {
    let r = null, b = {};
    try { r = await post("/app/usage", { on: arg === "on" }); b = await r.json().catch(() => ({})); } catch (e) {}
    if (!r || !r.ok || b.ok === false) { slashSay(NOT_DONE, b.code || (r ? "HTTP_" + r.status : "DOWN")); return; }
    usageOn = b.usage === true; slashSay(usageOn ? SLASH.usageIsOn : SLASH.usageIsOff, usageOn ? "USAGE_ON" : "USAGE_OFF");
    return;
  }
  if (cmd === "stop") {
    if (sock !== "connected" || !conn) { slashSay(SLASH.down, "DOWN"); return; }
    if (!current) { slashSay(SLASH.noTurn, "NO_TURN_RUNNING"); return; }
    $("stop").onclick();
    return;
  }
  const id = slashChat();
  if (!id) { slashSay(SLASH.noChat, "CHAT_NOT_OPEN"); return; }
  if (cmd === "status") return slashStatus(id);
  if (current) { slashSay(cmd === "compact" ? SLASH.compactBusy : SLASH.clearBusy, "TURN_IN_PROGRESS"); return; }
  if (cmd === "compact") {
    const n = slashSay(SLASH.compacting, "COMPACTING");
    let r = null, b = {};
    try { r = await post("/chats/" + id + "/compact", {}); b = await r.json().catch(() => ({})); } catch (e) {}
    const code = r && r.ok && b.ok !== false ? "COMPACTED" : b.code || (r ? "HTTP_" + r.status : "DOWN");
    n.textContent = code === "COMPACTED" ? SLASH.compacted : code === "TURN_IN_PROGRESS" ? SLASH.compactBusy : /^NOTHING_TO_/.test(code) ? SLASH.nothingToCompact : /^COMPACTION_/.test(code) ? SLASH.notCompacted : NOT_DONE;
    n.dataset.code = code; $("slash-live").textContent = n.textContent;
    return;
  }
  if (cmd === "clear") {
    let r = null, b = {};
    try { r = await post("/app/chats/" + id + "/clear", {}); b = await r.json().catch(() => ({})); } catch (e) {}
    if (r && r.ok && b.ok !== false) { clearedNote({ text: b.text, at: b.at }); return; }
    const code = b.code || (r ? "HTTP_" + r.status : "DOWN");
    slashSay(code === "TURN_IN_PROGRESS" ? SLASH.clearBusy : code === "DECISION_PENDING" ? SLASH.clearAwaiting : NOT_DONE, code);
  }
}
// The chat's cleared note, once per /clear: from its frame, or from the route's answer when the socket missed it.
function clearedNote(f) {
  if ([...log.children].some((n) => n.dataset && n.dataset.cleared === String(f.at))) return;
  if (!f.text) return;
  const n = add("note cleared", f.text, true); n.dataset.cleared = String(f.at); $("slash-live").textContent = f.text;
}
// The status card: drawn for this page and kept by nothing, so a reload drops it (P2 delta 10).
async function slashStatus(id) {
  let s;
  try { s = await getJson("/app/chats/" + id + "/status"); } catch (e) { slashSay(NOT_DONE, e && e.code); return; }
  const C = SLASH.card, num = (n) => Number(n).toLocaleString("en-US");
  const rows = [[C.model, s.model],
    [C.sessionIn, s.session && s.session.ok ? num(s.session.input) : SLASH.unread], [C.sessionOut, s.session && s.session.ok ? num(s.session.output) : SLASH.unread], [C.calls, s.session && s.session.ok ? num(s.session.calls) : SLASH.unread],
    [C.used, num(s.contextUsed)], [C.window, num(s.contextWindow)], [C.share, Math.round((100 * s.contextUsed) / Math.max(1, s.contextWindow)) + "%"],
    [C.usage, s.usage === null ? SLASH.unread : s.usage ? C.on : C.off]];
  const d = el("div"); d.className = "m status";
  const c = el("section"); c.className = "slash-card"; c.setAttribute("aria-label", C.title);
  const dl = el("dl");
  for (const [k, v] of rows) { const dt = el("dt", k), dd = el("dd", v); dl.append(dt, dd); }
  c.append(el("h3", C.title), dl); d.append(c); log.append(d); d.scrollIntoView();
  $("slash-live").textContent = C.title;
}
// A reply's token line, while the usage display is on: the turn's context in and response out, never a cost.
const tokensK = (n) => (n >= 1000 ? (n / 1000).toFixed(1).replace(/\\.0$/, "") + "k" : String(n));
// \`node\` is the reply the turn streamed; a turn that drew its words as messages ends on its last one.
function usageLine(f, node) {
  if (!usageOn || !f.usage) return;
  const last = log.children[log.children.length - 1];
  const at = node || (last && /\\bagent\\b/.test(last.className) ? last : null);
  if (!at || [...at.children].some((c) => c.className === "usage-line")) return;
  const line = el("p", tokensK(f.usage.input) + " in / " + tokensK(f.usage.output) + " out"); line.className = "usage-line";
  line.setAttribute("role", "img"); line.setAttribute("aria-label", "Tokens: " + f.usage.input + " context in, " + f.usage.output + " response out");
  // Right under the bubble, above the message's actions.
  at.insertBefore(line, at.bubble ? at.bubble.nextSibling : null);
}
`;
