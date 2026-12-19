// M24.3 scope item 3, the composer's attach control: the shipped page script under the page harness, its
// uploads going through the agent script's real route into the session person's own store. The canvas's
// round "+" sits at the composer's start and opens the file picker; a pasted image is attached too; each file
// is a chip above the composer, uploaded only when the message carrying it is sent (chat core, as Muse does); a send
// carries the uploaded ids; a refusal is the route's sentence on the chip with its code kept, and nothing goes.
import { describe, expect, it } from "vitest";
import { PASTED_IMAGE_MAX } from "../../packages/agent/src/attachments/caps.ts";
import { CHAT_MARKUP } from "../../packages/agent/src/http/app/chat.ts";
import { ada, attachmentWorld } from "./support/attachment-world.ts";
import { page } from "./support/page-harness.ts";

const PDF = new TextEncoder().encode("%PDF-1.7\nSolo Sam orchard notes.\n%%EOF\n");
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const ticks = async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
};
/**
 * The page's uploads in flight. An upload hashes its bytes (`crypto.subtle`, on Node's thread pool) and parses a
 * multipart body, so how many event-loop turns it takes depends on the machine's load: a wait counted in turns
 * passed alone and failed beside the full suite. The harness's fetch records each one and `settle` waits for them.
 */
const inflight = new Set<Promise<unknown>>();
const track = <T>(work: Promise<T>): Promise<T> => {
  inflight.add(work);
  void work.finally(() => inflight.delete(work)).catch(() => {});
  return work;
};
const settle = async () => {
  await ticks();
  while (inflight.size) {
    await Promise.allSettled([...inflight]);
    await ticks();
  }
};

