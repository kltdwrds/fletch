// The artifact viewer (P4, B-P4-06, delta 4): an artifact has its address, `/library/artifacts/<slug>`, drawn as the
// Library with its viewer open, the file viewer's head (the title, More and Close) over the artifact's own page. The
// page runs in a frame with `sandbox="allow-scripts"` and no `allow-same-origin`: its script draws, its origin is
// opaque, so it reads no cookie, reaches no parent and calls no `/app` route with the session; the page's response is
// sandboxed by its own header too (`artifact-routes.ts`). The frame names the version the record said was live, so a
// reload shows that version. More holds Versions and Share. Versions lists each version newest first with its time and
// the request that made it; choosing an older one restores it, which moves the live pointer and adds no version
// (B-P4-09, delta 6), and the frame then shows it. Share on a page sends the person to ask in chat, where the
// `files.share` card names what goes public (delta 7); on an app it says an app has no public link. The card a verified build leaves (`artifactCard`) is drawn from the record now: its name and the live version's
// picture, opening this address in the app. An app's page calls its declared actions through `fletch.action`, which
// posts to this window: only a message from the open frame is taken, it is sent to the app's action route as the
// person's, and the answer goes back to that frame alone (delta 9).
//
// A deleted artifact's address, and an old card that opens it, say it was deleted: with Restore while the trash holds
// it, and with nothing to offer once it is purged (B-P4-17, delta 8); never "not ready" or Try again.
//
// The script runs inside the page's one script after the Library's, so it shares that scope (`$`, `el`, `icon`, `go`,
// `hist`, `here`, `pageAt`, `getJson`, `coded`, `openMenu`, `closeMenu`, `drawOnce` and the Library's viewer).

export const ARTIFACT_TEXT = {
  share: "Share",
  versions: "Versions",
  version: "Version",
  live: "live",
  restore: "Restore version",
  notRestored: "That version couldn't be restored. Try again in a moment.",
  reading: "Opening…",
  notFound: "This artifact isn't in your Library.",
  deleted: "This artifact was deleted. It's in the trash, so you can still restore it.",
  purged: "This artifact was deleted, and it's no longer in the trash.",
  undelete: "Restore",
  notUndeleted: "It couldn't be restored. Try again in a moment.",
  noVersion: "This page has no finished version yet.",
  unreadable: "This page couldn't be opened. Try again in a moment.",
  shareAsk: "To share this page publicly, ask in chat. You'll see what goes public on a card before anything is shared.",
  shareApp: "An app has no public link: only a web page can be shared.",
};

/** A version in Versions: what choosing it does on its first line, its time and request on up to two more. */
export const ARTIFACT_VIEWER_CSS = `
#menu .qf-menu-item.art-version { height: auto; min-height: 36px; align-items: flex-start; }
#menu .art-version .qf-menu-lead { padding-top: 2px; }
#menu .art-version .qf-lbl { white-space: normal; }
#menu .art-version .art-what { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: 12px; line-height: 16px; color: var(--text-secondary); }
`;

/** The address of an artifact, as the router's `artifacts` collection reads it. */
export const ARTIFACT_PATH = "/library/artifacts/";

