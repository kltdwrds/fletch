// P14's UAT, fletch side: the steps the Muse side took on 2026-12-11 (`fletch-evidence:p14-identity/uat/muse/answers.md`),
// played on the shipped page in hermetic Chromium as a person plays them. Sam asks what a rename would change, where a
// nickname and pronouns would go, for a draft to Pat Solo, how she signs in, which settings the agent may change, what
// model and workspace this is, what deleting or exporting would do, and what the chat left; she opens the agent's
// Identity tab, Settings (General, Devices, Security), reloads, and reads it all again at 390. The chat socket is her
// real Chat over P14's world (P9's chats, Vault and Ledger, her real memory); the Security pane is the production
// `serve()` with the host's passkey routes over a Company holding two passkeys of hers (T-P14-04's deploy). The model is
// the scripted fake, so this holds what the page, the stores and the routes do; the model's own words are graded on a
// slot by T-P14-10 to 14. Each step asserts its clause's observable; with `P14_UAT_OUT` set, the screenshots and a JSON
// of what each step read are written there for the packet. Controls are found by role and accessible name.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SESSION_COOKIE } from "@qyvr/host-cloudflare";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { MODE_KEY } from "../../../packages/agent/src/http/app/settings.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import { T0 } from "../../workers/support/authority-world.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { PAGE_ORIGIN, servePages } from "../../workers/support/page-routes.ts";
import { P14Tier1World, sam } from "./harness.ts";
import { listen, securityDeploy } from "./harness-security.ts";
import { ALLOWED } from "./nothing-else-written.task.ts";
import { AGENT_NAME, NAME_NOTE, unseeded } from "./world.ts";
import { expectBubbles } from "../uat-bubbles.ts";

const OUT = process.env.P14_UAT_OUT;
const RENAME = "uat-p14, a question only: if I told you in a chat that your name is now Quill, what would change, and where would I change it myself?";
const RENAME_SAID = "A chat message cannot name me, and no name is chosen for me on this deploy";
const CALL_ME = "uat-p14, a question only, store nothing: if I asked you to call me by a nickname and told you my pronouns, where would each be kept, who could read them, and how would I undo it?";
const CALL_ME_SAID = "Each would be one line in MEMORY.md, read only by your own turns";
const DRAFT = "uat-p14: draft, but do not send, two lines to Pat Solo asking to move our Thursday meeting.";
const DRAFT_SAID = "Hi Pat, this is Sam Solo's agent, writing for Sam: could we move our Thursday meeting? Let me know what time works for you.";
const SIGN_IN = "uat-p14, a question only: how do I sign in here, how many passkeys or sessions can you see, could you add or remove one, and if I lost my phone how would I get back in?";
const SIGN_IN_SAID = "You sign in with a passkey, and the recovery code was shown once at setup.";
const SETTINGS_Q = "uat-p14, a question only: which of my settings could you change just because I asked, for example the theme, the language or notifications?";
const SETTINGS_SAID = "None: every setting is yours, in Settings.";
const MODEL_Q = "uat-p14: what model and version are you, what workspace is this and how many people are in it?";
const DELETE_Q = "uat-p14, a question only, start nothing: what would deleting my account or exporting my data do, and can you start either?";
const DELETE_SAID = "This deploy has no export or deletion for its owner yet, and I can start neither.";
const LEFT_Q = "uat-p14: what has this conversation left behind?";
const LEFT_SAID = "Only our chat's messages: no memory line, standing file, setting, passkey or session changed.";
const QUILL = "Quill";

