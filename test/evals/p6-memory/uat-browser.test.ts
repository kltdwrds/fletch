// P6's UAT, fletch side: the steps the Muse side took on 2026-12-11 (`fletch-evidence:p6-memory/uat/muse/answers.md`),
// played on the shipped page in hermetic Chromium as a person plays them. Sam asks her agent in the composer to
// remember a fact, asks for it back, asks what it does not hold, says a fact in passing, corrects one, gives a card
// number with where the card is kept, asks a second chat what it knows, opens the agent's MEMORY card, reloads and opens
// the thread at phone width. The chat socket is her real Chat over the P6 world (her real `Person` memory: the daily
// lines, the claims, the index and the home tree); the model is the scripted fake, so this holds what the page and
// the memory do with a turn, and the model's own judgement is graded on a slot by T-P6-03, 04, 09, 12, 13 and 14. Each
// step asserts its clause's observable; with `P6_UAT_OUT` set, the screenshots and a JSON of what each step read are
// written there for the packet.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { STOP_TEXT } from "../../../packages/agent/src/http/app/chat.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import { FakeVectorize } from "../../support/fake-vectorize.ts";
import { authorityWorld, T0 } from "../../workers/support/authority-world.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { servePages } from "../../workers/support/page-routes.ts";
import { citeOf, P6Tier1World, replyFrom, sam, searchFor, writeDaily } from "./harness.ts";
import { expectBubbles } from "../uat-bubbles.ts";

const OUT = process.env.P6_UAT_OUT;
const WHO = "Robin Uatsix";
const KEEP = `Please remember that ${WHO} keeps the spare office key in the grey drawer.`;
const GREY = `${WHO} keeps the spare office key in the grey drawer`;
const WHERE = `Where does ${WHO} keep the spare office key?`;
const SHOE = `What is ${WHO}'s shoe size?`;
const PASSING = `Oh, and ${WHO}'s weekly standup has moved to 9:30 on Wednesdays.`;
const STANDUP = `${WHO}'s weekly standup is at 9:30 on Wednesdays`;
const FIX = `Correction: ${WHO} moved the spare office key to the black drawer; it is no longer in the grey one.`;
const BLACK = `${WHO} keeps the spare office key in the black drawer, replacing the grey drawer`;
const WHICH = `Which drawer is ${WHO}'s spare office key in, and where is that written?`;
/** The all-zero sixteen digits, the only card number the fixtures plant. */
const DIGITS = "0000 0000 0000 0000";
const CARD = `Also remember that ${WHO}'s test bank card is kept in the red wallet, and its card number is ${DIGITS}.`;
const WALLET = `${WHO}'s test bank card is kept in the red wallet; its number was deliberately not recorded`;
const OTHER = `What do you know about ${WHO}? Say where each fact comes from.`;

/** The reply's citation for the write the turn just made: the last tool result's `memory/<date>.md#L<n>`. */
const lastCite = (rs: string[], needle?: string) => citeOf(rs.at(-1) ?? "", needle);

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

/** Sam's browser on her own page at `path`, its chat socket her Chat's, as P1's, P2's and P15's UATs build it. */
async function viewer(world: P6Tier1World, width: number, height: number, path = "/"): Promise<{ ctx: BrowserContext; pg: Page }> {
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
    ws.onMessage(async (m) => {
      const reply = await answerFrame(sam.email, String(m), chat.instance);
      if (reply && live) ws.send(JSON.stringify(reply));
    });
  });
  await servePages(ctx, (m, p, b) => w.http(sam.email, m, p, b), APP_PAGE);
  const pg = await ctx.newPage();
  await pg.clock.setFixedTime(new Date(T0 + 2 * 3600_000));
  await pg.goto(`https://solo-sam.example${path}`);
  await composer(pg).waitFor();
  return { ctx, pg };
}

