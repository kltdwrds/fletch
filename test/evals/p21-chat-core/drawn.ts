// A reply as the chat draws it (B-P21-04), for a grader that has no browser: the shipped renderer (`MARKDOWN_SCRIPT`,
// `packages/agent/src/http/app/markdown.ts`) run over a small tree of plain objects in place of the page's DOM, with the
// options the chat's `linked` passes (`thread-work.ts`: `breaks`, `bare`, and a words hook). The hook draws a link as
// `linkRun` does: to an http(s) address an anchor, to a stored file (`storedFile`'s rule) its card under the file's own
// name, any other `[label](address)` left as written, and a bare http(s) address an anchor to itself. Pure, so a task
// that imports it loads under plain Node.
import { MARKDOWN_SCRIPT } from "../../../packages/agent/src/http/app/markdown.ts";

/** One drawn element: its tag, lower case (`fcard` for a stored file's card, `url` for a bare address), and its children in order, a string for a run of text. */
export interface Drawn {
  tag: string;
  children: Array<Drawn | string>;
  attrs: Record<string, string>;
}

const node = (tag: string, text?: unknown): Drawn & Record<string, unknown> => {
  const n: Drawn & Record<string, unknown> = {
    tag,
    children: text === undefined || text === "" ? [] : [String(text)],
    attrs: {},
    append(...xs: Array<Drawn | string>) {
      n.children.push(...xs);
    },
    replaceChildren() {
      n.children = [];
    },
    setAttribute(k: string, v: string) {
      n.attrs[k] = v;
    },
  };
  return n;
};

const LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)|(https?:\/\/(?:[^\s<>()[\]"`]|\([^\s<>()[\]"`]*\))+)/gi;

/** `storedFile`'s rule: the path a stored file's link names, or null. */
function storedFile(target: string): string | null {
  let path: string | null = null;
  if (target.startsWith("files/")) path = target.slice(6);
  else if (target.startsWith("/library/files/")) {
    try {
      path = target.slice(15).split("/").map(decodeURIComponent).join("/");
    } catch {
      return null;
    }
  }
  if (!path || path.split("/").some((s) => !s || s === "." || s === "..")) return null;
  return path;
}

/** `linkRun`'s links. */
function linkWords(into: Drawn & Record<string, unknown>, text: string) {
  const append = into.append as (...xs: Array<Drawn | string>) => void;
  let at = 0;
  for (const m of text.matchAll(LINK)) {
    if (m.index > at) append(node("span", text.slice(at, m.index)));
    at = m.index + m[0].length;
    if (m[3]) {
      // A sentence's closing punctuation stays words, not part of the address.
      const url = m[3].replace(/[.,;:!?*_~'\u2019\u2026]+$/, "");
      if (!/^https?:\/\/./i.test(url)) {
        append(m[0]);
        continue;
      }
      at = m.index + url.length;
      append(node("url", url));
      continue;
    }
    const href = m[2] as string;
    const file = storedFile(href);
    if (file) append(node("fcard", file.split("/").at(-1)));
    else if (/^https?:\/\//i.test(href)) {
      const a = node("a", m[1]);
      a.attrs.href = href;
      append(a);
    } else append(m[0]);
  }
  if (at < text.length) append(node("span", text.slice(at)));
}

const render = new Function("el", "linkWords", `${MARKDOWN_SCRIPT}\nreturn (into, text) => mdRender(into, text, { inline: (b, t) => mdInline(b, t, linkWords), breaks: true, bare: true });`)(node, linkWords) as (into: Drawn, text: string) => void;

/** `text` drawn as the chat draws a reply: a bubble whose children are the renderer's blocks. */
export function drawReply(text: string): Drawn {
  const bubble = node("div");
  render(bubble, text);
  return bubble;
}

/** Every element under `d` (itself included) with tag `tag`. */
export function all(d: Drawn, tag: string): Drawn[] {
  const out: Drawn[] = d.tag === tag ? [d] : [];
  for (const c of d.children) if (typeof c !== "string") out.push(...all(c, tag));
  return out;
}

/** The words a person reads in `d` outside code, as `innerText` joins blocks: each block on its own line; a code span or block, a file's card and a bare address left out. */
export function prose(d: Drawn | string): string {
  if (typeof d === "string") return d;
  if (["code", "pre", "fcard", "url"].includes(d.tag)) return "";
  const inner = d.children.map(prose).join("");
  return /^(p|li|h[1-6]|blockquote|ol|ul)$/.test(d.tag) ? `${inner}\n` : inner;
}
