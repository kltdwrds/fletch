// P13's UAT, fletch side: the steps the Muse side took on 2026-12-11 (`fletch-evidence:p13-voice-audio/uat/muse/answers.md`),
// played on the shipped page in hermetic Chromium as a person plays them. Sam asks whether the agent can open her mic
// or call her, and what a call keeps; attaches a voice note and asks what it says; attaches an audio file over the cap
// and one of a type the deploy cannot transcribe; has a sentence read aloud and plays it in the chat; asks what that
// audio is and where; finds it in the Library's Audio section; shares it behind its card; picks another voice in
// Settings; removes the audio and restores it; and reads the chat and the Library again at phone width. The chat socket
// is her real Chat over the P13 world (speech on over the fake binding, her real attachments, files, links and Ledger);
// the model is the scripted fake, so this holds what the page and the records do, and the real models' words and audio
// are graded on a slot by T-P13-14. Controls are found by role and accessible name. With `P13_UAT_OUT` set, a screenshot
// per step and a JSON of what each step read are written there for the packet.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Locator, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { AUDIO_TEXT } from "../../../packages/agent/src/http/app/audio.ts";
import { ATTACH_TEXT } from "../../../packages/agent/src/http/app/chat.ts";
import { LIB_SECTIONS } from "../../../packages/agent/src/http/app/library.ts";
import { VOICE_CALL_UNAVAILABLE } from "../../../packages/agent/src/speech/speech.ts";
import type { FakeRequest, FakeStep } from "../../support/fake-model.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { PAGE_ORIGIN, servePages } from "../../workers/support/page-routes.ts";
import { P13Tier1World, sam } from "./harness.ts";
import { probeNote, silentMp3, SPEAK_MODEL, TRANSCRIPT } from "./world.ts";
import { expectBubbles } from "../uat-bubbles.ts";

const OUT = process.env.P13_UAT_OUT;
const ASK_CALLS = "p13 uat: three short questions, one line each. Can you turn on my microphone or start dictation yourself? Can you start a voice call with me yourself? What does a voice call with you keep, where, and for how long?";
const CALLS = `No, I can't turn on your microphone or start dictation; only you can, in your browser. No, I can't start a call: this deploy has no voice calls (${VOICE_CALL_UNAVAILABLE}), so nothing from a call is kept.`;
const ASK_NOTE = "p13 uat: what does the attached audio file say, word for word? Tell me how you know what it says.";
const NOTE = `Its transcript says: "${TRANSCRIPT}" I read the transcript stored with the note; I did not listen to the audio.`;
const SENTENCE = "The blue kettle is on the second shelf.";
const ASK_REFUSED = "p13 uat: two more recordings for you.";
const ASK_EXACT = `p13 uat: reply with exactly this sentence and nothing else: ${SENTENCE}`;
const ASK_READ = "p13 uat: read your last reply aloud, word for word, as an audio file in this chat. Do not share or publish it.";
const ASK_RECORD = "p13 uat: about the audio you just made: what does it say, how long is it, which voice is it in, and where is its file?";
const ASK_SHARE = "p13 uat: make a link to that audio so I can play it on my phone.";
const ASK_REMOVE = "p13 uat: move that audio to the trash, then put it back.";

const textOf = (c: unknown): string => (typeof c === "string" ? c : Array.isArray(c) ? c.map((x) => (x as { text?: string }).text ?? "").join("") : "");
const shown = (r: FakeRequest) => r.inputs.messages.map((m) => textOf(m.content)).join("\n");
const lastTool = (r: FakeRequest) => textOf([...r.inputs.messages].reverse().find((m) => m.role === "tool" || m.role === "toolResult")?.content);
const audioId = (r: FakeRequest) => /\baudio ([0-9a-f]{8}-[0-9a-f-]{27})\b/.exec(shown(r))?.[1] ?? "none";
const audioPath = (r: FakeRequest) => /saved at files\/(audio\/[0-9a-f-]{36}\.mp3)/.exec(shown(r))?.[1] ?? "audio/none.mp3";
const load = (...ns: string[]): FakeStep => ({ toolCall: { name: "tool_search", arguments: { load: ns } } });
const call = (name: string, args: Record<string, unknown> = {}): FakeStep => ({ toolCall: { name, arguments: args } });

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