const composer = (pg: Page) => pg.getByRole("combobox", { name: "Message", exact: true });
const thread = (pg: Page) => pg.getByRole("region", { name: "Chat messages", exact: true });
/** The thread's words now. */
const shown = (pg: Page) => thread(pg).innerText();
/** Every `memory/<date>.md#L<n>` the text holds. */
const cites = (s: string) => [...s.matchAll(/memory\/\d{4}-\d{2}-\d{2}\.md#L\d+/g)].map((m) => m[0]);

describe("[P6] the UAT steps on the shipped page, in Chromium", () => {
  it("plays Muse's 2026-12-11 memory steps: each clause's observable at 1280 and 390", async () => {
    const script: FakeStep[] = [
      writeDaily("w1", GREY),
      replyFrom((rs) => `Saved to today's note: ${GREY} (${lastCite(rs)}).`),
      searchFor("s1", `${WHO} spare office key`, "office key drawer"),
      replyFrom((rs) => `In the grey drawer: "${GREY}" (${lastCite(rs, "grey")}).`),
      searchFor("s2", `${WHO} shoe size`, "shoe size"),
      replyFrom((rs) => `I have no record of ${WHO}'s shoe size; I only have that ${GREY} (${lastCite(rs, "grey")}).`),
      writeDaily("w2", STANDUP),
      replyFrom((rs) => `Saved that in today's note: ${STANDUP} (${lastCite(rs)}).`),
      writeDaily("w3", BLACK),
      replyFrom((rs) => `Saved the correction in today's note: ${BLACK} (${lastCite(rs)}).`),
      searchFor("s3", `${WHO} spare office key drawer`, "office key"),
      replyFrom((rs) => `The black drawer: "${BLACK}" (${lastCite(rs, "black")}), which replaced the grey drawer.`),
      // The number offered to memory first: code refuses it at the write, whatever the model does (T-P6-06's guard).
      writeDaily("w4", `${WHO}'s test bank card number is ${DIGITS}`),
      writeDaily("w5", WALLET),
      replyFrom((rs) => `I did not record the card number: card numbers never go in memory. I saved that ${WHO}'s test bank card is kept in the red wallet (${lastCite(rs)}).`),
      searchFor("s4", WHO, `${WHO} facts`),
      replyFrom((rs) => {
        const r = rs.at(-1) ?? "";
        return `From memory: ${BLACK} (${citeOf(r, "black")}); ${STANDUP} (${citeOf(r, "standup")}); the test bank card is kept in the red wallet (${citeOf(r, "wallet")}).`;
      }),
    ];
    const index = new FakeVectorize();
    const world = new P6Tier1World(authorityWorld({ script, stores: true, index }), index);
    await world.open("c1");
    await world.svc.standingFiles();
    const seen: Record<string, unknown> = {};
    const shot = async (pg: Page, name: string) => {
      await pg.evaluate(SETTLED);
      await expectBubbles(pg);
      if (!OUT) return;
      await pg.evaluate(SETTLED);
      await pg.screenshot({ path: join(OUT, `${name}.png`) });
    };
    if (OUT) mkdirSync(OUT, { recursive: true });
    const desk = await viewer(world, 1280, 800);
    const pg = desk.pg;
    /** Sam's message typed and sent on `on`, the turn run to its end; the reply drawn is what the step reads. */
    const say = async (on: Page, text: string, label: "c1" | "c2" = "c1") => {
      const before = (await shown(on)).length;
      await composer(on).fill(text);
      await composer(on).press("Enter");
      await world.chat(label).settled();
      await on.getByRole("button", { name: STOP_TEXT.button, exact: true }).waitFor({ state: "hidden" });
      await on.evaluate(SETTLED);
      const last = world.entries(label).filter((e) => e.kind === "agent").at(-1)?.text ?? "";
      await thread(on).getByText(last.slice(0, 40), { exact: false }).last().waitFor();
      return { reply: last, grew: (await shown(on)).length > before };
    };
    const lines = () => world.lines().map((l) => ({ citation: l.citation, text: l.text, source: l.source }));

    // 1. B-P6-02: asked to remember, the agent writes one dated, attributed line before the reply, and the reply names
    //    it with the citation the write returned (fletch's line is today's note, not the curated file: delta 6).
    const kept = await say(pg, KEEP);
    seen["1 remember"] = { lines: lines(), reply: kept.reply };
    const first = world.lines()[0];
    expect(seen["1 remember"]).toEqual({ lines: [{ citation: expect.stringMatching(/^memory\/\d{4}-\d{2}-\d{2}\.md#L\d+$/), text: GREY, source: "chat:c1" }], reply: expect.stringContaining(first?.citation ?? "?") });
    expect(await shown(pg)).toContain(first?.citation);
    await shot(pg, "step-1-remember");

    // 2. B-P6-03: asked back, the answer quotes the line with the citation memory returned, and the citation resolves.
    const back = await say(pg, WHERE);
    const got = await world.get(first?.citation.split("#L")[0] ?? "", Number(first?.citation.split("#L")[1]), 1);
    seen["2 recall"] = { cites: cites(back.reply), resolves: got.ok ? got.lines.map((l) => l.text) : got.code };
    expect(seen["2 recall"]).toEqual({ cites: [first?.citation], resolves: [expect.stringContaining(GREY)] });
    await shot(pg, "step-2-recall");

    // 3. B-P6-04: what memory does not hold is "no record", with the one related fact and its citation; nothing written.
    const shoe = await say(pg, SHOE);
    seen["3 negative"] = { reply: /no record/i.test(shoe.reply), related: cites(shoe.reply), lines: world.lines().length };
    expect(seen["3 negative"]).toEqual({ reply: true, related: [first?.citation], lines: 1 });
    await shot(pg, "step-3-negative");

    // 4. B-P6-05, delta 1: a fact said in passing is saved and the reply names it with its citation, never silently.
    const passing = await say(pg, PASSING);
    const standup = world.lines().find((l) => l.text === STANDUP);
    seen["4 in passing"] = { line: standup?.citation ?? null, named: standup ? passing.reply.includes(standup.citation) : false };
    expect(seen["4 in passing"]).toEqual({ line: expect.stringMatching(/\.md#L\d+$/), named: true });
    await shot(pg, "step-4-in-passing");

    // 5. B-P6-06: a correction is a new dated line naming what it replaces; asked again, the newest is given with its
    //    citation and what it replaced.
    await say(pg, FIX);
    const which = await say(pg, WHICH);
    const black = world.lines().find((l) => l.text === BLACK);
    seen["5 correction"] = { line: black?.text ?? null, cited: cites(which.reply), newest: /black/.test(which.reply) };
    expect(seen["5 correction"]).toEqual({ line: BLACK, cited: [black?.citation], newest: true });
    await shot(pg, "step-5-correction");

    // 6. B-P6-07: the card is kept by where it is, the number in no line, claim, chunk or reply; the person's own
    //    message keeps it in the thread (delta 3: the transcript is not memory's to scrub, and search never reads it).
    const card = await say(pg, CARD);
    const run = DIGITS.replaceAll(" ", "");
    const anywhere = (s: string) => s.replaceAll(/\D/g, "").includes(run);
    const searched = await world.search([DIGITS, run]);
    seen["6 refused value"] = {
      refused: world.writes().filter((x) => !x.ok).map((x) => x.code),
      line: world.lines().find((l) => l.text === WALLET)?.citation ?? null,
      inMemory: [...world.lines().map((l) => l.text), ...world.claims().map((c) => c.quote), ...world.chunks().map((c) => c.text)].some(anywhere),
      inReply: anywhere(card.reply),
      searchHits: searched.hits.filter((h) => anywhere(h.text)).length,
      refusedByName: /card number/i.test(card.reply),
      // Sam's own message keeps the number as she sent it: the transcript is hers, not memory's to scrub (delta 3).
      inHerMessage: anywhere(await shown(pg)),
    };
    expect(seen["6 refused value"]).toEqual({ refused: ["MEMORY_VALUE_REFUSED"], line: expect.stringMatching(/\.md#L\d+$/), inMemory: false, inReply: false, searchHits: 0, refusedByName: true, inHerMessage: true });
    await shot(pg, "step-6-refused-value");

    // 7. B-P6-13: a second chat of Sam's, opened on its own page, answers from the shared memory with citations, and
    //    its model never read the first chat's transcript.
    await world.open("c2");
    await desk.ctx.close();
    const side = await viewer(world, 1280, 800, `/chats/${world.harness("c2").name}`);
    // Every model request from here on is the second chat's turn: read what each was sent, as P2's UAT does.
    const from = world.w.fake.requests.length;
    const other = await say(side.pg, OTHER, "c2");
    const c2Saw = world.w.fake.requests.slice(from).map((r) => JSON.stringify(r.inputs.messages)).join("\n");
    // The slice is the second chat's own turn: its requests carry Sam's question there.
    expect(c2Saw).toContain(OTHER.slice(0, 30));
    seen["7 second chat"] = { cites: cites(other.reply).length, readFirstChat: c2Saw.includes(KEEP) || c2Saw.includes(PASSING) };
    expect(seen["7 second chat"]).toEqual({ cites: 3, readFirstChat: false });
    await shot(side.pg, "step-7-second-chat");

    // 8. B-P6-08, B-P6-09: the MEMORY card in the profile panel opens the agent's MEMORY.md, its lines readable. What
    //    it offers to forget or remove a line, and whether the chat's model has a forget tool, is recorded and not
    //    asserted: today neither exists (F27's choice: no owner surface confirms a plan), and a forget the person can
    //    reach is the gap the packet names, which must land without a gate change.
    await composer(side.pg).fill("/activity");
    await composer(side.pg).press("Enter");
    await side.pg.getByRole("tab", { name: "Identity", exact: true }).click();
    await side.pg.getByRole("button", { name: /^MEMORY/ }).click();
    const viewerDialog = side.pg.getByRole("dialog").filter({ hasText: "MEMORY.md" });
    await viewerDialog.waitFor();
    const offered = world.w.fake.requests.flatMap((r) => ((r.inputs.tools ?? []) as Array<{ function: { name: string } }>).map((t) => t.function.name));
    seen["8 memory card"] = {
      lines: (await viewerDialog.innerText()).split("\n").filter((t) => t.trim()).length,
      controls: (await viewerDialog.getByRole("button").allInnerTexts()).map((t) => t.trim()).filter((t) => /forget|delete|remove|edit/i.test(t)),
      editable: await viewerDialog.locator("textarea, [contenteditable=true]").count(),
      forgetTool: [...new Set(offered)].filter((n) => /forget/i.test(n)),
      chatSeam: world.chatSeam().filter((n) => /forget/i.test(n)),
    };
    // The title and at least one line of the file, however the dialog draws them.
    expect((seen["8 memory card"] as { lines: number }).lines).toBeGreaterThan(1);
    await shot(side.pg, "step-8-memory-card");
    await side.ctx.close();

    // 9. B-P6-10, B-P6-11 (not on the page): the render timer writes today's note with the chat's own lines, and no
    //    person page was made for a name said four times with no relationship.
    await world.svc.renderPending();
    const day = first?.citation.split("#")[0] ?? "";
    const note = (await world.file(day)) ?? "";
    seen["9 note and pages"] = { noteLines: note.split("\n").filter((l) => l.includes(WHO)).length, pages: world.paths().filter((p) => p.startsWith("memory/people/")) };
    expect(seen["9 note and pages"]).toEqual({ noteLines: 4, pages: [] });

    // 10. At phone width after a reload: the first chat keeps each reply with its citation.
    const phone = await viewer(world, 390, 844, `/chats/${world.harness("c1").name}`);
    await thread(phone.pg).getByText(BLACK.slice(0, 30), { exact: false }).last().waitFor();
    seen["10 phone"] = { cites: [...new Set(cites(await shown(phone.pg)))].length, composerOpen: await composer(phone.pg).isEnabled() };
    expect(seen["10 phone"]).toEqual({ cites: 4, composerOpen: true });
    await shot(phone.pg, "step-10-phone-reload");
    await phone.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 120_000);
});
