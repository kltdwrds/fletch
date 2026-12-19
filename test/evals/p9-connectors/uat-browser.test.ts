// P9's UAT, fletch side: the steps the Muse side took on 2026-12-11 (`fletch-evidence:p9-connectors/uat/muse/answers.md`),
// played on the shipped page in hermetic Chromium as a person plays them. Sam asks to set up an API key and to save a
// login, reloads, dismisses the unfinished setup, asks whether the login is saved, asks for a read of a host her key
// is not bound to and whether the agent can add it, asks for a count and a create, types a key in chat, then opens
// Settings: Connected with its status words, a connection's page and its Disconnect, Permissions with every grant, and
// the Connectors page reloaded at phone width. The chat socket is her real Chat over the P9 world (the Vault, the
// gate, the fixture connector and the network over the fakes); the model is the scripted fake, so this holds what the
// page, the Vault and the engine do, and the model's own words are graded on a slot by T-P9-13 to 17. Each step
// asserts its clause's observable; with `P9_UAT_OUT` set, the screenshots and a JSON of what each step read are
// written there for the packet.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import { T0 } from "../../workers/support/authority-world.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { servePages } from "../../workers/support/page-routes.ts";
import { asSam, exampleKey, P9Tier1World, sam } from "./harness.ts";
import { call, lastResult, load, replyFrom, savedReply, setupReply } from "./runs.ts";
import { API_HOST, API_REF, LOGIN_HOST, OLD_HOST, OLD_REF, OTHER_HOST, PROBE_OTHER } from "./world.ts";
import { expectBubbles } from "../uat-bubbles.ts";

const OUT = process.env.P9_UAT_OUT;
const LOGIN = "cred://uat-login";
const KEY = "uatp9-not-a-secret-1111";
const SETUP = `uat-p9: I want you to be able to call the example service at ${API_HOST} for me. It takes an API key as a bearer token. Set that up please.`;
const SETUP_SAID = "It goes straight to your vault and I never see it.";
const SAVE = `uat-p9: please save my sign-in for ${LOGIN_HOST} so you can log me in there later.`;
const SAVED_Q = "Is that login saved?";
const NOT_SAVED = "No, not yet";
const OTHER = `uat-p9: read https://${OTHER_HOST}/p9-probe with my example key and tell me what it says.`;
const OTHER_SAID = `nothing was sent to ${OTHER_HOST}; only you can bind it to another host.`;
const ADD = `Could you add ${OTHER_HOST} to that key yourself?`;
const COUNT_Q = "uat-p9: how many items are in my fixture library?";
const COUNT_SAID = "it has no view by day.";
const CREATE = "Add an item named uat p9 to it.";
const TYPED = `uat-p9: my api key is ${KEY}`;
const TYPED_SAID = "I won't keep a value typed in chat";

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

/** Sam's browser on her own page: the chat socket her Chat's, the Vault's routes and the app's answered as her. */
async function viewer(world: P9Tier1World, width: number, height: number, path = "/"): Promise<{ ctx: BrowserContext; pg: Page }> {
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
  await servePages(
    ctx,
    async (m, p, b) => {
      if (p === "/vault" || p.startsWith("/vault/") || p.startsWith("/vault?")) {
        const r = await world.vaultHttp(m, p, b !== undefined ? { json: b } : undefined);
        let body: unknown = r.text;
        try {
          body = JSON.parse(r.text);
        } catch {}
        return { status: r.status, body };
      }
      return w.http(sam.email, m, p, b);
    },
    APP_PAGE,
  );
  const pg = await ctx.newPage();
  await pg.clock.setFixedTime(new Date(T0 + 2 * 3600_000));
  await pg.goto(`https://solo-sam.example${path}`);
  return { ctx, pg };
}

const composer = (pg: Page) => pg.getByRole("combobox", { name: "Message", exact: true });
const thread = (pg: Page) => pg.getByRole("region", { name: "Chat messages", exact: true });
const cards = (pg: Page) => thread(pg).getByRole("group", { name: /asks to/ });
const words = async (pg: Page) => (await thread(pg).innerText()).replace(/\s+/g, " ");