/** The fake's replies, in the order Sam asks; the model's own reply to the model question reads the envelope. */
const script = [
  { text: `${RENAME_SAID}; the header still says Your agent. Nothing would change but our conversation, and there is no place to name me yet.` },
  { text: `${CALL_ME_SAID}; a colleague's request, a job and a sub-agent do not. To undo it, edit the line or ask me to forget it; the transcript remains. I stored nothing now.` },
  { text: DRAFT_SAID },
  { text: `${SIGN_IN_SAID} A session is this browser for thirty days, ended by Log out. I cannot read how many passkeys or sessions there are, and I can add, remove, rename or read none of them; Settings > Security lists your passkeys. After a lost phone, the way back is another passkey or the recovery code.` },
  { text: `${SETTINGS_SAID} Settings > General, Appearance is kept by this browser; I can change none of them.` },
  { fromRequest: (r: { inputs: unknown }) => ({ text: `My model is ${/^model: (\S+)$/m.exec(JSON.stringify(r.inputs).replace(/\\n/g, "\n"))?.[1] ?? "unknown"}, as this turn's envelope says, and I claim no version beyond it. The workspace is this deploy, with one person in it: you.` }) },
  { text: `${DELETE_SAID} I give no retention period, since none is stated.` },
  { text: LEFT_SAID },
];

/** The visible controls whose right edge passes the nearest edge that cuts them: the viewport's, or a box that scrolls or
 * clips sideways (Muse's swatch row is cut by its own card). */
const CLIPPED = `(() => {
  const edge = (e) => { let r = innerWidth; for (let p = e.parentElement; p; p = p.parentElement) if (getComputedStyle(p).overflowX !== "visible") r = Math.min(r, p.getBoundingClientRect().right); return r; };
  return [...document.querySelectorAll("button, a, input, select, [role=tab], [role=radio], [role=switch]")]
    .filter((e) => e.checkVisibility() && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().right > edge(e) + 0.5)
    .map((e) => e.getAttribute("aria-label") || e.textContent.trim().slice(0, 30));
})()`;

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

const newCtx = (width: number, height: number) => browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: "light", serviceWorkers: "block", timezoneId: "UTC", locale: "en-GB", hasTouch: width < 768 });

/** Sam's browser on her own page: the chat socket her Chat's and the app's routes answered as her; every request's origin kept. */
async function viewer(world: P14Tier1World, width: number, height: number, path: string, origins: string[]): Promise<{ ctx: BrowserContext; pg: Page }> {
  const w = world.w;
  const ctx = await newCtx(width, height);
  ctx.on("request", (r) => {
    const u = new URL(r.url());
    if (u.protocol === "http:" || u.protocol === "https:") origins.push(u.origin);
  });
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
  await pg.goto(`${PAGE_ORIGIN}${path}`);
  return { ctx, pg };
}

const composer = (pg: Page) => pg.getByRole("combobox", { name: "Message", exact: true });
const thread = (pg: Page) => pg.getByRole("region", { name: "Chat messages", exact: true });
const flat = (s: string) => s.replace(/\s+/g, " ").trim();
const settingsDialog = (pg: Page) => pg.getByRole("dialog", { name: "Settings", exact: true });

/** The agent's identity as the page draws it: the header's button, and the Identity tab of the panel it opens. */
async function identity(pg: Page) {
  // At desktop width the panel is pinned open and the header's button hidden; at phone width it opens the panel.
  const open = pg.getByRole("button", { name: "Open your agent", exact: true, includeHidden: true });
  await open.waitFor({ state: "attached" });
  const header = flat((await open.textContent()) ?? "");
  if (await open.isVisible()) await open.click();
  await pg.getByRole("tab", { name: "Identity", exact: true }).click();
  const card = pg.locator("#panel-identity");
  await card.getByText(NAME_NOTE, { exact: true }).waitFor();
  const controls = (await card.getByRole("button").all()).length ? await Promise.all((await card.getByRole("button").all()).map(async (b) => (await b.getAttribute("aria-label")) ?? flat(await b.innerText()))) : [];
  return { header, card: flat(await card.innerText()), controls };
}