export const ARTIFACT_VIEWER_SCRIPT = `const ART = ${JSON.stringify(ARTIFACT_TEXT)}, ART_PATH = ${JSON.stringify(ARTIFACT_PATH)};
let artOpened = null;
const artPath = (slug) => ART_PATH + encodeURIComponent(slug);
const isArt = (path) => { const p = pageAt(path.split(/[?#]/)[0]); return !!p && p.row.name === "artifacts"; };
const artWords = (code) => code === "ARTIFACT_NOT_FOUND" ? ART.notFound : code === "ARTIFACT_DELETED" ? ART.deleted : code === "ARTIFACT_PURGED" ? ART.purged : code === "ARTIFACT_VERSION_NOT_FOUND" ? ART.noVersion : ART.unreadable;
// A deleted artifact's address (B-P4-17): it says so, and offers Restore only while the trash holds it.
function artGone(slug, code) {
  coded($("viewer-note"), artWords(code), code || "");
  if (code !== "ARTIFACT_DELETED") return;
  const b = el("button", ART.undelete); b.className = "qf-btn qf-btn--secondary"; b.id = "art-undelete";
  b.onclick = async () => {
    b.disabled = true;
    const r = await post("/app/artifacts/" + encodeURIComponent(slug) + "/untrash", {});
    const out = await r.json().catch(() => ({}));
    if (artOpened !== slug) return;
    if (r.ok && out.ok !== false) { $("viewer-body").replaceChildren(); artShow(slug); } else { b.disabled = false; coded($("viewer-note"), ART.notUndeleted, out.code || "HTTP_" + r.status); }
  };
  $("viewer-body").replaceChildren(b);
}
// More's items for an artifact: Versions, and Share, which raises no card here (delta 7). Share is made on first use, once the shell's script has run, with the link glyph the file viewer's Copy link carries.
let artShare = null;
function artMenu() {
  if (!artShare) {
    artShare = el("button"); artShare.className = "qf-menu-item"; artShare.setAttribute("role", "menuitem"); artShare.id = "art-share";
    artShare.append($("viewer-share").querySelector("svg").cloneNode(true), el("span", ART.share));
    artShare.onclick = () => { closeMenu(); const app = $("viewer").dataset.kind === "web_fullstack"; coded($("viewer-note"), app ? ART.shareApp : ART.shareAsk, app ? "ARTIFACT_SHARE_STATIC_ONLY" : ""); };
    $("viewer-share").parentNode.append(artShare);
  }
  return [{ label: ART.versions, glyph: "clock", run: artVersions }, artShare];
}
// Versions: the record read again, each version as one item, the live one checked and the others restoring.
async function artVersions() {
  const slug = artOpened;
  let s;
  try { s = (await getJson("/app/artifacts/" + encodeURIComponent(slug))).status; }
  catch (e) { if (artOpened === slug) coded($("viewer-note"), artWords(e && e.code), (e && e.code) || ""); return; }
  if (artOpened !== slug) return;
  openMenu($("viewer-more"), s.versions.map((v) => {
    const b = el("button"), lead = el("span"), lbl = el("span"), what = el("span", libAgo(v.verifiedAt) + " · " + v.request);
    b.className = "qf-menu-item art-version"; b.setAttribute("role", "menuitem"); b.dataset.version = String(v.n);
    lead.className = "qf-menu-lead"; lead.append(icon(v.live ? "check" : "restore", "xs"));
    lbl.className = "qf-lbl"; what.className = "art-what";
    lbl.append(el("span", v.live ? ART.version + " " + v.n + " · " + ART.live : ART.restore + " " + v.n), what);
    b.append(lead, lbl);
    b.onclick = () => { closeMenu(); if (!v.live) artRestore(slug, v.n); };
    return b;
  }));
}
async function artRestore(slug, n) {
  const r = await post("/app/artifacts/" + encodeURIComponent(slug) + "/restore", { n });
  const b = await r.json().catch(() => ({}));
  if (artOpened !== slug) return;
  if (!r.ok || b.ok === false) return void coded($("viewer-note"), ART.notRestored, b.code || "HTTP_" + r.status);
  artShow(slug);
}
// The viewer on an artifact's address: the record first, then its live version in the sandboxed frame. The record is
// read again on every visit, so a page opened again after a later build (or a restore) shows the version now live; a
// frame already on that version is kept as it is.
async function artShow(slug) {
  const kept = artOpened === slug ? $("viewer-body").querySelector("iframe") : null;
  if (!kept) closeViewer();
  closeLibPop(); artOpened = slug;
  $("lib-list-view").hidden = true; $("viewer").hidden = false; $("viewer").dataset.artifact = slug;
  $("viewer").toggleAttribute("data-doc", false); $("doc-tools").hidden = true;
  const body = $("viewer-body"); body.className = "lib-art";
  if (!kept) { $("viewer-title").textContent = slug; coded($("viewer-note"), ART.reading, ""); body.replaceChildren(); }
  let s;
  try { s = (await getJson("/app/artifacts/" + encodeURIComponent(slug))).status; }
  catch (e) { if (artOpened === slug) artGone(slug, e && e.code); return; }
  if (artOpened !== slug) return;
  $("viewer-title").textContent = s.name; $("viewer").dataset.kind = s.kind;
  if (s.liveVersion === null) { coded($("viewer-note"), ART.noVersion, "ARTIFACT_VERSION_NOT_FOUND"); return; }
  coded($("viewer-note"), "", "");
  if (kept && kept.isConnected && kept.dataset.version === String(s.liveVersion)) return;
  body.replaceChildren();
  const fr = el("iframe"); fr.setAttribute("sandbox", "allow-scripts"); fr.setAttribute("title", s.name); fr.setAttribute("referrerpolicy", "no-referrer");
  fr.dataset.version = String(s.liveVersion);
  // The frame's key, in its address: an app's shim sends it with each action, so only this document's actions are relayed.
  fr.dataset.key = crypto.randomUUID();
  fr.src = "/app/artifacts/" + encodeURIComponent(slug) + "/frame?v=" + s.liveVersion + "#" + fr.dataset.key;
  body.append(fr);
}
window.addEventListener("message", async (e) => {
  const fr = document.querySelector("#viewer-body iframe"), d = e.data, slug = artOpened;
  if (!slug || !fr || e.source !== fr.contentWindow || e.origin !== "null" || !d || d.fletch !== "action" || d.key !== fr.dataset.key || typeof d.name !== "string") return;
  let out;
  try {
    const res = await post("/app/artifacts/" + encodeURIComponent(slug) + "/actions/" + encodeURIComponent(d.name), { args: d.args && typeof d.args === "object" ? d.args : {} });
    const b = await res.json().catch(() => ({ code: "BAD_ANSWER" }));
    out = res.ok && b.ok ? { ok: true, result: b.result } : { ok: false, code: b.code || "HTTP_" + res.status, reason: b.reason || "" };
  } catch (err) { out = { ok: false, code: "ARTIFACT_UNAVAILABLE", reason: "the app could not be reached" }; }
  if (fr.isConnected && artOpened === slug) fr.contentWindow.postMessage({ fletch: "action-result", id: d.id, ...out }, "*");
});
{ const base = closeViewer; closeViewer = function () { artOpened = null; delete $("viewer").dataset.artifact; delete $("viewer").dataset.kind; base(); }; }
{ const base = $("viewer-back").onclick; $("viewer-back").onclick = () => { if (artOpened && isArt(here())) hist(() => history.back()); else if (artOpened) closeViewer(); else base(); }; }
{ const base = $("viewer-more").onclick; $("viewer-more").onclick = () => { if (artOpened) openMenu($("viewer-more"), artMenu()); else base(); }; }
// A verified build's card (delta 10): the name and the live version's picture, or the name alone where there is none.
function artifactCard(c, where) {
  const a = el("a"); a.className = "card link qf-linkcard has-preview"; a.dataset.link = c.id; a.href = c.href;
  a.onclick = (e) => { if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1)) return; if (e) e.preventDefault(); go(c.href); };
  const p = pageAt(c.href), tx = el("span"), nm = el("span", c.title); tx.className = "tx"; nm.className = "nm"; tx.append(nm);
  if (p && p.row.name === "artifacts") {
    const pv = el("span"), img = el("img"); pv.className = "pv"; img.alt = "";
    img.onerror = () => { pv.remove(); a.classList.remove("has-preview"); };
    img.src = "/app/artifacts/" + encodeURIComponent(p.id) + "/preview"; pv.append(img); a.append(pv);
  } else a.classList.remove("has-preview");
  a.append(tx);
  // The name is the record's now, so a rename shows on every card of it; the build's own name until that answers.
  if (p && p.row.name === "artifacts") getJson("/app/artifacts/" + encodeURIComponent(p.id)).then((r) => { if (r && r.status && r.status.name) nm.textContent = r.status.name; }).catch(() => {});
  drawOnce(a, where, "link", c.id);
}
`;
