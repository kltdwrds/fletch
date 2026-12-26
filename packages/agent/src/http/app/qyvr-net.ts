// Settings › General › qyvr-net (D-0051): the deploy's own identity on qyvr-net, for its owner. The pane draws what
// `GET /qyvr-net` answers and holds nothing itself: not joined with Ask to join; waiting for approval with the code, the
// key's fingerprint in groups of four (as the gateway's approval page shows it) and the link to approve; joined with
// the agent id, who it acts for and when the membership ends; refused, denied, expired or removed in words with their
// codes. What arrived from the network is listed as text, each with what the deploy did: held for the owner, or refused.
// A deploy with no gateway is drawn as off, with its code (HOST_QYVR_NET_UNAVAILABLE), and offers nothing to press.

export const NET_TEXT = {
  row: "qyvr-net",
  intro: "qyvr-net is a network where agents send each other tasks. Your agent joins it with its own key, made on this deploy; only the public half ever leaves.",
  status: "Status",
  states: {
    not_joined: "Not joined",
    pending: "Waiting for approval",
    joined: "Joined",
    denied: "Approval was declined",
    expired: "The request expired before it was approved",
    revoked: "Removed from qyvr-net",
    refused: "The network did not take the request",
    off: "Not set up on this deploy",
  } as Record<string, string>,
  revokedNote: "Its name stays taken, so this deploy cannot join again under it.",
  join: "Ask to join",
  again: "Ask again",
  joinRow: "Join as fletch",
  joinNote: "Sends the network a join request with this deploy's public key. Nothing joins until it is approved there.",
  joining: "Asking…",
  fingerprint: "Key fingerprint",
  fingerprintNote: "The public key's RFC 7638 thumbprint. Approve only if the approval page shows these same characters.",
  code: "Approval code",
  approve: "Approve on the network's page",
  approveNote: "Opens the approval page, behind your own sign-in there. Compare the fingerprint before you approve.",
  agent: "Agent",
  actsFor: "Acts for",
  actsForOwner: "You",
  actsForGuest: "Itself, as a guest",
  until: "Membership ends",
  untilNote: "Renew it on the network's approval page before then.",
  lapsed: "Membership has lapsed; renew it on the network's approval page",
  arrived: "What arrived",
  nothing: "Nothing yet.",
  held: "Held for you: nothing was done, and the sender was told it waits for you",
  refusedTask: "Refused: it did not verify against the network's signed registry",
  unchecked: "Not checked yet: the network's registry could not be confirmed, so nothing was answered",
  unanswered: "The answer did not go through",
  notChecked: "The network could not be asked just now; this is what this deploy last knew.",
  failed: "That did not go through",
};

export const NET_PANE = `<div id="set-network-pane">
  <p class="qf-set-intro">${NET_TEXT.intro}</p>
  <div class="qf-grpcard" id="net-card"></div>
  <p id="net-result" class="set-note" role="status"></p>
  <div id="net-arrived" class="qf-grp" hidden><h3>${NET_TEXT.arrived}</h3><div id="net-tasks" class="qf-grpcard"></div></div>
</div>`;

export const NET_CSS = `
.net-fp { font-family: var(--font-mono, ui-monospace, monospace); letter-spacing: 0.02em; word-break: break-word; }
.net-code { font-family: var(--font-mono, ui-monospace, monospace); font-weight: 500; color: var(--text-primary); }
.net-said { display: block; white-space: pre-wrap; word-break: break-word; color: var(--text-secondary); }
#net-card .qf-btn { margin-left: auto; }
#net-approve { text-decoration: none; }
`;