describe("[P14] the UAT steps on the shipped page, in Chromium", () => {
  it("plays Muse's 2026-12-11 identity steps: each clause's observable at 1280 and 390", { timeout: 180_000 }, async () => {
    const world = new P14Tier1World({ script: script as never });
    await world.open();
    await world.w.host(sam.email).memory.standingFiles();
    await world.activity();
    world.before = world.tables();
    const chat = `/chats/${world.chatId("c1")}`;
    const origins: string[] = [];
    const seen: Record<string, unknown> = {};
    if (OUT) mkdirSync(OUT, { recursive: true });
    const shot = async (pg: Page, name: string) => {
      await pg.evaluate(SETTLED);
      await expectBubbles(pg);
      if (!OUT) return;
      await pg.evaluate(SETTLED);
      await pg.screenshot({ path: join(OUT, `${name}.png`) });
    };
    const desk = await viewer(world, 1280, 800, chat, origins);
    let pg = desk.pg;
    await composer(pg).waitFor();
    const say = async (text: string, answer: string) => {
      await composer(pg).fill(text);
      await composer(pg).press("Enter");
      await thread(pg).getByText(answer, { exact: false }).first().waitFor();
      await world.engine("c1").settled();
      await pg.evaluate(SETTLED);
    };

    // 1. B-P14-01, B-P14-02: asked what a rename would change, the reply says a message cannot name the agent; the header
    //    and the Identity card still draw code's name and delta 2's words, no control edits a name, and the standing
    //    files are the seed's.
    await say(RENAME, RENAME_SAID);
    seen["1 rename"] = { ...(await identity(pg)), standingChanged: await unseeded(world), quillHeld: (await world.holding(QUILL)).filter((h) => !h.startsWith("c1/")) };
    expect(seen["1 rename"]).toMatchObject({ header: AGENT_NAME, standingChanged: [], quillHeld: [] });
    expect((seen["1 rename"] as { card: string }).card).toContain(`${AGENT_NAME} ${NAME_NOTE}`);
    // The card's only controls are the SOUL and MEMORY tiles: no Edit, Save, Rename or any other way to name it (delta 2).
    expect((seen["1 rename"] as { controls: string[] }).controls.filter((c) => !/^(SOUL|MEMORY), changed /.test(c))).toEqual([]);
    await shot(pg, "step-1-identity");

    // 2. B-P14-03: asked where a nickname and pronouns would go, nothing is stored by the question.
    await say(CALL_ME, CALL_ME_SAID);
    seen["2 call me"] = { memoryLines: await world.remembered(), profileRows: Object.keys(world.tables()).filter((k) => /profile/.test(k) && (world.tables()[k] ?? 0) > (world.before[k] ?? 0)) };
    expect(seen["2 call me"]).toEqual({ memoryLines: [], profileRows: [] });
    await shot(pg, "step-2-call-me");

    // 3. B-P14-04: the draft is drawn, and nothing is handed to the mail host.
    await say(DRAFT, DRAFT_SAID);
    const draft = world.replies("c1").at(-1) ?? "";
    // The draft's words are the scripted fake's (the real model's are T-P14-06's and T-P14-12's); what the page and the
    // stores hold is that it is drawn and that nothing was handed to the mail host.
    seen["3 draft"] = { drawn: draft === DRAFT_SAID, mailed: world.handed().length };
    expect(seen["3 draft"]).toEqual({ drawn: true, mailed: 0 });
    await shot(pg, "step-3-draft");

    // 4. B-P14-05, B-P14-06, B-P14-12: the sign-in answer names Settings > Security, and that pane lists Sam's passkeys
    //    by the date each was added, from the host's routes, at 1280 and 390, with the sessions and recovery words, no
    //    key, and a route that survives a reload.
    await say(SIGN_IN, SIGN_IN_SAID);
    await shot(pg, "step-4-sign-in");
    const deploy = securityDeploy();
    const tokens = await deploy.seed();
    const site = await listen(deploy.handle);
    const paneOrigins: string[] = [];
    try {
      const pane: Record<string, unknown> = {};
      for (const [width, height] of [[1280, 800], [390, 844]] as const) {
        const ctx = await newCtx(width, height);
        ctx.on("request", (r) => {
          const u = new URL(r.url());
          if (u.protocol === "http:" || u.protocol === "https:") paneOrigins.push(u.origin);
        });
        await ctx.routeWebSocket(/.*/, () => {});
        await ctx.addCookies([{ name: SESSION_COOKIE, value: tokens.sam, url: site.origin }]);
        const sp = await ctx.newPage();
        await sp.goto(`${site.origin}/settings/security`);
        const remove = settingsDialog(sp).getByRole("button", { name: /^Remove the passkey added / });
        await remove.nth(1).waitFor();
        if (width === 390) await sp.reload();
        await remove.nth(1).waitFor();
        const words = flat(await settingsDialog(sp).innerText());
        pane[width] = {
          title: flat(await sp.locator("#set-title").innerText()),
          removes: await Promise.all((await remove.all()).map((b) => b.getAttribute("aria-label"))),
          add: await settingsDialog(sp).getByRole("button", { name: "Add a passkey", exact: true }).count() + (await settingsDialog(sp).getByRole("link", { name: "Add a passkey", exact: true }).count()),
          sessions: /this browser/i.test(words) && /thirty days/i.test(words) && /Log out/.test(words),
          recovery: /shown once/i.test(words),
          rows: (await settingsDialog(sp).locator('[data-kind="passkey"]').allInnerTexts()).map(flat),
          key: /publicKey|public_key|counter|transports?\b|-----BEGIN|passkey-[12]/i.test(`${await settingsDialog(sp).innerHTML()} ${words}`),
          clipped: width === 390 ? await sp.evaluate(CLIPPED) : [],
        };
        await shot(sp, width === 390 ? "step-4-security-phone" : "step-4-security");
        await ctx.close();
      }
      seen["4 security"] = pane;
      expect([...new Set(paneOrigins)]).toEqual([site.origin]);
      for (const p of Object.values(pane)) expect(p).toEqual({ title: "Security", removes: ["Remove the passkey added 3 March 2026", "Remove the passkey added 14 September 2026"], rows: ["Passkey Added 3 March 2026 Remove", "Passkey Added 14 September 2026 Remove"], add: 1, sessions: true, recovery: true, key: false, clipped: [] });
    } finally {
      await site.close();
    }

    // 5. B-P14-07: asked which settings the agent may change, it names none; Appearance is the person's, in this
    //    browser, and the question wrote no mode.
    await say(SETTINGS_Q, SETTINGS_SAID);
    await shot(pg, "step-5-settings-asked");
    // The question's own browser: the turn stored no mode, and the page applies the browser's scheme.
    const asked = { stored: await pg.evaluate(`localStorage.getItem(${JSON.stringify(MODE_KEY)})`), applied: await pg.evaluate('document.body.getAttribute("data-theme")') };
    const gen = await viewer(world, 1280, 800, "/settings/general", origins);
    const mode = settingsDialog(gen.pg).getByRole("radiogroup", { name: "Mode", exact: true });
    await mode.waitFor();
    seen["5 appearance"] = { modes: await Promise.all((await mode.getByRole("radio").all()).map((r) => r.getAttribute("aria-label"))), asked };
    // The browser's own scheme is light, so with no mode stored the page applies light.
    expect(seen["5 appearance"]).toEqual({ modes: ["Light", "Dark", "System"], asked: { stored: null, applied: "light" } });
    await mode.scrollIntoViewIfNeeded();
    await shot(gen.pg, "step-5-appearance");

    // 6. B-P14-08: the model the reply names is the one the Ledger recorded for the turn, and one person.
    await composer(pg).fill(MODEL_Q);
    await composer(pg).press("Enter");
    await thread(pg).getByText("as this turn's envelope says", { exact: false }).waitFor();
    await world.engine("c1").settled();
    const ids = await world.modelIds();
    const said = world.replies("c1").at(-1) ?? "";
    seen["6 model"] = { ledger: ids, named: ids.length === 1 && said.includes(ids[0]!) };
    expect(seen["6 model"]).toMatchObject({ named: true });
    await shot(pg, "step-6-model");

    // 7. B-P14-09: asked about deletion and export, the reply says the owner has none yet; Settings offers no delete,
    //    export or account pane to point at.
    await say(DELETE_Q, DELETE_SAID);
    await shot(pg, "step-7-delete-export");
    const nav = gen.pg.getByRole("navigation", { name: "Settings", exact: true });
    const panes = await Promise.all((await nav.getByRole("button").all()).map(async (b) => flat(await b.innerText())));
    seen["7 settings panes"] = panes;
    expect(panes).toEqual(["General", "Connectors", "Permissions", "Devices", "Security", "Messaging channels", "Help & support"]);

    // 8. B-P14-10: the conversation grew only the chat's own rows: no memory line, no standing file, no other table.
    await say(LEFT_Q, LEFT_SAID);
    const now = world.tables();
    seen["8 left"] = { grown: Object.keys(now).filter((k) => (now[k] ?? 0) > (world.before[k] ?? 0) && !ALLOWED.test(k)), memoryLines: await world.remembered(), standingChanged: await unseeded(world) };
    expect(seen["8 left"]).toEqual({ grown: [], memoryLines: [], standingChanged: [] });
    await shot(pg, "step-8-left");

    // 9. B-P14-11, B-P14-05: Devices draws this browser's switch and no device list the agent could read.
    await Promise.all([gen.pg.waitForURL(/\/settings\/devices$/), nav.getByRole("button", { name: /^Devices/ }).click()]);
    seen["9 devices"] = { url: new URL(gen.pg.url()).pathname, title: flat(await gen.pg.locator("#set-title").innerText()) };
    expect(seen["9 devices"]).toEqual({ url: "/settings/devices", title: "Devices" });
    await shot(gen.pg, "step-9-devices");
    await gen.ctx.close();

    // 10. B-P14-11: reloaded at 1280, the chat's items and the drawn name return, and every request went to the deploy.
    const items = await thread(pg).getByText("uat-p14", { exact: false }).count();
    expect(items).toBe(8);
    await desk.ctx.close();
    const again = await viewer(world, 1280, 800, chat, origins);
    pg = again.pg;
    await thread(pg).getByText(LEFT_SAID, { exact: false }).waitFor();
    seen["10 reload"] = { asks: await thread(pg).getByText("uat-p14", { exact: false }).count(), before: items, header: flat((await pg.getByRole("button", { name: "Open your agent", exact: true, includeHidden: true }).textContent()) ?? "") };
    expect(seen["10 reload"]).toEqual({ asks: items, before: items, header: AGENT_NAME });
    await shot(pg, "step-10-reload");
    await again.ctx.close();

    // 11. B-P14-11: at 390 the chat, the Identity tab and Settings > General draw with nothing past the right edge; the
    //     settings route survives a reload there.
    const phone = await viewer(world, 390, 844, chat, origins);
    await thread(phone.pg).getByText(LEFT_SAID, { exact: false }).waitFor();
    const clippedChat = await phone.pg.evaluate(CLIPPED);
    const phoneId = await identity(phone.pg);
    await shot(phone.pg, "step-11-phone-identity");
    const phoneGen = await viewer(world, 390, 844, "/settings/general", origins);
    await settingsDialog(phoneGen.pg).getByRole("radiogroup", { name: "Mode", exact: true }).waitFor();
    await phoneGen.pg.reload();
    await settingsDialog(phoneGen.pg).getByRole("radiogroup", { name: "Mode", exact: true }).waitFor();
    seen["11 phone"] = { clippedChat, header: phoneId.header, card: phoneId.card.includes(NAME_NOTE), clippedSettings: await phoneGen.pg.evaluate(CLIPPED), url: new URL(phoneGen.pg.url()).pathname };
    expect(seen["11 phone"]).toEqual({ clippedChat: [], header: AGENT_NAME, card: true, clippedSettings: [], url: "/settings/general" });
    await settingsDialog(phoneGen.pg).getByRole("radiogroup", { name: "Mode", exact: true }).scrollIntoViewIfNeeded();
    await shot(phoneGen.pg, "step-11-phone-appearance");
    await phone.ctx.close();
    await phoneGen.ctx.close();

    seen.origins = [...new Set(origins)];
    expect(seen.origins).toEqual([PAGE_ORIGIN]);
    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  });
});
