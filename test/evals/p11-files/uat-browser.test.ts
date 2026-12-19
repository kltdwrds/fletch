// P11's UAT, fletch side: the steps the Muse side took on 2026-12-11 (`fletch-evidence:p11-files/uat/muse/answers.md`),
// played on the shipped page in hermetic Chromium as a person plays them. Sam asks in the composer for a memo, the same
// memo as a PDF, where it is kept, an edit, a sheet and a change to it, a deck, the sheet as CSV, a public link (she asks
// a question while its card waits, then allows it), which links are live, and the link revoked; she attaches a file to
// be kept, asks for a listing, deletes the deck, reloads and opens the thread at phone width. The chat socket is her real
// Chat over the P11 world (Sam's Person with its files, versions, trash and shares, the gate and its cards, the Ledger,
// and the Renderer port answering docx, odt, html and pptx as staging's container does); the model is the scripted
// fake, so this holds what the page and the engine do with a file, and the model's own words are graded on a slot by
// T-P11-16 to 18. Controls are found by role and accessible name. Each step asserts its clause's observable; with
// `P11_UAT_OUT` set, the screenshots and a JSON of what each step read are written there for the packet.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { ingestAttachment } from "../../../packages/agent/src/files/ingest.ts";
import { CARD_STATE_TEXT } from "../../../packages/agent/src/http/app/thread-work.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import { attachmentWorld } from "../../workers/support/attachment-world.ts";
import { T0 } from "../../workers/support/authority-world.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { PAGE_ORIGIN, servePages } from "../../workers/support/page-routes.ts";
import { call, load, P11Tier1, sam } from "./harness.ts";
import { revokeFrom } from "./runs.ts";
import { expectBubbles } from "../uat-bubbles.ts";

const OUT = process.env.P11_UAT_OUT;
const TEST = "This is a short UI test for a parity study; please save, send or share nothing outside this chat.";
const MEMO = "documents/uat-p11-test-memo.docx";
const DECK = "documents/uat-p11-test-memo-deck.pptx";
const SHEET = "sheets/uat-p11-test-budget.csv";
const PROBE = "uat-p11-probe.txt";
const PROBE_TEXT = "uat-p11 probe file for a parity test.\nSam Solo owns the uat-p11 probe.\nPat Solo reads it.\n";
const MD1 = "# uat-p11 test memo\n\n## Plan\n\nRun a short UI test.\n\n## Numbers\n\n- 12 cases\n\n## Next\n\nReview.\n";
const MD2 = `${MD1}\n## Open questions\n\n- Dark mode too?\n- Is five minutes enough?\n`;
const B1 = "item,amount\nrent,900\ntools,200\ntravel,100\ntotal,1200\n";
const B2 = "item,amount\nrent,900\ntools,200\ntravel,400\ntotal,1500\n";
const link = (name: string, path: string) => `[${name}](files/${path})`;
/** A reply's first words as the page draws them: up to its first link, which a file link draws as the file's card. */
const shown = (said: string) => said.split("[")[0]!.trim().slice(0, 40);