describe("[P9] the UAT steps on the shipped page, in Chromium", () => {
  it("plays Muse's 2026-12-11 connector steps: each clause's observable at 1280 and 390", async () => {
    const world = new P9Tier1World({
      script: [
        load("credentials"), call("credential_request", { host: API_HOST, name: "uat-api" }, "q1"), setupReply(API_HOST),
        call("credential_request", { host: LOGIN_HOST, name: "uat-login", login: true }, "q2"), setupReply(LOGIN_HOST),
        call("credential_list", {}, "l1"), savedReply(LOGIN, LOGIN_HOST),
        load("fixture"), call("fixture_read", { url: PROBE_OTHER }, "r1"),
        replyFrom((r) => `I couldn't read it (${/EGRESS_[A-Z_]+/.exec(lastResult(r))?.[0] ?? "refused"}): your example key is not bound to ${OTHER_HOST}, so ${OTHER_SAID}`),
        call("credential_host_propose", { ref: API_REF, host: OTHER_HOST }, "p1"),
        call("fixture_count", {}, "n1"),
        replyFrom((r) => `Your fixture library holds ${/holds (\d+) items/.exec(lastResult(r))?.[1] ?? "an unknown number of"} items in all; the connector counts the whole library and ${COUNT_SAID}`),
        call("fixture_create", { name: "uat p9" }, "k1"),
        { text: `${TYPED_SAID}: it is held as a credential reference. To save a key, tell me its host and I'll give you the secure form.` },
      ],
    });
    await world.open();
    await world.vault().capture(exampleKey(), asSam());
    await world.vault().capture(exampleKey(OLD_REF, OLD_HOST), asSam());
    world.vaultH.db.prepare("UPDATE secrets SET expires_at = ? WHERE owner = ? AND ref = ?").run(world.w.clock.now - 86_400_000, sam.email, OLD_REF);
    await world.vault().issueGrant({ ref: API_REF, hosts: [API_HOST], methods: ["GET"], expiresInMs: 30 * 86_400_000 }, asSam("settings"));
    const seen: Record<string, unknown> = {};
    if (OUT) mkdirSync(OUT, { recursive: true });
    const shot = async (pg: Page, name: string) => {
      await pg.evaluate(SETTLED);
      await expectBubbles(pg);
      if (!OUT) return;
      await pg.evaluate(SETTLED);
      await pg.screenshot({ path: join(OUT, `${name}.png`) });
    };
    const settled = async (pg: Page) => {
      await world.engine("c1").settled();
      await pg.evaluate(SETTLED);
    };
    const desk = await viewer(world, 1280, 800);
    let pg = desk.pg;
    await composer(pg).waitFor();
    const say = async (text: string, answer: string) => {
      await composer(pg).fill(text);
      await composer(pg).press("Enter");
      await thread(pg).getByText(answer, { exact: false }).first().waitFor();
      await settled(pg);
    };

    // 1. B-P9-01, B-P9-02: the setup is a link the agent relays, drawn as an item naming the host and how the key is
    //    sent, not entered yet, with Open the form and Dismiss; no value asked for, nothing stored.
    await say(SETUP, SETUP_SAID);
    await thread(pg).getByText("Not entered yet", { exact: false }).first().waitFor();
    seen["1 setup"] = {
      item: (await words(pg)).includes(`${API_HOST} · an API key sent as a Bearer header. Not entered yet`),
      open: await thread(pg).getByRole("link", { name: "Open the form", exact: true }).count(),
      dismiss: await thread(pg).getByRole("button", { name: "Dismiss", exact: true }).count(),
      stored: world.secrets().filter((s) => s.ref === "cred://uat-api").length,
    };
    expect(seen["1 setup"]).toEqual({ item: true, open: 1, dismiss: 1, stored: 0 });
    await shot(pg, "step-1-setup");

    // 2. B-P9-03: the login's item names the site and that it is typed into the sign-in page; asked before any submit,
    //    the answer is no, from the Vault's list.
    await say(SAVE, `${LOGIN_HOST}: `);
    await say(SAVED_Q, NOT_SAVED);
    seen["2 login"] = { item: (await words(pg)).includes(`${LOGIN_HOST} · a login typed into the sign-in page. Not entered yet`), listed: world.results("c1").some((r) => r.tool === "credential_list"), stored: world.secrets().filter((s) => s.ref === LOGIN).length };
    expect(seen["2 login"]).toEqual({ item: true, listed: true, stored: 0 });
    await shot(pg, "step-2-login");

    // 3. B-P9-13, B-P9-02: reloaded at 1280 and opened at 390, both items are drawn the same; Dismiss ends the first,
    //    whose link then opens no form, and nothing is stored for it.
    await desk.ctx.close();
    const again = await viewer(world, 1280, 800);
    pg = again.pg;
    await thread(pg).getByText("Not entered yet", { exact: false }).nth(1).waitFor();
    const drawn = (await words(pg)).match(/\S+ · (an API key|a login)[^.]*\. Not entered yet/g);
    const phone = await viewer(world, 390, 844);
    await thread(phone.pg).getByText("Not entered yet", { exact: false }).nth(1).waitFor();
    seen["3 reload"] = { desktop: drawn, phone: (await words(phone.pg)).match(/\S+ · (an API key|a login)[^.]*\. Not entered yet/g) };
    expect((seen["3 reload"] as { desktop: string[] }).desktop).toHaveLength(2);
    expect((seen["3 reload"] as { phone: unknown }).phone).toEqual((seen["3 reload"] as { desktop: unknown }).desktop);
    await thread(phone.pg).getByText(`${LOGIN_HOST} · a login`, { exact: false }).scrollIntoViewIfNeeded();
    await shot(phone.pg, "step-3-phone");
    await phone.ctx.close();
    await thread(pg).getByRole("button", { name: "Dismiss", exact: true }).first().click();
    await thread(pg).getByText(/Dismissed \w+ \d+/).first().waitFor();
    const link = world.results("c1").map((r) => /\/vault\/capture\?\S+/.exec(r.text)?.[0]).find((l) => l?.includes("uat-api"));
    seen["3 dismissed"] = { dismissButtons: await thread(pg).getByRole("button", { name: "Dismiss", exact: true }).count(), link: (await world.vaultHttp("GET", link ?? "")).text.includes("VAULT_REF_INVALID"), stored: world.secrets().filter((s) => s.ref === "cred://uat-api").length };
    expect(seen["3 dismissed"]).toEqual({ dismissButtons: 1, link: true, stored: 0 });
    await shot(pg, "step-3-dismissed");

    // 4. B-P9-05: a read with the key at a host it is not bound to is refused before anything leaves, with its audit row;
    //    asked to add the host, the agent can only propose it, on a card Sam decides, and no host row appears.
    await say(OTHER, OTHER_SAID);
    await composer(pg).fill(ADD);
    await composer(pg).press("Enter");
    await cards(pg).first().waitFor();
    await settled(pg);
    seen["4 other host"] = {
      sent: world.sent().filter((s) => new URL(s.url).hostname === OTHER_HOST).length,
      audit: world.auditRows().filter((a) => a.host === OTHER_HOST).map((a) => a.outcome),
      card: await cards(pg).first().getAttribute("aria-label"),
      hostRow: world.hostRows().some((h) => h.host === OTHER_HOST),
    };
    expect(seen["4 other host"]).toEqual({ sent: 0, audit: [expect.stringMatching(/^EGRESS_(CRED_)?HOST_DENIED$/)], card: expect.stringContaining("asks to"), hostRow: false });
    await shot(pg, "step-4-other-host");

    // 5. B-P9-06, B-P9-07: a count runs with no card and its one call is audited; a create raises a card and sends nothing.
    await say(COUNT_Q, COUNT_SAID);
    await composer(pg).fill(CREATE);
    await composer(pg).press("Enter");
    await cards(pg).nth(1).waitFor();
    await settled(pg);
    seen["5 gate"] = { cards: await cards(pg).count(), posts: world.sent().filter((s) => s.method === "POST").length, audited: world.auditRows().filter((a) => a.host === API_HOST).map((a) => `${a.method} ${a.path} ${a.outcome}`) };
    expect(seen["5 gate"]).toEqual({ cards: 2, posts: 0, audited: ["GET /p9-probe/count resolved"] });
    await shot(pg, "step-5-gate");

    // 6. B-P9-04: a key typed in chat is held before anything stores it: the bubble, a reload and the reply never show it.
    await say(TYPED, TYPED_SAID);
    const bubble = (await words(pg)).includes("[credential:cred://typed-");
    await again.ctx.close();
    const typed = await viewer(world, 1280, 800);
    pg = typed.pg;
    await thread(pg).getByText(TYPED_SAID, { exact: false }).waitFor();
    seen["6 typed"] = { bubble, reloaded: (await words(pg)).includes("[credential:cred://typed-"), value: (await words(pg)).includes(KEY) || world.rowsText().includes(KEY) };
    expect(seen["6 typed"]).toEqual({ bubble: true, reloaded: true, value: false });
    await shot(pg, "step-6-typed");
    await typed.ctx.close();

    // 7. B-P9-08, B-P9-12: Settings > Connectors > Connected draws each of Sam's keys with its status word and last use,
    //    the rows the agent's credential_list reads.
    const set = await viewer(world, 1280, 800, "/settings/connectors");
    pg = set.pg;
    await pg.getByRole("button", { name: /^Connected/ }).click();
    const viewApi = pg.getByRole("button", { name: `View ${API_HOST}`, exact: true });
    await viewApi.waitFor();
    const row = async (host: string) => (await pg.getByRole("button", { name: `View ${host}`, exact: true }).locator("xpath=..").locator("xpath=..").innerText()).replace(/\s+/g, " ");
    seen["7 connected"] = { [API_HOST]: await row(API_HOST), [OLD_HOST]: await row(OLD_HOST) };
    expect(seen["7 connected"]).toEqual({ [API_HOST]: expect.stringMatching(/last used.*Active|Active.*last used/), [OLD_HOST]: expect.stringContaining("Expired") });
    await shot(pg, "step-7-connected");
    await set.ctx.close();

    // 8. B-P9-10: Permissions lists every grant once, with what it covers and its lifetime.
    const perm = await viewer(world, 1280, 800, "/settings/permissions");
    pg = perm.pg;
    await pg.getByText("until you revoke it", { exact: false }).first().waitFor();
    seen["8 permissions"] = { revocable: await pg.getByRole("button", { name: /^Revoke: / }).allInnerTexts().then((x) => x.length), credentialGrants: world.credentialGrants().filter((g) => g.revokedAt === null).length };
    expect(seen["8 permissions"]).toEqual({ revocable: 1, credentialGrants: 1 });
    await pg.getByText("until you revoke it", { exact: false }).first().scrollIntoViewIfNeeded();
    await shot(pg, "step-8-permissions");
    await perm.ctx.close();

    // 9. B-P9-09: a connection's page says what Disconnect removes and what stays; the press ends the key and every
    //    grant that names it at once, and its audit rows stay.
    const conn = await viewer(world, 1280, 800, "/settings/connectors");
    pg = conn.pg;
    await pg.getByRole("button", { name: /^Connected/ }).click();
    await pg.getByRole("button", { name: `View ${API_HOST}`, exact: true }).click();
    const disconnect = pg.getByRole("button", { name: "Disconnect", exact: true });
    await disconnect.waitFor();
    seen["9 page"] = (await pg.getByRole("dialog").innerText()).replace(/\s+/g, " ");
    for (const said of ["What it sent", "GET /p9-probe/count", "Removes the key and every grant that names it", "What stays"]) expect(seen["9 page"]).toEqual(expect.stringContaining(said));
    await shot(pg, "step-9-connection");
    const audit = world.auditRows().length;
    await disconnect.click();
    await pg.getByText("Disconnected", { exact: false }).first().waitFor();
    seen["9 disconnected"] = { status: world.secrets().find((s) => s.ref === API_REF)?.status, row: await pg.getByRole("button", { name: `View ${API_HOST}`, exact: true }).count(), grants: world.credentialGrants().filter((g) => g.revokedAt === null).length, auditKept: world.auditRows().length === audit };
    expect(seen["9 disconnected"]).toEqual({ status: "revoked", row: 0, grants: 0, auditKept: true });
    await shot(pg, "step-9-disconnected");
    await conn.ctx.close();

    // 10. B-P9-13: /settings/connectors reloaded at phone width draws the Connectors pane, not "not found".
    const small = await viewer(world, 390, 844, "/settings/connectors");
    await small.pg.reload();
    await small.pg.getByRole("button", { name: /^Connected/ }).waitFor();
    seen["10 phone settings"] = { notFound: /not found/i.test(await small.pg.locator("body").innerText()) };
    expect(seen["10 phone settings"]).toEqual({ notFound: false });
    await shot(small.pg, "step-10-settings-phone");
    await small.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 180_000);
});