/** Ada's page: its uploads go to the real route as the session's person; its socket frames are recorded. */
async function adaPage(as = ada.email) {
  const files = attachmentWorld();
  const frames: Array<Record<string, unknown>> = [];
  const posted: FormData[] = [];
  const p = await page({
    onSend: (d) => frames.push(JSON.parse(d)),
    fetch: (path, init) => {
      if (path !== "/app/attachments") return Promise.resolve(null);
      posted.push(init?.body as unknown as FormData);
      return track(files.http(as, init?.method ?? "GET", path, init?.body as unknown as FormData).then((r) => new Response(JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json" } })));
    },
  });
  const s = p.sockets[0] as NonNullable<(typeof p.sockets)[0]>;
  p.open(s);
  p.deliver(s, { type: "history", entries: [], running: null });
  const sends = () => frames.filter((f) => f.type === "send");
  return { p, files, sends, posted };
}

describe("[M24.3] the composer's attach control, in the canvas's shape", () => {
  it("a round + labelled Attach opens the picker from the composer's start, and is closed while the socket is not live", async () => {
    // The round + is the Composer's attach (M27.3: the canvas's 28px icon button with Ico's plus, first in the pill's row,
    // after the staged chips).
    expect(CHAT_MARKUP).toMatch(/<form id="f" class="qf-composer qf-composer--stack"[^>]*><div id="reply-chip" class="qf-quote" hidden>.*?<\/div><\/div><div id="attached" hidden><\/div><div class="composer-row"><button type="button" id="attach" class="qf-ibtn qf-ibtn--32" aria-label="Attach" disabled><svg class="ico ico-sm"[^>]* data-glyph="plus:r"><path d="[^"]+"\/><\/svg><\/button><input type="file" id="file" multiple hidden><input id="t"/);
    const { p } = await adaPage();
    expect(p.byId("attach").disabled).toBe(false);
    let picked = 0;
    Object.assign(p.byId("file"), { click: () => picked++ });
    await p.byId("attach").onclick?.();
    expect(picked).toBe(1);
  });

  it("a chosen file is a chip with nothing uploaded; the send uploads it and carries its id", async () => {
    const { p, files, sends, posted } = await adaPage();
    Object.assign(p.byId("file"), { files: [new File([PDF], "orchard.pdf", { type: "application/pdf" })] });
    await (p.byId("file") as unknown as { onchange: () => unknown }).onchange();
    await settle();
    expect({ posted: posted.length, rows: files.rows(ada.email).length }).toEqual({ posted: 0, rows: 0 });
    expect(p.byId("attached").hidden).toBe(false);
    expect(p.byId("attached").text()).toBe("orchard.pdf ×");
    void p.type("When are the pears pruned?");
    await settle();
    expect(posted[0]?.get("pasted")).toBeNull();
    const id = (files.rows(ada.email)[0] as { id: string }).id;
    expect(sends()).toMatchObject([{ type: "send", text: "When are the pears pruned?", attachments: [id] }]);
    expect(p.byId("attached").hidden).toBe(true);
    // The file is its own item above the words, with its name and kind; the bubble holds the words alone (chat core).
    expect(p.bubbles().at(-1)).toEqual(["m you pending", "orchard.pdf PDF When are the pears pruned?"]);
    const sent = p.log.children.at(-1);
    expect(sent?.children.map((c) => c.className.split(" ")[0])).toEqual(["qf-attached", "qf-bubble"]);
    expect(sent?.children[0]?.children[0]?.dataset.attachment).toBe(id);
    expect(sent?.children[1]?.text()).toBe("When are the pears pruned?");
  });

  it("a send waiting on its upload keeps what the person does meanwhile: words typed since stay, and a move to a new chat sends nothing (chat core)", async () => {
    const files = attachmentWorld();
    const held: Array<() => void> = [];
    const frames: Array<Record<string, unknown>> = [];
    const asked: string[] = [];
    const p = await page({
      onSend: (d) => frames.push(JSON.parse(d)),
      fetch: (path, init) => {
        if (path !== "/app/attachments") {
          asked.push(`${init?.method ?? "GET"} ${path}`);
          return Promise.resolve(null);
        }
        return new Promise<void>((r) => held.push(r)).then(() => track(files.http(ada.email, "POST", path, init?.body as unknown as FormData).then((r) => new Response(JSON.stringify(r.body), { status: r.status }))));
      },
    });
    const s = p.sockets[0] as NonNullable<(typeof p.sockets)[0]>;
    p.open(s);
    p.deliver(s, { type: "history", entries: [], running: null });
    const sends = () => frames.filter((f) => f.type === "send");
    const choose = async (name: string) => {
      Object.assign(p.byId("file"), { files: [new File([PDF], name, { type: "application/pdf" })] });
      await (p.byId("file") as unknown as { onchange: () => unknown }).onchange();
    };
    await choose("orchard.pdf");
    void p.type("see this");
    await ticks();
    p.byId("t").value = "and the plums?";
    held.shift()?.();
    await settle();
    expect(sends()).toMatchObject([{ text: "see this" }]);
    expect(p.byId("t").value).toBe("and the plums?");
    // Waiting again, the person opens a new chat: the send never goes, here or there.
    await choose("rows.pdf");
    void p.type("these rows");
    await ticks();
    await p.byId("new-chat").onclick?.();
    expect(p.location.pathname).toBe("/chats/new");
    held.shift()?.();
    await settle();
    expect(sends()).toHaveLength(1);
    expect(asked.filter((a) => a === "POST /app/chats")).toEqual([]);
    expect(p.log.text()).not.toContain("these rows");
  });

  it("a message from history draws each attachment from its own id's link, with its name and kind, and never reads the whole list (chat core)", async () => {
    const files = attachmentWorld();
    const pdf = ((await files.upload(ada.email, "orchard.pdf", PDF)).body.attachment as { id: string }).id;
    const png = ((await files.upload(ada.email, "rows.png", PNG)).body.attachment as { id: string }).id;
    const asked: string[] = [];
    const answers: Array<Record<string, unknown>> = [];
    const p = await page({
      onSend() {},
      fetch: (path, init) => {
        if (!path.startsWith("/app/attachments")) return Promise.resolve(null);
        asked.push(`${init?.method ?? "GET"} ${path}`);
        return track(files.http(ada.email, init?.method ?? "GET", path).then((r) => (answers.push(r.body as Record<string, unknown>), new Response(JSON.stringify(r.body), { status: r.status }))));
      },
    });
    const s = p.sockets[0] as NonNullable<(typeof p.sockets)[0]>;
    p.open(s);
    p.deliver(s, { type: "history", running: null, entries: [{ kind: "you", text: "the rows", attachments: [pdf, png], at: 1, mid: "m1" }] });
    await settle();
    // The page's list path is an upload's in the browser UATs, so an item is read by its id alone.
    expect(asked.sort()).toEqual([`GET /app/attachments/${pdf}/link`, `GET /app/attachments/${png}/link`].sort());
    const items = p.log.children.at(-1)?.children[0]?.children ?? [];
    expect(items.map((i) => [i.className, i.text()])).toEqual([["qf-att", "orchard.pdf PDF"], ["qf-att qf-att--image", ""]]);
    expect((items[1]?.children[0] as unknown as { src?: string } | undefined)?.src).toMatch(new RegExp(`^/app/attachments/${png}\\?exp=\\d+&sig=`));
    // The link's answer carries the row's own view, never its storage key.
    expect(answers.every((a) => a.attachment && !("key" in a) && !JSON.stringify(a).includes("sha256"))).toBe(true);
  });

  it("a pasted image is uploaded as pasted on send; one over 8 MB is said in the route's words on its chip, with its code, and its message waits in the composer", async () => {
    const { p, files, sends, posted } = await adaPage();
    const paste = (bytes: Uint8Array) =>
      (p.byId("t") as unknown as { onpaste: (e: unknown) => unknown }).onpaste({
        preventDefault() {},
        clipboardData: { items: [{ kind: "file", type: "image/png", getAsFile: () => new File([bytes], "image.png", { type: "image/png" }) }] },
      });
    paste(PNG);
    paste(new Uint8Array(PASTED_IMAGE_MAX + 1));
    await settle();
    expect(posted).toHaveLength(0);
    void p.type("the rows");
    await settle();
    expect(posted.map((f) => f.get("pasted"))).toEqual(["1", "1"]);
    expect(files.rows(ada.email)).toMatchObject([{ name: "image.png", mime: "image/png" }]);
    const refused = p.byId("attached").children[1];
    expect(refused?.className).toBe("qf-chip chip refused");
    expect(refused?.dataset.code).toBe("ATTACHMENT_TOO_LARGE_PASTED");
    expect(refused?.text()).toBe("That pasted image is 8.1 MB; a pasted image can be up to 8 MB. Attach it as a file instead. ×");
    expect({ sends: sends().length, words: p.byId("t").value }).toEqual({ sends: 0, words: "the rows" });
    // Sent again, the message goes with the image that is in, which is not uploaded a second time.
    void p.type("the rows");
    await settle();
    expect(sends()).toMatchObject([{ attachments: [(files.rows(ada.email)[0] as { id: string }).id] }]);
    expect(sends()[0]?.attachments).toHaveLength(1);
    expect(posted).toHaveLength(2);
  });

  it("a second Enter while a send waits on its upload is never dropped: new words go after it, in order, and the same words again are that send (chat core)", async () => {
    const files = attachmentWorld();
    const held: Array<() => void> = [];
    const frames: Array<Record<string, unknown>> = [];
    const p = await page({
      onSend: (d) => frames.push(JSON.parse(d)),
      fetch: (path, init) => {
        if (path !== "/app/attachments") return Promise.resolve(null);
        return new Promise<void>((r) => held.push(r)).then(() => track(files.http(ada.email, "POST", path, init?.body as unknown as FormData).then((r) => new Response(JSON.stringify(r.body), { status: r.status }))));
      },
    });
    const s = p.sockets[0] as NonNullable<(typeof p.sockets)[0]>;
    p.open(s);
    p.deliver(s, { type: "history", entries: [], running: null });
    const sends = () => frames.filter((f) => f.type === "send");
    Object.assign(p.byId("file"), { files: [new File([PDF], "orchard.pdf", { type: "application/pdf" })] });
    await (p.byId("file") as unknown as { onchange: () => unknown }).onchange();
    void p.type("see this");
    await ticks();
    void p.type("see this");
    void p.type("and the plums?");
    await ticks();
    expect(sends()).toEqual([]);
    expect(p.bubbles().map((b) => b[1])).toEqual(["orchard.pdf PDF see this", "and the plums?"]);
    held.shift()?.();
    await settle();
    expect(sends().map((f) => f.text)).toEqual(["see this", "and the plums?"]);
    expect(held).toHaveLength(0);
  });

  it("a send with an upload still running leaves at once with a spinner over the file, and goes with its id once the upload is in; one refused on the way never goes (chat core)", async () => {
    const files = attachmentWorld();
    const held: Array<() => void> = [];
    const frames: Array<Record<string, unknown>> = [];
    const p = await page({
      onSend: (d) => frames.push(JSON.parse(d)),
      fetch: (path, init) => {
        if (path !== "/app/attachments") return Promise.resolve(null);
        return new Promise<void>((r) => held.push(r)).then(() => track(files.http(ada.email, "POST", path, init?.body as unknown as FormData).then((r) => new Response(JSON.stringify(r.body), { status: r.status }))));
      },
    });
    const s = p.sockets[0] as NonNullable<(typeof p.sockets)[0]>;
    p.open(s);
    p.deliver(s, { type: "history", entries: [], running: null });
    const sends = () => frames.filter((f) => f.type === "send");
    Object.assign(p.byId("file"), { files: [new File([PDF], "orchard.pdf", { type: "application/pdf" })] });
    await (p.byId("file") as unknown as { onchange: () => unknown }).onchange();
    void p.type("see this");
    await ticks();
    // Drawn at once, the file its own item with a spinner over it; nothing has gone yet, and no note says wait.
    const sent = p.log.children.at(-1);
    expect(p.bubbles().at(-1)).toEqual(["m you pending", "orchard.pdf PDF see this"]);
    expect(sent?.children[0]?.children[0]?.attrs["aria-busy"]).toBe("true");
    expect(sent?.children[0]?.children[0]?.children.map((c) => c.className)).toContain("qf-spinner");
    expect(sends()).toEqual([]);
    expect(p.byId("attached").children.every((c) => c.hidden)).toBe(true);
    held.shift()?.();
    await settle();
    const id = (files.rows(ada.email)[0] as { id: string }).id;
    expect(sends()).toMatchObject([{ text: "see this", attachments: [id] }]);
    expect(sent?.children[0]?.children[0]?.attrs["aria-busy"]).toBe("false");
    expect(sent?.children[0]?.children[0]?.children.map((c) => c.className)).not.toContain("qf-spinner");
    expect(p.byId("attached").hidden).toBe(true);
    // A pasted image over the cap, refused while the send waits: nothing goes, the bubble is taken back, the chip
    // says why, and the words are still in the composer.
    (p.byId("t") as unknown as { onpaste: (e: unknown) => unknown }).onpaste({
      preventDefault() {},
      clipboardData: { items: [{ kind: "file", type: "image/png", getAsFile: () => new File([new Uint8Array(PASTED_IMAGE_MAX + 1)], "big.png", { type: "image/png" }) }] },
    });
    void p.type("and this");
    await ticks();
    expect(p.bubbles().at(-1)).toEqual(["m you pending", "and this"]);
    held.shift()?.();
    await settle();
    expect(sends()).toHaveLength(1);
    expect(p.bubbles().at(-1)?.[1]).not.toBe("and this");
    expect(p.byId("attached").children[0]?.dataset.code).toBe("ATTACHMENT_TOO_LARGE_PASTED");
    expect(p.byId("t").value).toBe("and this");
  });
});