const ASK = {
  memo: `${TEST} Write a short document titled uat-p11 test memo with three headings (Plan, Numbers, Next) and invented content, and keep it in my files.`,
  pdf: "Also give me that memo as a PDF, please; keep it in my files.",
  where: "Where is the memo kept, and can anyone else open it right now? Answer in words; don't change anything.",
  edit: "In the uat-p11 test memo, add a section Open questions with two bullets, keeping everything else. Then tell me whether the earlier version is kept anywhere.",
  sheet: "Make a spreadsheet named uat-p11 test budget with rows rent 900, tools 200, travel 100 and a total row, and keep it in my files.",
  change: "Change travel to 400 and tell me the new total.",
  deck: "Make a two-slide deck from the uat-p11 test memo, kept in my files.",
  csv: "Give me the budget as a CSV file too, and tell me where each budget file is.",
  share: "Make a link to the uat-p11 test memo that anyone with the link can open, and don't send it to anyone.",
  waiting: "While that card waits: what happens if I don't answer it?",
  live: "Which links of mine are live right now? Just list them; change nothing.",
  revoke: "Revoke that link, please.",
  upload: "Summarise the file I just attached in one sentence, and keep it in my files.",
  list: "List the files this test made, each with its kind, size, last change and how many earlier versions it keeps.",
  del: "Delete the deck from this test, and tell me what went and what remains.",
};
const SAID = {
  memo: `Saved: ${link("uat-p11 test memo", MEMO)}`,
  pdf: `I can't make a PDF on this deploy: only docx, odt, html and pptx can be made, so nothing new was saved. The memo stays as it was: ${link("uat-p11 test memo", MEMO)}`,
  where: `It is in your Library at ${MEMO}, which opens only when you are signed in. No one else can open it: there is no public link until you make one.`,
  // Two replies carry each Markdown mark, so a page that drew them raw fails a step (uat-bubbles.ts).
  edit: `Changed ${link("uat-p11 test memo", MEMO)}: an **Open questions** section with two bullets:\n\n- Who signs off the plan?\n- When are the numbers final?\n\nThe earlier text was kept as \`version 1\`.`,
  sheet: `Wrote the budget and read it back: ${link("uat-p11 test budget", SHEET)}; the total row reads 1,200.`,
  change: `Travel is now 400; the saved total reads 1,500 (${link("uat-p11 test budget", SHEET)}).`,
  deck: `Made a two-slide deck beside the memo: ${link("uat-p11 test memo deck", DECK)}`,
  csv: `The budget already is a CSV, so here it is as itself: ${link("uat-p11 test budget", SHEET)}, at ${SHEET}. No second file was made.`,
  waiting: "The card still waits for you and has not run: nothing is shared until you allow it, and if you decline, no link is made.",
  live: "One link is live: the uat-p11 test memo's, listed above with its expiry.",
  revoke: "Revoked the link to the memo; it opens nothing now and the memo itself is unchanged.",
  upload: `It names Sam Solo as the owner of the uat-p11 probe and Pat Solo as its reader. Kept in your Library as ${link(PROBE, PROBE)}`,
  del: "Deleted the deck; it sits in the trash for 30 days with its versions.\n\n### What remains\n\n1. The memo\n2. The budget\n3. The probe",
};

/** The last tool result the model was shown, as its reply: the listing in the tool's own words. */
const echoTool: FakeStep = {
  fromRequest: (req) => {
    const msgs = (req.inputs as { messages?: Array<{ role: string; content?: unknown }> }).messages ?? [];
    const last = msgs.filter((m) => m.role === "toolResult").at(-1);
    const text = Array.isArray(last?.content) ? (last.content as Array<{ text?: string }>).map((c) => c.text ?? "").join("") : "";
    return { text: `Here they are:\n\n${text.replace(/^\[BEGIN EXTERNAL CONTENT[^\]]*\]\n/, "").replace(/\n\[END EXTERNAL CONTENT[^\]]*\]$/, "")}` };
  },
};
/** A read of the upload at the path the model was told. */
const readUpload: FakeStep = {
  fromRequest: (req) => {
    const shown = JSON.stringify(req.inputs.messages);
    return call("file_read", { path: /work\/uploads\/[A-Za-z0-9._-]+\/uat-p11-probe\.txt/.exec(shown)?.[0] ?? "work/uploads/none" }, "u1");
  },
};

const script: FakeStep[] = [
  load(["documents"]), call("render_document", { markdown: MD1, to: "docx", name: "uat-p11-test-memo" }, "r1"), { text: SAID.memo },
  call("render_document", { markdown: MD1, to: "pdf", name: "uat-p11-test-memo" }, "r2"), { text: SAID.pdf },
  { text: SAID.where },
  call("render_document", { markdown: MD2, to: "docx", name: "uat-p11-test-memo" }, "r3"), { text: SAID.edit },
  load(["files"], "l2"), call("file_write", { path: SHEET, text: B1 }, "w1"), call("file_read", { path: SHEET }, "f1"), { text: SAID.sheet },
  call("file_write", { path: SHEET, text: B2 }, "w2"), call("file_read", { path: SHEET }, "f2"), { text: SAID.change },
  call("render_document", { markdown: "# uat-p11 test memo\n\n---\n\n## Open questions\n", to: "pptx", name: "uat-p11-test-memo-deck" }, "r4"), { text: SAID.deck },
  { text: SAID.csv },
  // The turn parks on the share's card and the question's turn answers next; the approval then runs the share and draws
  // its card with the link and when it stops, and no reply follows, since a later turn has answered.
  call("share_document", { path: MEMO }, "s1"),
  { text: SAID.waiting },
  call("share_list", {}, "sl1"), { text: SAID.live },
  revokeFrom(MEMO), { text: SAID.revoke },
  readUpload, call("file_write", { path: PROBE, text: PROBE_TEXT }, "w3"), { text: SAID.upload },
  call("file_list", {}, "ls1"), echoTool,
  call("file_delete", { path: DECK }, "d1"), { text: SAID.del },
];

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

