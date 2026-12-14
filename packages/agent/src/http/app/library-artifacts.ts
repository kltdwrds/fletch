// The Library's artifacts (P4, B-P4-11, delta 5, 7, 12): the person's artifact records listed beside their files, read
// from `/app/library`'s `artifacts` (the record's own listing, `artifact_list`'s, so a page, an app and an audio piece
// are found alike). Web artifacts lists the pages and apps; All lists them with the documents and the audio pieces;
// Pinned, Recent and All take them as they take files. A page or app is a Card with its picture, opening the viewer at
// its address; an audio piece opens the Audio section, where its player and its removal are. A record's menu holds
// Rename, Pin, Share and Delete: Rename and Pin are the record's own changes, journaled as the person's; Share on an
// app is refused by name and raises no card (delta 7); Share on a page sends the person to ask in chat, where the
// `files.share` card names what goes public; Delete asks first and moves the record to the trash (delta 8).
//
// The script runs inside the page's one script after the Library's and the viewer's, so it shares that scope (`$`,
// `el`, `icon`, `go`, `post`, `coded`, `openMenu`, `closeMenu`, `libAgo`, `libSection`, `drawLib`, `library`,
// `libMenuFor`, `ART_PATH`), and wraps the Library's card menu for a record.

export const LIBRARY_ARTIFACTS_TEXT = {
  page: "Web page",
  app: "App",
  audio: "Audio",
  share: "Share",
  shareApp: "An app has no public link: only a web page can be shared.",
  // Share on a page; the key keeps its name because T-P4-11's planted test swaps the expression that reads it.
  shareSoon: "To share this page publicly, ask in chat. You'll see what goes public on a card before anything is shared.",
  deleteTitle: "Delete this artifact?",
  deleteBody: "It goes to the trash for 30 days with its versions and any saved data, and its public link ends. You can restore it until then.",
  deleteBuilding: "It's still being built. Stop the build first, or delete it once it's done.",
  notDone: "That did not go through. Try again.",
  records: "your web artifacts and audio",
};

