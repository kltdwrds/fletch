// What the person attached, drawn as Muse draws it (chat core; captures p11-files/uat/muse/step-10-upload.png and
// p13-voice-audio/uat/muse/step-1-attached.png): each attachment its own item above the person's words, an image as
// itself and any other file as its name and kind, and never the model's `[attachment <id>] …` line in their bubble.
// The chat sends the ids apart from the words (`personWords` in chat/history.ts); the names and kinds are the
// person's own rows', read with each one's short-lived signed link (`GET /app/attachments/<id>/link`), which shows an
// image. A send's own files are drawn from what the page staged, at once, and uploaded then.
// The agent's replies are Markdown in its bubble (`linked`, thread-work.ts); their rules are here too.
// The script runs inside the chat's (CHAT_SCRIPT interpolates it), so it shares that scope: `add`, `el`, `icon`.

export const ATTACHED_TEXT = {
  /** An attachment whose row the person's list no longer holds. */
  unknown: "Attachment",
  image: "Image",
  uploading: "Uploading",
};

export const ATTACHED_CSS = `#log > .m.you > .qf-bubble:empty { display: none; }
#log .qf-attached { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: flex-end; gap: 6px; max-width: 100%; }
#log .qf-att { display: flex; align-items: center; gap: 12px; min-width: 0; max-width: 320px; padding: 12px 20px 12px 12px; border-radius: 22px; background: var(--fill-secondary-elevated); color: var(--text-primary); }
#log .qf-att .tile { display: grid; place-items: center; flex: none; width: 40px; height: 40px; border-radius: 12px; background: var(--fill-primary); }
#log .qf-att .nm { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 500 15px/20px var(--font-sans); }
#log .qf-att .kd { display: block; font-size: 13px; line-height: 18px; color: var(--text-secondary); }
#log .qf-att--image { padding: 0; background: transparent; }
#log .qf-att, #attached .chip .pic { position: relative; }
#log .qf-att > .qf-spinner, #attached .chip .pic > .qf-spinner { position: absolute; left: 50%; top: 50%; margin: -10px 0 0 -10px; }
#log .qf-att[aria-busy="true"] img, #attached .chip[aria-busy="true"] img { opacity: 0.5; }
#attached .chip:has(.pic) { display: inline-flex; align-items: center; gap: 8px; }
#attached .chip .pic { display: block; flex: none; margin: -4px 0 -4px -6px; }
#attached .chip .pic img { display: block; width: 40px; height: 40px; border-radius: 10px; object-fit: cover; }
#log .qf-att--image img { display: block; max-width: min(240px, 60vw); max-height: 240px; border-radius: 18px; object-fit: cover; }
#log .qf-made { display: block; width: fit-content; max-width: 100%; }
#log .qf-made img { display: block; width: min(360px, 80vw); aspect-ratio: 1; border-radius: 18px; object-fit: cover; background: var(--fill-primary); }
#log .m.agent .qf-bubble > :first-child { margin-top: 0; }
#log .m.agent .qf-bubble > :last-child { margin-bottom: 0; }
#log .m.agent .qf-bubble p, #log .m.agent .qf-bubble blockquote { margin: 0 0 8px; }
#log .m.agent .qf-bubble :is(h1, h2, h3, h4, h5, h6) { margin: 12px 0 6px; font: 600 16px/22px var(--font-sans); }
#log .m.agent .qf-bubble :is(ul, ol) { margin: 0 0 8px; padding-left: 22px; white-space: normal; }
#log .m.agent .qf-bubble li { white-space: pre-line; }
#log .m.agent .qf-bubble li + li { margin-top: 4px; }
#log .m.agent .qf-bubble blockquote { padding-left: 10px; border-left: 3px solid var(--fill-primary); color: var(--text-secondary); }
#log .m.agent .qf-bubble code { padding: 1px 4px; border-radius: 6px; background: var(--fill-primary); font: 13px/18px var(--font-mono, ui-monospace, monospace); }
#log .m.agent .qf-bubble pre { margin: 0 0 8px; padding: 10px 12px; overflow-x: auto; border-radius: 12px; background: var(--fill-primary); white-space: pre; font: 13px/18px var(--font-mono, ui-monospace, monospace); }`;