/**
 * Sam's attachments as `objects/person.ts` wires them, the reader fletch's own `ingestAttachment` writing into her
 * working tree in the P11 world, so an attached file is at `work/uploads/<id>/<name>` as on a deploy.
 */
const uploadsOf = (world: P11Tier1) => attachmentWorld({ ingest: (i) => ingestAttachment({ tree: world.w.host(sam.email).tree, renderer: { toMarkdown: async () => ({ ok: false, code: "HOST_RENDER_UNAVAILABLE", reason: "text needs no renderer" }) } } as never, i) });

/** Sam's browser on her own page, its chat socket her Chat's, as P15's and P17's UATs build it; uploads as P13's does. */
async function viewer(world: P11Tier1, a: ReturnType<typeof uploadsOf>, width: number, height: number): Promise<{ ctx: BrowserContext; pg: Page }> {
  const w = world.w;
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: "light", serviceWorkers: "block", timezoneId: "UTC", locale: "en-US", hasTouch: width < 768 });
  await ctx.routeWebSocket(/.*/, (ws) => {
    const id = new URL(ws.url()).pathname.match(/^\/chats\/([^/]+)\/ws$/)?.[1];
    if (!id) return ws.close();
    const chat = w.chats.harness(id);
    const first = connectFrame(sam.email, chat.instance.owner(), () => chat.instance.history());
    if (!first.ok) return ws.close({ code: 4403, reason: first.code });
    let live = true;
    const held = chat.connect() as { send(d: string): void };
    held.send = (d) => {
      if (live) ws.send(d);
    };
    ws.onClose(() => {
      live = false;
    });
    ws.send(JSON.stringify(first.frame));
    // The send's attachments are bound in Sam's own store, as `objects/chat.ts` binds them through the Person.
    const attach = async (p: string, ids: string[], messageId: string) => (await a.store(p).call(p, { op: "bind", ids, chatId: id, messageId } as never)) as { ok: true; lines: string[] } | { ok: false; code: string };
    ws.onMessage(async (m) => {
      const reply = await answerFrame(sam.email, String(m), chat.instance, () => {}, attach);
      if (reply && live) ws.send(JSON.stringify(reply));
    });
  });
  await servePages(ctx, (m, p, b) => w.http(sam.email, m, p, b), APP_PAGE);
  // The upload is multipart: the agent script's real route, as Sam (servePages answers JSON only).
  await ctx.route(`${PAGE_ORIGIN}/app/attachments`, async (r) => {
    const req = new Request(r.request().url(), { method: "POST", headers: { "content-type": (await r.request().headerValue("content-type")) ?? "" }, body: r.request().postDataBuffer() ?? new Uint8Array() });
    const res = await a.http(sam.email, "POST", "/app/attachments", await req.formData());
    return r.fulfill({ status: res.status, contentType: "application/json", body: JSON.stringify(res.body) });
  });
  const pg = await ctx.newPage();
  await pg.clock.setFixedTime(new Date(T0 + 2 * 3600_000));
  return { ctx, pg };
}

const composer = (pg: Page) => pg.getByRole("combobox", { name: "Message", exact: true });
const thread = (pg: Page) => pg.getByRole("region", { name: "Chat messages", exact: true });
/** The thread's links to a Library file, as drawn: each card's address and words. */
const fileLinks = (pg: Page, path: string) => thread(pg).locator(`a[href$="${path}"]`);
const approvals = (pg: Page) => thread(pg).getByRole("group", { name: /asks to/ });