export const LIBRARY_ARTIFACTS_SCRIPT = `const LART = ${JSON.stringify(LIBRARY_ARTIFACTS_TEXT)};
// \`libRecs\` is null when the records could not be read: a section that lists them then says so, never an empty state.
let libRecs = [], libRecsCode = "", artPicked = null;
// A record as the Library's lists take an item: \`lk\` its section kind, \`web\` for a page or an app, \`piece\` for audio.
const artItems = () => (libRecs || []).map((r) => ({ rec: r, lk: r.kind === "audio" || r.kind === "episode" ? "piece" : "web", updated_at: r.updatedAt, pinned: r.pinned }));
function libName(f) { return f.rec ? f.rec.name : baseOf(f.path); }
const artKindWord = (r) => r.kind === "web_fullstack" ? LART.app : r.kind === "web_static" ? LART.page : LART.audio;
const artMeta = (r) => artKindWord(r) + " · " + libAgo(r.updatedAt) + (r.pinned ? " · " + LIB.pinned : "");
function artOpen(r) { if (r.slug) go(ART_PATH + encodeURIComponent(r.slug)); else { libSection = "audio"; drawLib(); } }
function artGlyph(r, tier) { if (r.slug) return icon("globe", tier); const s = $("lib-pick-audio").querySelector("svg").cloneNode(true); s.setAttribute("class", "ico ico-" + tier); return s; }
// A record's Card (or its row in the list view): the picture of its live version where it has one.
function artTile(f, grid) {
  const r = f.rec, wrap = el("div"), open = el("button"), nm = el("span", r.name);
  wrap.dataset.artifact = r.slug || r.id; wrap.dataset.kind = r.kind; nm.className = "nm";
  open.onclick = () => artOpen(r);
  if (grid) {
    wrap.className = "cardwrap lib-rec lib-k-" + f.lk; open.className = "qf-lcard";
    const th = el("span"), ft = el("span"), tile = el("span"), cap = el("span"), mt = el("span", artMeta(r));
    th.className = "th"; ft.className = "ft"; tile.className = "ic"; cap.className = "lib-cap"; mt.className = "mt";
    if (r.slug && r.liveVersion !== null) { const img = el("img"); img.alt = ""; img.className = "lib-art-pv"; img.onerror = () => img.remove(); img.src = "/app/artifacts/" + encodeURIComponent(r.slug) + "/preview"; th.append(img); }
    tile.append(artGlyph(r, "sm")); cap.append(nm, mt); ft.append(tile, cap); open.append(th, ft); wrap.append(open);
  } else {
    wrap.className = "qf-file lib-row lib-rec"; open.className = "nm";
    const tile = el("span"), kind = el("span", artKindWord(r)), when = el("span", libAgo(r.updatedAt) + (r.pinned ? " · " + LIB.pinned : ""));
    tile.className = "tile"; tile.append(artGlyph(r, "sm")); kind.className = when.className = "m";
    open.append(tile, nm); wrap.append(open, kind, when);
  }
  // An audio piece's menu is the Audio section's, beside its player.
  if (r.slug) {
    const b = el("button"); b.className = grid ? "qf-ibtn qf-ibtn--glass cmore" : "qf-ibtn qf-ibtn--28"; b.append(icon("dots", "xs"));
    b.setAttribute("aria-label", LIB.moreFor + r.name); b.setAttribute("aria-haspopup", "menu"); b.setAttribute("aria-expanded", "false");
    b.onclick = (e) => { if (e && e.stopPropagation) e.stopPropagation(); libMenuFor(f, b); };
    wrap.append(b);
  }
  return wrap;
}
{ const base = drawLib; drawLib = function () {
  base();
  const kinds = LIB_SECT[libSection].kinds, lists = !!kinds && (kinds.includes("web") || kinds.includes("piece"));
  if (libRecs === null && lists) { couldNot($("lib-note"), LART.records, { code: libRecsCode }); $("lib-empty").hidden = true; }
  else if (libRecs === null && $("lib-note").dataset.code === libRecsCode) coded($("lib-note"), "", "");
}; }
// Share in a record's menu, made on first use with the link glyph the file viewer's Copy link carries.
let artLibShare = null;
function artShareItem() {
  if (!artLibShare) {
    artLibShare = el("button"); artLibShare.className = "qf-menu-item"; artLibShare.setAttribute("role", "menuitem"); artLibShare.id = "lib-share";
    artLibShare.append($("viewer-share").querySelector("svg").cloneNode(true), el("span", LART.share));
    artLibShare.onclick = () => { if (!artPicked) return; const app = artPicked.kind === "web_fullstack"; coded($("lib-menu-note"), app ? LART.shareApp : LART.shareSoon, app ? "ARTIFACT_SHARE_STATIC_ONLY" : ""); };
    $("lib-homes").append(artLibShare);
  }
  return artLibShare;
}
// The card menu: a file's as it was; a record's with Share beside Rename, Pin and Delete.
{ const base = libMenuFor; libMenuFor = function (f, anchor) {
  if (!f.rec) { artPicked = null; return base(f, anchor); }
  artPicked = f.rec; libPicked = null;
  $("lib-pin-label").textContent = f.rec.pinned ? LIB.unpin : LIB.pin;
  $("lib-rename-form").hidden = true; coded($("lib-menu-note"), "", "");
  openMenu(anchor, [$("lib-rename"), $("lib-rename-form"), $("lib-pin"), artShareItem(), $("lib-menu-sep"), $("lib-delete"), $("lib-menu-note")]);
}; }
async function artChange(what, body) {
  const r = await post("/app/artifacts/" + encodeURIComponent(artPicked.slug) + "/" + what, body);
  const b = await r.json().catch(() => ({}));
  if (r.ok && b.ok !== false) { closeMenu(); library(); } else coded($("lib-menu-note"), LART.notDone, b.code || "HTTP_" + r.status);
}
{ const base = $("lib-rename").onclick; $("lib-rename").onclick = () => { if (!artPicked) return base(); $("lib-rename-form").hidden = false; $("lib-rename-to").value = artPicked.name; }; }
{ const base = $("lib-rename-form").onsubmit; $("lib-rename-form").onsubmit = (e) => { if (!artPicked) return base(e); if (e && e.preventDefault) e.preventDefault(); return artChange("rename", { name: $("lib-rename-to").value }); }; }
{ const base = $("lib-pin").onclick; $("lib-pin").onclick = () => (artPicked ? artChange("pin", { pinned: !artPicked.pinned }) : base()); }
// Delete asks first, as a file's does, then moves the record to the trash (delta 8).
{ const base = $("lib-delete").onclick; $("lib-delete").onclick = () => {
  if (!artPicked) return base();
  const r0 = artPicked; closeMenu();
  confirmDialog(LART.deleteTitle, LART.deleteBody, { label: LIB.delete, run: async () => {
    const r = await post("/app/artifacts/" + encodeURIComponent(r0.slug) + "/delete", {});
    const b = await r.json().catch(() => ({}));
    if (r.ok && b.ok !== false) library(); else coded($("lib-note"), b.code === "ARTIFACT_BUILDING" ? LART.deleteBuilding : LART.notDone, b.code || "HTTP_" + r.status);
  } });
}; }
`;

/** A record's picture fills its Card's thumbnail; its tile is coloured by kind, as a file's is, with its glyph on it. */
export const LIBRARY_ARTIFACTS_CSS = `
.qf-lcard .th > img.lib-art-pv { width: 100%; height: 100%; object-fit: cover; object-position: top; display: block; }
.lib-rec .ic, .lib-rec .tile { display: flex; align-items: center; justify-content: center; background: var(--blue-500); color: var(--text-white); }
.lib-rec[data-kind="web_fullstack"] .ic, .lib-rec[data-kind="web_fullstack"] .tile { background: var(--indigo-650); }
.lib-rec.lib-k-piece .ic, .lib-rec.lib-k-piece .tile { background: var(--gray-500); }
.lib-k-piece .th { background: linear-gradient(180deg, var(--gray-025), var(--gray-200)); }
`;
