// The Markdown renderer the Library's documents and the agent's replies in the chat share (chat core): nodes made from
// text, never markup, and a link drawn only to http(s) or mail. `opts.inline` draws a run of words in place of
// `mdInline` (the chat's draws a stored file's link as its card); `opts.breaks` keeps a paragraph's single line breaks,
// as a chat reply's words have them, where a document joins its lines with a space; `opts.bare` draws a reply that is
// one paragraph in place, with no paragraph around its words.
// String.raw keeps the regular expressions' backslashes as written; the renderer never uses a backtick, which is why
// the fence and the inline-code mark are built from `TICK`.
export const MARKDOWN_SCRIPT = String.raw`const TICK = String.fromCharCode(96);
// The words hook, when given, draws each run of plain words, the words inside a bold or an emphasis, and a [label](address)
// link (the chat's links and file cards); a code span is never passed to it, so an address in code stays code.
function mdInline(parent, s, words) {
  const re = new RegExp("(" + TICK + "[^" + TICK + "]+" + TICK + ")|(\\*\\*[^*]+\\*\\*)|(\\*[^*]+\\*)|(\\[[^\\]]+\\]\\([^)\\s]+\\))", "g");
  const run = (into, t) => { if (words) words(into, t); else into.append(el("span", t)); };
  const mark = (tag, t) => { const e = el(tag, words ? "" : t); if (words) words(e, t); parent.append(e); };
  let i = 0, m;
  while ((m = re.exec(s))) {
    if (m.index > i) run(parent, s.slice(i, m.index));
    const t = m[0];
    if (m[1]) parent.append(el("code", t.slice(1, -1)));
    else if (m[2]) mark("strong", t.slice(2, -2));
    else if (m[3]) mark("em", t.slice(1, -1));
    else if (words) words(parent, t);
    else {
      const k = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(t), text = k[1], href = k[2];
      if (/^(https?:\/\/|mailto:)/i.test(href)) { const a = el("a", text); a.href = href; a.setAttribute("rel", "noopener noreferrer"); a.setAttribute("target", "_blank"); parent.append(a); }
      else parent.append(el("span", text));
    }
    i = m.index + t.length;
  }
  if (i < s.length) run(parent, s.slice(i));
}
function mdRender(into, text, opts) {
  const inline = (opts && opts.inline) || mdInline, sep = opts && opts.breaks ? "\n" : " ";
  into.replaceChildren();
  const lines = text.split("\n");
  let i = 0, para = [], list = null, listOrdered = false, quote = [], blocks = 0, only = null;
  const put = (n) => { blocks++; into.append(n); };
  const flush = () => {
    if (para.length) { const p = el("p"); if (!blocks) only = para.join(sep); inline(p, para.join(sep)); put(p); para = []; }
    if (quote.length) { const q = el("blockquote"); inline(q, quote.join(sep)); put(q); quote = []; }
    if (list) { put(list); list = null; }
  };
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith(TICK + TICK + TICK)) {
      flush(); const code = []; i++;
      while (i < lines.length && !lines[i].startsWith(TICK + TICK + TICK)) code.push(lines[i++]);
      const pre = el("pre", code.join("\n")); put(pre); i++; continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    const li = /^\s*(?:[-*]|\d+\.)\s+(.*)$/.exec(line);
    const bq = /^>\s?(.*)$/.exec(line);
    if (h) { flush(); const e = el("h" + h[1].length); inline(e, h[2]); put(e); }
    else if (li) {
      if (para.length || quote.length) flush();
      const ordered = /^\s*\d+\./.test(line);
      // The list's kind is kept apart from its node: a browser element has no tag property (only the test page has one), so
      // reading it there ended the list at every item and numbered each one 1.
      if (list && listOrdered !== ordered) flush();
      if (!list) { list = el(ordered ? "ol" : "ul"); listOrdered = ordered; }
      const item = el("li"); inline(item, li[1]); list.append(item);
    }
    else if (bq) { if (para.length || list) flush(); quote.push(bq[1]); }
    else if (!line.trim()) flush();
    else { if (list || quote.length) flush(); para.push(line.trim()); }
    i++;
  }
  flush();
  // opts.bare (a chat reply): words that are one paragraph are drawn in the bubble itself, as a short reply is.
  if (opts && opts.bare && blocks === 1 && only !== null) { into.replaceChildren(); inline(into, only); }
}
`;