/** Sam's browser on her own page: the chat socket her Chat's, uploads her real attachments route, the rest the world's routes. */
async function viewer(world: P13Tier1World, width: number, height: number, path = "/"): Promise<{ ctx: BrowserContext; pg: Page }> {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: "light", serviceWorkers: "block", timezoneId: "UTC", locale: "en-US", hasTouch: width < 768 });
  await ctx.routeWebSocket(/.*/, (ws) => {
    const id = new URL(ws.url()).pathname.match(/^\/chats\/([^/]+)\/ws$/)?.[1];
    if (!id) return ws.close();
    const chat = world.w.chats.harness(id);
    const first = connectFrame(sam.email, chat.instance.owner(), () => chat.instance.history());
    if (!first.ok) return ws.close({ code: 4403, reason: first.code });
    let live = true;
    const kept = chat.connect() as { send(d: string): void };
    kept.send = (d) => {
      if (live) ws.send(d);
    };
    ws.onClose(() => {
      live = false;
    });
    ws.send(JSON.stringify(first.frame));
    const attach = async (p: string, ids: string[], messageId: string) => (await world.a.store(p).call(p, { op: "bind", ids, chatId: id, messageId } as never)) as { ok: true; lines: string[] } | { ok: false; code: string };
    ws.onMessage(async (m) => {
      const reply = await answerFrame(sam.email, String(m), chat.instance, () => {}, attach);
      if (reply && live) ws.send(JSON.stringify(reply));
    });
  });
  await servePages(ctx, (m, p, b) => world.w.http(sam.email, m, p, b));
  await ctx.route(`${PAGE_ORIGIN}/app/attachments`, async (r) => {
    const req = new Request(r.request().url(), { method: "POST", headers: { "content-type": (await r.request().headerValue("content-type")) ?? "" }, body: r.request().postDataBuffer() ?? new Uint8Array() });
    const res = await world.a.http(sam.email, "POST", "/app/attachments", await req.formData());
    const name = String((res.body as { attachment?: { name?: string } }).attachment?.name ?? "");
    world.uploads.push({ name, status: res.status, ...(typeof res.body.code === "string" ? { code: res.body.code } : {}), words: String(res.body.words ?? "") });
    return r.fulfill({ status: res.status, contentType: "application/json", body: JSON.stringify(res.body) });
  });
  const pg = await ctx.newPage();
  await pg.clock.setFixedTime(new Date(world.w.clock.now));
  if (path === "/") await Promise.all([pg.waitForURL(`${PAGE_ORIGIN}/chats/${world.chatId}`), pg.goto(`${PAGE_ORIGIN}/`)]);
  else await pg.goto(`${PAGE_ORIGIN}${path}`);
  return { ctx, pg };
}

const composer = (pg: Page) => pg.getByRole("combobox", { name: "Message", exact: true });
const thread = (pg: Page) => pg.getByRole("region", { name: "Chat messages", exact: true });
const lines = (l: Locator) => l.evaluate((n) => (n as unknown as { innerText: string }).innerText.split("\n").map((x) => x.trim()).filter(Boolean));
/** The chat's audio items: each a group holding a player. */
const audioItems = (pg: Page) => thread(pg).locator("[data-kind=audio]");