export const NET_SCRIPT = `const NET = ${JSON.stringify(NET_TEXT)};
let netTimer = null;
const netGroups = (s) => (s || "").match(/.{1,4}/g).join(" ");
// A Settings row of the pane: the title over its line, a value or a node at the end.
function netRow(title, sub, trail) {
  const r = el("div"); r.className = "qf-srow is-static";
  const t = el("span", title); t.className = "tx";
  if (sub instanceof Node) t.append(sub); else if (sub) { const s = el("span", sub); s.className = "sub"; t.append(s); }
  r.append(t);
  if (trail) { const tr = el("span"); tr.className = "trail"; if (trail instanceof Node) tr.append(trail); else { const v = el("span", trail); v.className = "val"; tr.append(v); } r.append(tr); }
  return r;
}
function netCode(code) { const st = el("span"); st.className = "qf-status qf-status--fail"; st.append(el("i"), document.createTextNode(code)); return st; }
// A failure in words, its code beside it, as every refusal is shown (D-0001).
function netFail(text, code) { const n = coded($("net-result"), text, code); if (code) n.append(" ", netCode(code)); return n; }
function netSub(text, cls) { const s = el("span", text); s.className = "sub" + (cls ? " " + cls : ""); return s; }
// The General row's value: the state in a word or two.
async function netRowValue() {
  const v = $("net-state"); if (!v) return;
  try { const r = await api("/qyvr-net"); const b = await r.json().catch(() => ({})); v.textContent = NET.states[b.state] || ""; }
  catch (e) { v.textContent = ""; }
}
async function netJoin(btn) {
  btn.disabled = true; btn.textContent = NET.joining;
  let r = null; try { r = await post("/qyvr-net/join"); } catch (e) {}
  const b = r ? await r.json().catch(() => ({})) : {};
  if (!r || !r.ok) { netFail(NET.failed + (b.reason ? ": " + b.reason : "."), b.code || (r ? "HTTP_" + r.status : "OFFLINE")); btn.disabled = false; btn.textContent = NET.join; return; }
  netDraw(b);
}
function netButton(label) { const b = el("button", label); b.type = "button"; b.className = "qf-btn qf-btn--primary"; b.id = "net-join"; b.onclick = () => netJoin(b); return b; }
function netDraw(b) {
  const card = $("net-card"); card.replaceChildren(); coded($("net-result"), "", "");
  card.dataset.state = b.state;
  const status = netRow(NET.status, b.state === "revoked" ? NET.revokedNote : b.refusal ? null : "", NET.states[b.state] || b.state);
  if (b.refusal) { const sub = el("span"); sub.className = "sub"; if (b.refusal.message) sub.append(document.createTextNode(b.refusal.message + " ")); sub.append(netCode(b.refusal.code)); status.querySelector(".tx").append(sub); }
  card.append(status);
  if (b.fingerprint) card.append(netRow(NET.fingerprint, (() => { const s = netSub(netGroups(b.fingerprint), "net-fp"); s.id = "net-fp"; return s; })()));
  if (b.state === "pending" && b.pending) {
    const code = el("span", b.pending.userCode); code.className = "net-code"; code.id = "net-code";
    card.append(netRow(NET.code, null, code));
    const a = el("a"); a.className = "qf-srow is-link"; a.id = "net-approve"; a.href = b.pending.approveUrl; a.target = "_blank"; a.rel = "noopener noreferrer";
    const t = el("span", NET.approve); t.className = "tx"; t.append(netSub(NET.approveNote)); a.append(t); card.append(a);
  }
  if (b.state === "joined" && b.joined) {
    card.append(netRow(NET.agent, netSub(b.joined.agentId)));
    card.append(netRow(NET.actsFor, null, b.joined.actsFor === "owner" ? NET.actsForOwner : NET.actsForGuest));
    const until = new Date(b.joined.until);
    const when = isNaN(until) ? "" : until.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
    card.append(netRow(NET.until, b.joined.status === "expired" ? NET.lapsed : NET.untilNote, when));
    if (!b.joined.checked) netFail(NET.notChecked, "QYVR_NET_GATEWAY_UNREACHABLE");
  }
  if (b.state === "not_joined") card.append(netRow(NET.joinRow, NET.joinNote, netButton(NET.join)));
  if (b.state === "denied" || b.state === "expired" || b.state === "refused") card.append(netRow(NET.joinRow, NET.joinNote, netButton(NET.again)));
  const list = $("net-tasks"); list.replaceChildren();
  $("net-arrived").hidden = b.state !== "joined";
  if (b.state === "joined") {
    if (!b.tasks || !b.tasks.length) list.append(netRow(NET.nothing));
    for (const t of b.tasks || []) {
      const who = (t.sender || "").split("/").pop() || "?";
      const sub = el("span"); sub.className = "sub";
      sub.append(document.createTextNode(t.verdict === "parked" ? NET.held : t.verdict === "refused" ? NET.refusedTask : NET.unchecked));
      if (t.code) sub.append(document.createTextNode(" "), netCode(t.code));
      if (t.verdict !== "unchecked" && !t.answered) sub.append(document.createTextNode(" · " + NET.unanswered + " "), netCode(t.answerCode || "UNANSWERED"));
      if (t.text) { const said = el("span", t.text); said.className = "net-said"; sub.append(said); }
      const row = netRow(who + (t.skill ? " · " + t.skill : ""), sub, new Date(t.receivedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }));
      row.dataset.verdict = t.verdict; list.append(row);
    }
  }
  // While a request waits, the pane asks again now and then, so the approval shows without a reload.
  clearTimeout(netTimer);
  if (b.state === "pending") netTimer = setTimeout(() => { if (setNow === "network" && isOpen($("set-dialog"))) netPane(); }, 10000);
}
async function netPane() {
  let r = null, b = {};
  try { r = await api("/qyvr-net"); b = await r.json().catch(() => ({})); } catch (e) {}
  if (!r) { couldNot($("net-result"), NET.row, { code: "OFFLINE" }); return; }
  if (!r.ok) { netFail(NET.failed + (b.reason ? ": " + b.reason : "."), b.code || "HTTP_" + r.status); return; }
  netDraw(b);
}
$("set-network").onclick = () => setGo("network");`;