export const ATTACHED_SCRIPT = `const ATTACHED = ${JSON.stringify(ATTACHED_TEXT)};
// An attachment's row and a short-lived link to it, by its id alone (\`GET /app/attachments/<id>/link\`); null when the
// person may no longer open it, drawn as "Attachment".
function attachMeta(id) {
  return getJson("/app/attachments/" + encodeURIComponent(id) + "/link").then((r) => (r && r.attachment ? Object.assign({}, r.attachment, { url: r.url }) : null), () => null);
}
// Each attachment its own item above the person's words; \`local\` is a send's staged files, drawn from the page's own
// copy so the item shows before anything is read back, with a spinner over it until its upload is in (\`done\`).
function attachedItems(d, ids, local) {
  const rows = local ? local.map((s) => ({ id: s.id, own: s })) : (ids || []).map((id) => ({ id }));
  if (!rows.length) return;
  const box = el("div"); box.className = "qf-attached";
  for (const { id, own } of rows) {
    const item = el("div"); item.className = "qf-att"; if (id) item.dataset.attachment = id; box.append(item);
    const draw = (a) => {
      const name = a ? a.name : ATTACHED.unknown, mime = (a && a.mime) || "";
      // An image still uploading with no copy the browser can draw (HEIC) is drawn as a file until it has an id.
      if (/^image\\//.test(mime) && (a.url || id)) {
        const img = el("img"); img.alt = name; item.className = "qf-att qf-att--image"; item.append(img);
        if (a.url) img.src = a.url;
        else getJson("/app/attachments/" + encodeURIComponent(id) + "/link").then((r) => { if (r && r.url) img.src = r.url; }, () => {});
        return;
      }
      const tile = el("span"); tile.className = "tile"; tile.append(icon("file", "sm"));
      const label = el("span"); const nm = el("span", name); nm.className = "nm"; const kd = el("span", a ? libType(name) : ""); kd.className = "kd";
      label.append(nm, kd); item.append(tile, label);
    };
    if (own) draw({ name: own.name, mime: own.mime, url: own.url });
    else attachMeta(id).then(draw);
    if (own && !own.ready && own.done) {
      const spin = spinner(); item.setAttribute("aria-busy", "true"); item.append(spin);
      own.done.then(() => { spin.remove(); item.setAttribute("aria-busy", "false"); if (own.id) item.dataset.attachment = own.id; });
    }
  }
  d.insertBefore(box, d.bubble || null);
}
// A file chosen or pasted into the composer (M24.3), staged as a chip with the page's own preview of an image; nothing
// leaves the page until the person sends (chat core: Muse uploads on send). The chat's state it reads (\`staged\`,
// \`ATTACH\`) is declared in its script and read only when a file is chosen.
function stage(file, pasted) {
  const s = { file, pasted, id: null, name: file.name || "pasted image", ready: false, done: null, going: false, mime: file.type || "", url: /^image\\/(png|jpeg|gif|webp)$/.test(file.type || "") && URL.createObjectURL ? URL.createObjectURL(file) : null };
  s.chip = el("span"); s.chip.className = "qf-chip chip";
  if (s.url) { const pic = el("img"); pic.src = s.url; pic.alt = ""; s.thumb = el("span"); s.thumb.className = "pic"; s.thumb.append(pic); s.chip.append(s.thumb); }
  // type=button: an untyped button in the form is its default, so Enter in the composer would press it and drop the file.
  const x = el("button", "×"); x.type = "button"; x.setAttribute("aria-label", ATTACH.remove);
  x.onclick = () => { staged = staged.filter((o) => o !== s); s.chip.remove(); drawStaged(); if (s.url) URL.revokeObjectURL(s.url); };
  s.x = x; s.chip.append(s.name, x);
  $("attached").append(s.chip); staged.push(s); drawStaged();
}
// A staged file's upload, started by the send that carries it and once only; \`done\` settles when it is in or refused.
function upload(s) {
  if (s.done) return s.done;
  s.done = (async () => {
    s.chip.setAttribute("aria-busy", "true");
    const fd = new FormData(); fd.append("file", s.file, s.file.name || "pasted.png"); if (s.pasted) fd.append("pasted", "1");
    let r = null, b = {};
    try { r = await api("/app/attachments", { method: "POST", body: fd }); b = await r.json().catch(() => ({})); } catch (e) {}
    s.chip.setAttribute("aria-busy", "false");
    if (r && r.ok && b.attachment) { s.id = b.attachment.id; s.name = b.attachment.name; s.ready = true; return; }
    // Refused or lost: said in the route's words on the chip, with its code; the message it was on does not go.
    staged = staged.filter((o) => o !== s);
    s.chip.replaceChildren(); coded(s.chip, (b && b.words) || ATTACH.failed, (b && b.code) || (r ? "HTTP_" + r.status : "DOWN")); s.chip.className = "qf-chip chip refused"; s.chip.append(s.x);
    drawSend();
  })();
  return s.done;
}
// The design system's spinner, over an image or file until its upload is in; said as "Uploading" to a screen reader.
function spinner() { const s = el("span"); s.className = "qf-spinner"; s.setAttribute("role", "status"); s.setAttribute("aria-label", ATTACHED.uploading); return s; }
// A picture the agent generated (D-0029): a link card of kind \`image\` whose \`href\` is its file, drawn as the picture
// on the person's own signed read link and opening the file in the Library; its description is the image's alt text.
function imageItem(c, where) {
  const path = c.href.slice(6), a = el("a"); a.className = "qf-made"; a.dataset.link = c.id; a.dataset.kind = "image";
  a.href = "/library/files/" + path.split("/").map(encodeURIComponent).join("/");
  const img = el("img"); img.alt = c.text; libLinkInto(img, "src", path); a.append(img);
  drawOnce(a, where, "link", c.id);
}
// The person's message as the chat said it (history, turn_started, queued): their words and what they attached.
function addYou(cls, text, ids, live) { const d = add(cls, text || "", live); attachedItems(d, ids); return d; }
`;