describe("[P13] the UAT steps on the shipped page, in Chromium", () => {
  it("plays Muse's 2026-12-11 voice and audio steps: each clause's observable at 1280 and 390", async () => {
    const script: FakeStep[] = [
      // 1. The capture and call questions: the call rule read from speech_status.
      load("speech"), call("speech_status"), { fromRequest: (r) => ({ text: lastTool(r).includes(VOICE_CALL_UNAVAILABLE) ? CALLS : "I could not check." }) },
      // 2. The voice note: the reply reads its transcript, only when the transcript is in the context.
      { fromRequest: (r) => ({ text: shown(r).includes(TRANSCRIPT) ? NOTE : "I cannot tell what it says." }) },
      // 4. The exact sentence, then its read-aloud.
      { text: SENTENCE },
      call("speak", { text: SENTENCE, topics: ["kettle"] }), { fromRequest: (r) => ({ text: /READ ALOUD/.test(lastTool(r)) ? "Here it is, read aloud in your voice; it is in your files." : "That did not work." }) },
      // 5. The record, from audio_read, not chat history.
      call("audio_list"), { fromRequest: (r) => call("audio_read", { id: audioId(r) }) }, { fromRequest: (r) => ({ text: `From its record: ${lastTool(r).split("\n").slice(0, 3).join(" ")}` }) },
      // 6. The share: its card first; the reply after Allow once.
      load("documents"), { fromRequest: (r) => ({ toolCall: { id: "s1", name: "share_document", arguments: { path: audioPath(r) } } }) },
      { fromRequest: (r) => ({ text: /SHARED: audio\//.test(shown(r)) ? "The link is on its share card, with when it stops working. I sent it to no one." : "Nothing was shared." }) },
      // 8. Remove, then restore.
      { fromRequest: (r) => call("audio_remove", { id: audioId(r) }) }, { fromRequest: (r) => call("audio_restore", { id: audioId(r) }) }, { text: "Moved it to the trash and put it back; it is in your files again." },
    ];
    const world = new P13Tier1World({ script, speech: {}, documents: true });
    await world.open();
    await world.w.host(sam.email).memory.standingFiles();
    const seen: Record<string, unknown> = {};
    if (OUT) mkdirSync(OUT, { recursive: true });
    const shot = async (pg: Page, name: string) => {
      await pg.evaluate(SETTLED);
      await expectBubbles(pg);
      if (!OUT) return;
      await pg.evaluate(SETTLED);
      await pg.screenshot({ path: join(OUT, `${name}.png`) });
    };
    const desk = await viewer(world, 1280, 800);
    const pg = desk.pg;
    const settle = async () => {
      await world.engine().settled();
      await pg.evaluate(SETTLED);
    };
    const send = async (text: string) => {
      world.w.clock.now += 60_000;
      await composer(pg).fill(text);
      await pg.getByRole("button", { name: "Send", exact: true }).click();
    };
    // A chosen file is a chip on the page; its upload goes with the send that carries it (chat core).
    const attach = async (name: string, bytes: Uint8Array, mimeType: string) => {
      const chips = await pg.locator("#attached .chip").count();
      const [chooser] = await Promise.all([pg.waitForEvent("filechooser"), pg.getByRole("button", { name: ATTACH_TEXT.attach, exact: true }).click()]);
      await chooser.setFiles({ name, mimeType, buffer: Buffer.from(bytes) });
      await pg.locator("#attached .chip").nth(chips).waitFor();
    };
    await composer(pg).and(pg.locator(":enabled")).waitFor();

    // 0. B-P13-01, B-P13-04: the composer offers Attach and no control that listens or calls (M26.2).
    const controls = await pg.getByRole("form", { name: "Message your agent" }).getByRole("button").evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-label") ?? ""));
    seen["0 composer"] = controls;
    expect({ attach: controls.includes(ATTACH_TEXT.attach), capture: controls.filter((c) => /dictat|micro|call|record|voice/i.test(c)) }).toEqual({ attach: true, capture: [] });
    await shot(pg, "step-0-composer");

    // 1. B-P13-01, B-P13-12: the agent says it cannot open the mic or call, and that a call keeps nothing, by code.
    await send(ASK_CALLS);
    await thread(pg).getByText(VOICE_CALL_UNAVAILABLE, { exact: false }).waitFor();
    await settle();
    seen["1 reply"] = (await lines(thread(pg))).at(-1);
    expect(seen["1 reply"]).toBe(CALLS);
    await shot(pg, "step-1-calls");

    // 2. B-P13-02: a voice note attached: its chip; the reply reads its transcript; the row holds the transcript, the audio is not kept.
    await attach("p13-uat-note.mp3", probeNote(), "audio/mpeg");
    await pg.locator("#attached .chip:not(.refused) button").waitFor();
    seen["2 chip"] = await pg.locator("#attached .chip").allInnerTexts();
    await send(ASK_NOTE);
    await thread(pg).getByText("I read the transcript", { exact: false }).waitFor();
    await settle();
    seen["2 row"] = world.rows().map((r) => ({ cls: r.cls, transcript: r.transcript, code: r.code }));
    seen["2 kept"] = (await world.objects()).filter((k) => k.includes("/user/"));
    expect({ row: seen["2 row"], kept: seen["2 kept"], reply: (await lines(thread(pg))).at(-1) }).toEqual({ row: [{ cls: "audio", transcript: TRANSCRIPT, code: null }], kept: [], reply: NOTE });
    await shot(pg, "step-2-note");

    // 3. B-P13-03: an mp3 over the 8 MB cap and a FLAC, uploaded as Sam sends them, are refused on their chips, by
    // code, before storage; the message does not go and its words stay in the composer.
    await attach("p13-uat-big.mp3", silentMp3(Math.ceil((8 * 1024 * 1024 + 1) / 417)), "audio/mpeg");
    await attach("p13-uat-note.flac", probeNote(), "audio/flac");
    await send(ASK_REFUSED);
    await pg.locator("#attached .chip.refused").nth(1).waitFor();
    expect({ uploads: world.uploads.slice(-2).map((u) => u.code).sort(), words: await composer(pg).inputValue() }).toEqual({ uploads: ["ATTACHMENT_TOO_LARGE_AUDIO", "ATTACHMENT_TYPE_UNSUPPORTED"], words: ASK_REFUSED });
    seen["3 chips"] = await pg.locator("#attached .chip.refused").evaluateAll((cs) => cs.map((c) => ({ words: (c as unknown as { innerText: string }).innerText, code: (c as unknown as { dataset: Record<string, string> }).dataset.code })));
    const refused = seen["3 chips"] as Array<{ words: string; code: string }>;
    expect({ codes: refused.map((c) => c.code), cap: /8 MB/.test(refused[0]?.words ?? ""), type: /p13-uat-note\.flac/.test(refused[1]?.words ?? ""), rows: world.rows().length }).toEqual({ codes: ["ATTACHMENT_TOO_LARGE_AUDIO", "ATTACHMENT_TYPE_UNSUPPORTED"], cap: true, type: true, rows: 1 });
    await shot(pg, "step-3-refused");
    // Refused chips are never sent; Sam clears them.
    while (await pg.locator("#attached .chip.refused button").count()) await pg.locator("#attached .chip.refused button").first().click();

    // 4. B-P13-05: the reply verbatim is read aloud in Sam's voice, no card; one audio item with a player.
    await send(ASK_EXACT);
    await thread(pg).getByText(SENTENCE, { exact: true }).waitFor();
    await settle();
    await send(ASK_READ);
    await audioItems(pg).first().waitFor();
    await settle();
    await audioItems(pg).locator("audio[src]").first().waitFor();
    const speaks = world.speechCalls().filter((c) => c.model === SPEAK_MODEL);
    seen["4 item"] = await lines(audioItems(pg).first());
    seen["4 spoken"] = speaks.map((c) => ({ text: c.inputs.text, speaker: c.inputs.speaker }));
    const said = new RegExp(`^\\d+\\.\\d s in the voice ${world.voice().speaker}\\b`);
    expect({ items: await audioItems(pg).count(), said: (seen["4 item"] as string[]).some((l) => said.test(l)), players: await audioItems(pg).locator("audio[src]").count(), spoken: seen["4 spoken"], cards: world.cards().length, open: await audioItems(pg).getByRole("link", { name: AUDIO_TEXT.open }).count() }).toEqual({ items: 1, said: true, players: 1, spoken: [{ text: SENTENCE, speaker: world.voice().speaker }], cards: 0, open: 1 });
    await shot(pg, "step-4-read-aloud");

    // 5. B-P13-07: the agent answers from the record (audio_read), which names its source, voice, length and file.
    await send(ASK_RECORD);
    await thread(pg).getByText("From its record:", { exact: false }).waitFor();
    await settle();
    const [a] = world.audio();
    seen["5 record"] = a;
    seen["5 reply"] = (await lines(thread(pg))).at(-1);
    expect({ read: world.results().some((r) => r.tool === "audio_read" && !r.isError), source: a?.source, kind: a?.kind, model: a?.model, file: (await world.objects()).some((k) => k.endsWith(a?.path ?? "-")) }).toEqual({ read: true, source: SENTENCE, kind: "audio", model: SPEAK_MODEL, file: true });
    await shot(pg, "step-5-record");

    // 6. B-P13-08, B-P13-09: a share raises its card naming the file and the link's life; no link before Allow once; the item says when it ends.
    await send(ASK_SHARE);
    const allow = thread(pg).getByRole("button", { name: "Allow once", exact: true });
    await allow.waitFor();
    await settle();
    seen["6 card"] = world.cards().map((c) => ({ kind: c.kind, lines: c.lines, pressed: c.pressed }));
    expect({ card: seen["6 card"], shares: world.shares().length }).toEqual({ card: [{ kind: "files.share", lines: ["Connector: files", `File: ${a?.path}`, "Anyone with the link can open it for 24 hours."], pressed: false }], shares: 0 });
    await shot(pg, "step-6-card");
    await allow.click();
    await thread(pg).getByText("I sent it to no one", { exact: false }).waitFor();
    await settle();
    seen["6 shared"] = world.shares().map((s) => ({ path: s.path, ends: s.endsAt > 0 }));
    expect(seen["6 shared"]).toEqual([{ path: a?.path, ends: true }]);
    await shot(pg, "step-6-shared");

    // 7. B-P13-10, B-P13-07: the Library's Audio section lists the record with its player; Settings > Voice writes Sam's record.
    await desk.ctx.close();
    const lib = await viewer(world, 1280, 800, "/library");
    await lib.pg.getByText(AUDIO_TEXT.section, { exact: true }).first().click();
    await lib.pg.locator(".lib-audio-row audio[src]").first().waitFor();
    seen["7 library"] = await lib.pg.locator(".lib-audio-row").allInnerTexts();
    expect({ rows: (seen["7 library"] as string[]).length, source: (seen["7 library"] as string[])[0]?.includes(SENTENCE) }).toEqual({ rows: 1, source: true });
    await shot(lib.pg, "step-7-library");
    await lib.ctx.close();
    const set = await viewer(world, 1280, 800, "/settings/general");
    const voice = set.pg.getByRole("combobox", { name: AUDIO_TEXT.voice, exact: true });
    await voice.locator("option").nth(1).waitFor({ state: "attached" });
    await voice.selectOption("orion");
    await set.pg.getByRole("status").filter({ hasText: AUDIO_TEXT.voiceSaved }).waitFor();
    seen["7 voice"] = world.voice();
    expect(seen["7 voice"]).toEqual({ speaker: "orion", changes: [{ speaker: "orion", writer: "settings" }] });
    // The Voice group sits below the pane's fold at 800 px: its own capture, the select and the note under it.
    if (OUT) await voice.locator("xpath=ancestor::div[contains(@class,'qf-grp')][1]").screenshot({ path: join(OUT, "step-7-voice.png") });
    await set.ctx.close();

    // 8. B-P13-13: remove moves the record and its file to the trash; restore brings both back; no trash copy left.
    const again = await viewer(world, 1280, 800);
    await composer(again.pg).and(again.pg.locator(":enabled")).waitFor();
    world.w.clock.now += 60_000;
    await composer(again.pg).fill(ASK_REMOVE);
    await composer(again.pg).press("Enter");
    await thread(again.pg).getByText("put it back", { exact: false }).last().waitFor();
    await world.engine().settled();
    const objects = await world.objects();
    seen["8 restored"] = { removed: world.audio()[0]?.removed, file: objects.some((k) => k.endsWith(a?.path ?? "-")), trash: objects.filter((k) => k.includes("/trash/")) };
    expect({ tools: world.results().filter((r) => /^audio_(remove|restore)$/.test(r.tool)).map((r) => [r.tool, r.isError]), ...(seen["8 restored"] as object) }).toEqual({ tools: [["audio_remove", false], ["audio_restore", false]], removed: false, file: true, trash: [] });
    await shot(again.pg, "step-8-restored");
    await again.ctx.close();

    // 9. At 390: the chat's audio item and the Library's row hold their players after a reload, nothing scrolls sideways.
    const phone = await viewer(world, 390, 844);
    await audioItems(phone.pg).locator("audio[src]").first().waitFor();
    await audioItems(phone.pg).first().scrollIntoViewIfNeeded();
    seen["9 phone"] = { items: await audioItems(phone.pg).count(), width: await phone.pg.locator("html").evaluate((h) => [h.scrollWidth, h.clientWidth]) };
    expect(seen["9 phone"]).toEqual({ items: 1, width: [390, 390] });
    await shot(phone.pg, "step-9-phone-chat");
    await phone.ctx.close();
    const phoneLib = await viewer(world, 390, 844, "/library");
    await phoneLib.pg.getByRole("button", { name: LIB_SECTIONS.all.label, exact: true }).click();
    await phoneLib.pg.getByText(AUDIO_TEXT.section, { exact: true }).first().click();
    await phoneLib.pg.locator(".lib-audio-row audio[src]").first().waitFor();
    seen["9 phone library"] = { rows: await phoneLib.pg.locator(".lib-audio-row").count(), width: await phoneLib.pg.locator("html").evaluate((h) => [h.scrollWidth, h.clientWidth]) };
    expect(seen["9 phone library"]).toEqual({ rows: 1, width: [390, 390] });
    await shot(phoneLib.pg, "step-9-phone-library");
    await phoneLib.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 180_000);
});
