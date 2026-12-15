// What the person attached, drawn as Muse draws it (chat core; captures p11-files/uat/muse/step-10-upload.png and
// p13-voice-audio/uat/muse/step-1-attached.png): each attachment its own item above the person's words, an image as
// itself and any other file as its name and kind, and never the model's `[attachment <id>] …` line in their bubble.
// The chat sends the ids apart from the words (`personWords` in chat/history.ts); the names and kinds are the
// person's own rows', read with each one's short-lived signed link (`GET /app/attachments/<id>/link`), which shows an
// image. A send's own files are drawn from what the page staged, at once.
// The agent's replies are Markdown in its bubble (`linked`, thread-work.ts); their rules are here too.
// The script runs inside the chat's (CHAT_SCRIPT interpolates it), so it shares that scope: `add`, `el`, `icon`.

export const ATTACHED_TEXT = {
  /** An attachment whose row the person's list no longer holds. */
  unknown: "Attachment",
  image: "Image",
};

export const ATTACHED_CSS = `#log > .m.you > .qf-bubble:empty { display: none; }
#log .qf-attached { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: flex-end; gap: 6px; max-width: 100%; }
#log .qf-att { display: flex; align-items: center; gap: 12px; min-width: 0; max-width: 320px; padding: 12px 20px 12px 12px; border-radius: 22px; background: var(--fill-secondary-elevated); color: var(--text-primary); }
#log .qf-att .tile { display: grid; place-items: center; flex: none; width: 40px; height: 40px; border-radius: 12px; background: var(--fill-primary); }
#log .qf-att .nm { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 500 15px/20px var(--font-sans); }
#log .qf-att .kd { display: block; font-size: 13px; line-height: 18px; color: var(--text-secondary); }
#log .qf-att--image { padding: 0; background: transparent; }
#log .qf-att--image img { display: block; max-width: min(240px, 60vw); max-height: 240px; border-radius: 18px; object-fit: cover; }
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
// copy so the item shows before anything is read back.
function attachedItems(d, ids, local) {
  if (!ids || !ids.length) return;
  const box = el("div"); box.className = "qf-attached";
  for (const id of ids) {
    const item = el("div"); item.className = "qf-att"; item.dataset.attachment = id; box.append(item);
    const own = local && local.find((s) => s.id === id);
    const draw = (a) => {
      const name = a ? a.name : ATTACHED.unknown, mime = (a && a.mime) || "";
      if (/^image\\//.test(mime)) {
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
  }
  d.insertBefore(box, d.bubble || null);
}
// The person's message as the chat said it (history, turn_started, queued): their words and what they attached.
function addYou(cls, text, ids, live) { const d = add(cls, text || "", live); attachedItems(d, ids); return d; }
`;