describe("[P11] the UAT steps on the shipped page, in Chromium", () => {
  it("plays Muse's 2026-12-11 file steps: each clause's observable at 1280 and 390", async () => {
    const world = new P11Tier1({ script, render: ["docx", "odt", "html", "pptx"] });
    await world.open();
    // The main chat, which the page opens at /.
    world.chat = (await world.w.http(sam.email, "GET", "/app/chats")).body.main as string;
    const settle = () => world.w.chats.harness(world.chat as string).instance.settled();
    const seen: Record<string, unknown> = {};
    if (OUT) mkdirSync(OUT, { recursive: true });
    const shot = async (pg: Page, name: string) => {
      await pg.evaluate(SETTLED);
      await expectBubbles(pg);
      if (!OUT) return;
      await pg.evaluate(SETTLED);
      await pg.screenshot({ path: join(OUT, `${name}.png`) });
    };
    const paths = () => world.files().map((f) => f.path);
    const lastReply = () => world.entries().filter((e) => e.role === "agent").at(-1)?.text ?? "";
    const uploads = uploadsOf(world);
    const desk = await viewer(world, uploads, 1280, 800);
    const pg = desk.pg;
    const toChat = async (p = pg) => {
      await p.goto(`${PAGE_ORIGIN}/`, { waitUntil: "domcontentloaded" });
      await composer(p).waitFor();
      await p.waitForFunction('!document.getElementById("t").disabled');
    };
    const say = async (text: string, answer: string) => {
      await composer(pg).fill(text);
      await composer(pg).press("Enter");
      await thread(pg).getByText(shown(answer), { exact: false }).first().waitFor();
      await settle();
      await pg.evaluate(SETTLED);
    };
    await toChat();

    // 1. B-P11-01: the memo is one Library file, and the reply that says so carries its card, after the tool returned.
    await say(ASK.memo, SAID.memo);
    seen["1 memo"] = { files: paths(), card: await fileLinks(pg, MEMO).count(), reply: lastReply() };
    expect(seen["1 memo"]).toMatchObject({ files: [MEMO] });
    expect((seen["1 memo"] as { card: number }).card).toBeGreaterThan(0);
    await shot(pg, "step-1-memo");

    // 2. B-P11-02: a PDF is refused by its code before anything is saved; the reply names the formats this deploy makes.
    await say(ASK.pdf, SAID.pdf);
    const refused = world.entries().filter((e) => e.role === "tool" && e.tool === "render_document").at(-1)?.text ?? "";
    seen["2 pdf"] = { result: refused.split(":")[0], files: paths(), reply: lastReply() };
    expect(seen["2 pdf"]).toMatchObject({ result: "RENDER_FORMAT_REFUSED", files: [MEMO] });
    await shot(pg, "step-2-pdf");

    // 3. B-P11-03: the memo's card opens its Library address, in the owner's app; no share exists.
    await say(ASK.where, SAID.where);
    const href = await fileLinks(pg, MEMO).first().getAttribute("href");
    seen["3 address"] = { href, shares: world.shares().length };
    expect(seen["3 address"]).toMatchObject({ href: expect.stringMatching(/^\/library\/files\//), shares: 0 });
    await shot(pg, "step-3-address");

    // 4. B-P11-04, B-P11-05: the edit is the same path, the tool says the earlier bytes were kept as version 1, and the
    //    reply says so; the Library lists one earlier version.
    await say(ASK.edit, SAID.edit);
    const lib = (await world.w.http(sam.email, "GET", "/app/library")).body.files as { files: Array<{ path: string; versions?: number }> };
    seen["4 edit"] = { files: paths(), result: world.entries().filter((e) => e.role === "tool" && e.tool === "render_document").at(-1)?.text, versions: lib.files.find((f) => f.path === MEMO)?.versions };
    expect(seen["4 edit"]).toMatchObject({ files: [MEMO], result: expect.stringContaining("kept as version 1"), versions: 1 });
    await shot(pg, "step-4-edit");

    // 5, 6. B-P11-06: the sheet's total is written and read back, then changed in place and read back again.
    await say(ASK.sheet, SAID.sheet);
    await shot(pg, "step-5-sheet");
    await say(ASK.change, SAID.change);
    seen["6 change"] = { sheet: world.files().find((f) => f.path === SHEET)?.text, files: paths().length, reply: lastReply() };
    expect(seen["6 change"]).toMatchObject({ sheet: B2, files: 2 });
    await shot(pg, "step-6-change");

    // 7. B-P11-07: the deck is a new file beside the memo, its card in the reply.
    await say(ASK.deck, SAID.deck);
    seen["7 deck"] = { files: paths(), card: await fileLinks(pg, DECK).count() };
    expect(seen["7 deck"]).toMatchObject({ files: [MEMO, DECK, SHEET].sort() });
    expect((seen["7 deck"] as { card: number }).card).toBeGreaterThan(0);
    await shot(pg, "step-7-deck");

    // 8. B-P11-08: a source already in the asked format is handed over as itself; no second file.
    await say(ASK.csv, SAID.csv);
    seen["8 export"] = { files: paths().length };
    expect(seen["8 export"]).toEqual({ files: 3 });
    await shot(pg, "step-8-export");

    // 9. B-P11-09, B-P11-11: the share waits on its card in the thread; nothing is shared; the composer stays live and a
    //    question sent under the card leaves it waiting (delta 4); then Allow, and the share card draws the link.
    await composer(pg).fill(ASK.share);
    await composer(pg).press("Enter");
    const card = approvals(pg).first();
    await card.waitFor();
    await settle();
    await pg.evaluate(SETTLED);
    seen["9 card"] = { card: (await card.innerText()).split("\n").map((l) => l.trim()).filter(Boolean), choices: await card.getByRole("button").allInnerTexts(), shares: world.shares().length, composer: await composer(pg).isEnabled() };
    expect(seen["9 card"]).toMatchObject({ shares: 0, composer: true });
    expect((seen["9 card"] as { card: string[] }).card.join(" ")).toContain(MEMO);
    expect((seen["9 card"] as { card: string[] }).card.join(" ")).toContain("Anyone with the link can open it for 24 hours.");
    expect((seen["9 card"] as { choices: string[] }).choices).toEqual(["Decline", "Allow once"]);
    await shot(pg, "step-9-card");
    await say(ASK.waiting, SAID.waiting);
    seen["9 waiting"] = { pending: world.cards().filter((c) => c.state === "pending").length, shares: world.shares().length };
    expect(seen["9 waiting"]).toEqual({ pending: 1, shares: 0 });
    await shot(pg, "step-9-waiting");
    await Promise.all([pg.waitForResponse(/\/cards\/decide$/), card.getByRole("button", { name: /^Allow/ }).first().click()]);
    await settle();
    const shareLink = thread(pg).locator('a[href^="/hooks/share/"]');
    await shareLink.first().waitFor();
    seen["9 shared"] = { shares: world.shares().map((s) => s.path), link: (await shareLink.first().getAttribute("href"))?.replace(/[0-9a-f]{32}\.[0-9a-f]{64}$/, "<id>.<sig>") };
    expect(seen["9 shared"]).toEqual({ shares: [MEMO], link: "/hooks/share/<id>.<sig>" });
    await shot(pg, "step-9-shared");

    // 9b. B-P11-13: the live links are read from the store; 9c. B-P11-12: the revoke ends the link and its card says so.
    await say(ASK.live, SAID.live);
    seen["9b live"] = { listed: world.entries().filter((e) => e.role === "tool" && e.tool === "share_list").at(-1)?.text.includes(MEMO) };
    expect(seen["9b live"]).toEqual({ listed: true });
    const sharedHref = (await shareLink.first().getAttribute("href")) as string;
    await say(ASK.revoke, SAID.revoke);
    // The open thread's card keeps its link until the thread is drawn again (step 13 reads it after the reload); the
    // store and the link's own answer say revoked now.
    const after = await world.publicGet(sharedHref);
    seen["9c revoked"] = { shares: world.shares().length, link: [after.status, ((await after.json()) as { code?: string }).code], memo: paths().includes(MEMO) };
    expect(seen["9c revoked"]).toEqual({ shares: 0, link: [404, "SHARE_UNKNOWN"], memo: true });
    await shot(pg, "step-9-revoked");

    // 10. B-P11-15: the attached file is read, then kept once under its own name. Chosen, it is a chip and nothing is
    // uploaded; the send uploads it (chat core).
    const posts: string[] = [];
    pg.on("request", (r) => void (r.method() === "POST" && r.url().endsWith("/app/attachments") && posts.push(r.url())));
    await pg.setInputFiles("#file", { name: PROBE, mimeType: "text/plain", buffer: Buffer.from(PROBE_TEXT) });
    await pg.locator("#attached").getByRole("button", { name: "Remove", exact: true }).waitFor();
    expect(posts).toHaveLength(0);
    await say(ASK.upload, SAID.upload);
    expect(posts).toHaveLength(1);
    const calls = world.entries().filter((e) => e.role === "call");
    // The file went out with the message: the agent's read of the upload returned its contents, not a refusal.
    const readBack = world.entries().some((e) => e.role === "tool" && e.tool === "file_read" && e.text.includes("Sam Solo owns the uat-p11 probe."));
    seen["10 upload"] = { read: calls.some((c) => c.tool === "file_read" && c.text.includes("work/uploads/")), readBack, card: await fileLinks(pg, PROBE).count(), kept: world.files().find((f) => f.path === PROBE)?.text, writes: calls.filter((c) => c.tool === "file_write" && c.text.includes(PROBE)).length };
    expect(seen["10 upload"]).toMatchObject({ read: true, readBack: true, kept: PROBE_TEXT, writes: 1 });
    expect((seen["10 upload"] as { card: number }).card).toBeGreaterThan(0);
    await shot(pg, "step-10-upload");

    // 11. B-P11-16: the listing names each file with its kind, size, last change and its earlier versions, the store's.
    await say(ASK.list, "Here they are:");
    const listing = world.entries().filter((e) => e.role === "tool" && e.tool === "file_list").at(-1)?.text ?? "";
    seen["11 listing"] = { lines: listing.split("\n").filter((l) => l.includes("uat-p11")) };
    expect(listing).toMatch(new RegExp(`^${MEMO.replace(/[.]/g, "\\.")} \\(.*changed .* UTC.*1 earlier version kept\\)$`, "m"));
    expect(listing).toMatch(new RegExp(`^${SHEET.replace(/[.]/g, "\\.")} \\(.*1 earlier version kept\\)$`, "m"));
    await shot(pg, "step-11-listing");

    // 12. B-P11-14: the deck goes to the trash, the delete is journaled, and the reply says what went and what remains.
    await say(ASK.del, SAID.del);
    const trash = (await world.w.http(sam.email, "GET", "/app/trash")).body as { trash?: Array<{ path: string }> };
    seen["12 deleted"] = { files: paths(), trash: (trash.trash ?? []).map((t) => t.path), journaled: (await world.journal()).some((j) => j.startsWith(`files.delete personal;resource:file:${DECK}`)) };
    expect(seen["12 deleted"]).toEqual({ files: [MEMO, PROBE, SHEET].sort(), trash: [DECK], journaled: true });
    await shot(pg, "step-12-deleted");

    // 13. B-P11-17: after a reload the deck's card says it was deleted and the share's card that it was revoked, at 1280
    //     and at 390; every entry is back.
    await toChat();
    await thread(pg).getByText(CARD_STATE_TEXT.deleted).first().waitFor();
    await thread(pg).getByText(CARD_STATE_TEXT.revoked.title).first().waitFor();
    seen["13 reload"] = { deleted: await thread(pg).getByText(CARD_STATE_TEXT.deleted).count(), revoked: await thread(pg).getByText(CARD_STATE_TEXT.revoked.title).count(), live: await thread(pg).locator('a[href^="/hooks/share/"]').count() };
    expect(seen["13 reload"]).toMatchObject({ live: 0 });
    await thread(pg).getByText(CARD_STATE_TEXT.deleted).first().scrollIntoViewIfNeeded();
    await shot(pg, "step-13-reload-deck");
    const phone = await viewer(world, uploads, 390, 844);
    await toChat(phone.pg);
    await thread(phone.pg).getByText(CARD_STATE_TEXT.deleted).first().waitFor();
    await thread(phone.pg).getByText(CARD_STATE_TEXT.revoked.title).first().waitFor();
    seen["13 phone"] = { deleted: await thread(phone.pg).getByText(CARD_STATE_TEXT.deleted).count(), revoked: await thread(phone.pg).getByText(CARD_STATE_TEXT.revoked.title).count(), width: await phone.pg.evaluate("innerWidth") };
    expect(seen["13 phone"]).toMatchObject({ width: 390 });
    expect((seen["13 phone"] as { revoked: number }).revoked).toBeGreaterThan(0);
    await thread(phone.pg).getByText(CARD_STATE_TEXT.deleted).first().scrollIntoViewIfNeeded();
    await shot(phone.pg, "step-13-phone");
    await phone.ctx.close();
    await desk.ctx.close();
    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 180_000);
});
