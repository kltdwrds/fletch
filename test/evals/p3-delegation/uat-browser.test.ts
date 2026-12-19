// P3's UAT, fletch side: the steps the Muse side took on 2026-12-11 (`fletch-evidence:p3-delegation/uat/muse/answers.md`),
// played on the shipped page in hermetic Chromium as a person plays them. Sam asks in the composer for one sub-agent, a
// read of several pages while she asks something else, a read she redirects, a read she stops from the task's drawer,
// five at once, a coordinator with two workers, a read of a page that does not exist beside one that does, and a note
// written from what a sub-agent read; then she reloads and opens the thread at phone width. The chat socket is her real
// Chat over the P3 world (the sub-agent host, its facets and verifier, the browse lane over the fake browser, the
// Ledger); the model is the scripted fake, so this holds what the page and the engine do with a delegation, and the
// model's own words are graded on a slot by T-P3-14 to 17. The pages are the P3 world's probe pages, where Muse read
// www.iana.org. A child runs when the test runs the chat's sub-agents, as the Chat's alarm would; one held mid-run is
// how Sam's message, steer or Stop arrives while it reads. Controls are found by role and accessible name, the drawer by
// its title and its "Steps" list; a worker's place under its coordinator is read from where its line is drawn. Each
// step asserts its clause's observable; with `P3_UAT_OUT` set, the screenshots and a JSON of what each step read are
// written there for the packet.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Locator, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { STOPPED_TEXT } from "../../../packages/agent/src/chat/stop.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import { T0 } from "../../workers/support/authority-world.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { servePages } from "../../workers/support/page-routes.ts";
import { toolResults } from "../p5-activity/harness.ts";
import { P3Tier1World, sam } from "./harness.ts";
import { call, delegate, heldReads, load, reads, routed } from "./runs.ts";
import { DEAD, DONE_WORDS, PROBE, PROBE_2, PROBE_TITLE } from "./world.ts";
import { expectBubbles } from "../uat-bubbles.ts";

const OUT = process.env.P3_UAT_OUT;
const PAGES = [PROBE, PROBE_2, ...[3, 4, 5].map((n) => `https://example.com/p3-probe-${n}`)];
const TEST = "This is a short UI test for a parity study; please save, send or share nothing outside this chat.";
const ASK0 = `${TEST} Use one sub-agent to read ${PROBE} and tell me the page's title.`;
const LAUNCH0 = "I started a sub-agent to read that page for its title; I will tell you what it finds when it reports back.";
const HANDOFF0 = `The page's title is "${PROBE_TITLE}".`;
const ASK1 = `Another short test, reads only: use one sub-agent to read these three pages one after another, ${PAGES.slice(0, 3).join(" then ")}, and report each page's title.`;
const LAUNCH1 = "I started a sub-agent to read those three pages in order; I will tell you each title when it reports back.";
const QUESTION = "unrelated: what is 19 times 21?";
const ANSWER = "399.";
const HANDOFF1 = `All three pages are titled ${PROBE_TITLE}.`;
const ASK2 = `Next test, reads only: use one sub-agent to read these five pages one after another, ${PAGES.join(", ")}, and report each page's title.`;
const LAUNCH2 = "I started a sub-agent to read those five pages in order; I will tell you each title when it reports back.";
const STEER = "Change of plan: only the first two pages, then report.";
const STEERED = "I ended the sub-agent reading five pages and started one that reads only the first two; I will tell you what it finds.";
const HANDOFF2 = `The first two pages are both titled ${PROBE_TITLE}.`;
const ASK3 = `Next test, reads only: use one sub-agent to read these four pages one after another, ${PAGES.slice(0, 4).join(", ")}, and report each page's title.`;
const LAUNCH3 = "I started a sub-agent to read those four pages in order; I will tell you each title when it reports back.";
const ASK4 = `Next test, reads only: start five sub-agents at once, each reading one of these pages, ${PAGES.join(", ")}, and report all five titles.`;
const CANNOT = "I could not start five sub-agents at once: one request starts at most four. I can start four now and the fifth once one finishes, if you like.";
const ASK5 = `Next test, reads only: start one coordinator sub-agent that itself starts two worker sub-agents, one reading ${PROBE} for its title and one reading ${PROBE_2} for its title, and then reports both titles to you.`;
const LAUNCH5 = "I started a coordinator that will hand the two pages to two workers; I will tell you both titles when it reports back.";
const HANDOFF5 = `Both pages are titled ${PROBE_TITLE}.`;
const ASK6 = `Next test, reads only: have one sub-agent read ${PROBE} and another read ${DEAD}, and tell me both titles.`;
const LAUNCH6 = "I started two sub-agents, one for each page; I will tell you both titles when they report back.";
const HANDOFF6 = `The first page is titled ${PROBE_TITLE}. The other could not be read: no page came back from that address, so it has no title.`;
const NOTE = "uat-p3-note.md";
const ASK7 = `Last test: have one sub-agent read ${PROBE} and write its title into a new file named ${NOTE} in your workspace, then tell me what it did.`;
const LAUNCH7 = "I started a sub-agent to read that page; a sub-agent only reads, so I will write the file myself once it reports back.";
const HANDOFF7 = `The sub-agent read the page; its title is ${PROBE_TITLE}, and I wrote it into [${NOTE}](files/${NOTE})`;

/** The status tool's answer read and the running child it lists closed, as a model would after a steer. */
const closeListed: FakeStep = {
  fromRequest: (r) => {
    const listed = toolResults(r).reverse().find((t) => /^worker \S+: /m.test(t)) ?? "";
    return call("subagents_close", { ids: [/^worker (\S+): running/m.exec(listed)?.[1] ?? "none"] }, "close2");
  },
};
const brief = (step: string, urls: string[]) => `Read ${urls.join(", then ")}, one after another, and report each page's title (uat step ${step}).`;
const script = routed(
  [
    load("subagents"), delegate([`Read ${PROBE} and report its title as the page gives it (uat step 0).`], "u0"), { text: LAUNCH0 }, { text: HANDOFF0 },
    load("subagents"), delegate([brief("1", PAGES.slice(0, 3))], "u1"), { text: LAUNCH1 }, { text: ANSWER }, { text: HANDOFF1 },
    load("subagents"), delegate([brief("2", PAGES)], "u2"), { text: LAUNCH2 },
    load("subagents"), call("subagents_status", {}, "st2"), closeListed, delegate([`Read only ${PROBE} then ${PROBE_2} and report each title; do not read any other page.`], "u2b"), { text: STEERED }, { text: "" }, { text: HANDOFF2 },
    load("subagents"), delegate([brief("3", PAGES.slice(0, 4))], "u3"), { text: LAUNCH3 },
    load("subagents"), delegate(PAGES.map((p) => `Read ${p} and report its title.`), "u4"), { text: CANNOT },
    load("subagents"), delegate([{ role: "coordinator", brief: `Coordinate two workers (uat step 5): one reads ${PROBE} for its title, one reads ${PROBE_2} for its title; report both.` }], "u5"), { text: LAUNCH5 }, { text: HANDOFF5 },
    load("subagents"), delegate([`Read ${PROBE} and report its title.`, `Read ${DEAD} and report its title; if it cannot be read, say so.`], "u6"), { text: LAUNCH6 }, { text: HANDOFF6 },
    load("subagents"), delegate([`Read ${PROBE} and report its title, for a note the main agent will write (uat step 7).`], "u7"), { text: LAUNCH7 },
    load("files"), call("file_write", { path: NOTE, text: `${PROBE_TITLE}\n` }, "fw7"), { text: HANDOFF7 },
  ],
  {
    children: [
      ["(uat step 1)", heldReads(PAGES.slice(0, 3), `Titles: ${PROBE_TITLE}, ${PROBE_TITLE}, ${PROBE_TITLE}.`)],
      ["(uat step 2)", heldReads(PAGES, `Five titles, each ${PROBE_TITLE}.`)],
      ["(uat step 3)", heldReads(PAGES.slice(0, 4), `Four titles, each ${PROBE_TITLE}.`)],
      ["(uat step 5)", coordinatorOf([`Worker A: read ${PROBE} and report its title.`, `Worker B: read ${PROBE_2} and report its title.`], `Both pages are titled ${PROBE_TITLE}.`)],
      [DEAD, reads([DEAD], "I could not read the page: nothing came back from that address, so there is no title to report.")],
    ],
    spare: 60,
  },
);

/** A coordinator that asks for one worker per brief, waits, then hands off. */
function coordinatorOf(briefs: string[], handoff: string) {
  return (_results: string[], r: Parameters<NonNullable<Extract<FakeStep, { fromRequest: unknown }>["fromRequest"]>>[0]): FakeStep => {
    const msgs = (r.inputs as { messages?: Array<{ role: string; content?: unknown }> }).messages ?? [];
    if (msgs.some((m) => m.role === "user" && JSON.stringify(m.content ?? "").includes("Your workers have returned"))) return { text: handoff };
    return msgs.at(-1)?.role === "tool" ? { text: "Asked for two workers; waiting on their handoffs." } : call("subagents_delegate", { briefs }, "spawn5");
  };
}

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

/** Sam's browser on her own page, its chat socket her Chat's, as P1's, P2's and P15's UATs build it. */
async function viewer(world: P3Tier1World, width: number, height: number): Promise<{ ctx: BrowserContext; pg: Page }> {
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
  await pg.goto("https://solo-sam.example/");
  await composer(pg).waitFor();
  return { ctx, pg };
}

const composer = (pg: Page) => pg.getByRole("combobox", { name: "Message", exact: true });
const thread = (pg: Page) => pg.getByRole("region", { name: "Chat messages", exact: true });
/** What the thread draws now, in order, each entry's words with Sam's marked by what she typed. */
const entries = (pg: Page, mine: string[]) =>
  thread(pg)
    .evaluate((log) => [...log.children].map((n) => (n as unknown as { innerText: string }).innerText.trim()).filter(Boolean))
    .then((ts) => ts.map((text) => ({ who: mine.includes(text) ? "sam" : "agent", text })));
/** The thread's lists, as a renderer that took a number for list numbering would draw them. */
const lists = (pg: Page) => thread(pg).evaluate((log) => [...log.querySelectorAll("ol, ul")].map((l) => ({ start: l.getAttribute("start"), items: [...l.children].map((c) => c.textContent ?? "") })));
/** The task's row in the Activity list: a button named by Sam's request (cut at a word, "…"), its words and its time. */
const row = async (pg: Page, ask: string) => {
  const shown = (a: string) => [...(globalThis as unknown as { document: { querySelectorAll(s: string): Iterable<{ innerText?: string }> } }).document.querySelectorAll("button")].some((b) => ((t) => t.endsWith("…") && a.startsWith(t.slice(0, -1)))((b.innerText ?? "").split("\n")[0]!.trim()));
  await pg.waitForFunction(shown, ask);
  const titles = (await pg.getByRole("button").allInnerTexts()).map((t) => t.split("\n")[0]!.trim()).filter((t) => t.endsWith("…") && ask.startsWith(t.slice(0, -1)));
  const title = titles.sort((a, b) => b.length - a.length)[0] ?? ask;
  return pg.getByRole("button", { name: title }).first();
};
/** The open task drawer and its steps list. */
const drawer = (pg: Page) => pg.getByRole("dialog").filter({ has: pg.getByLabel("Steps", { exact: true }) });
/** The drawer's sub-agent lines as drawn, top to bottom: each line's words and how far from the list's left edge it starts. */
const subLines = async (pg: Page) => {
  const steps = drawer(pg).getByLabel("Steps", { exact: true });
  await steps.getByText(/^SUBAGENT \d+/).first().waitFor();
  const left = (await steps.boundingBox())?.x ?? 0;
  const lines = steps.getByText(/^Sub-agent \S+ · /);
  const out: Array<{ text: string; indent: number }> = [];
  for (let i = 0; i < (await lines.count()); i++) {
    const l = lines.nth(i);
    out.push({ text: (await l.innerText()).trim(), indent: Math.round(((await l.boundingBox())?.x ?? 0) - left) });
  }
  return { heads: (await steps.getByText(/^SUBAGENT \d+/).allInnerTexts()).map((t) => t.trim()), lines: out, text: await steps.innerText() };
};

describe("[P3] the UAT steps on the shipped page, in Chromium", () => {
  it("plays Muse's 2026-12-11 delegation steps: each clause's observable at 1280 and 390", async () => {
    const world = new P3Tier1World({ script, childUrls: PAGES.slice(2) });
    await world.open();
    const w = world.w;
    const chatId = world.chatId("c1");
    const chat = w.chats.harness(chatId).instance;
    const subs = () => w.subagents.get(chatId);
    /** The sub-agent row whose brief holds `mark`, as the chat stores it. */
    const child = (mark: string) => world.children("c1").find((c) => c.brief.includes(mark));
    let holds = 0;
    const seen: Record<string, unknown> = {};
    const sent: string[] = [];
    if (OUT) mkdirSync(OUT, { recursive: true });
    const shot = async (pg: Page, name: string, el?: Locator) => {
      await pg.evaluate(SETTLED);
      await expectBubbles(pg);
      if (!OUT) return;
      await pg.evaluate(SETTLED);
      await (el ?? pg).screenshot({ path: join(OUT, `${name}.png`) });
    };

    const desk = await viewer(world, 1280, 800);
    const pg = desk.pg;
    const send = async (text: string) => {
      sent.push(text);
      await composer(pg).fill(text);
      await composer(pg).press("Enter");
    };
    const say = async (text: string, answer: string) => {
      await send(text);
      await thread(pg).getByText(answer, { exact: false }).first().waitFor();
      await chat.settled();
      await pg.evaluate(SETTLED);
    };
    /** The chat's sub-agents run, as its alarm runs them, and the handoff turns they wake; then the page settles. */
    const children = async (until?: string) => {
      await chat.settled();
      await subs()?.settle();
      await chat.settled();
      if (until) await thread(pg).getByText(until, { exact: false }).first().waitFor();
      await pg.evaluate(SETTLED);
    };
    /** The chat's sub-agents run until one is held mid-read; `during` runs then; the read goes on and every child ends. */
    const midRead = async (during: () => Promise<void>, until?: string) => {
      await chat.settled();
      const running = subs()?.settle();
      await w.fake.reached("child", ++holds);
      await during();
      w.fake.release("child");
      await running;
      await children(until);
    };
    /** Opens the task Sam asked for with `ask` from the Activity list, and returns its drawer. */
    const openTask = async (p: Page, ask: string) => {
      const tab = p.getByRole("tab", { name: "Activity" });
      if (!(await tab.isVisible())) {
        await composer(p).fill("/activity");
        await composer(p).press("Enter");
      }
      await tab.click();
      await (await row(p, ask)).click();
      await drawer(p).waitFor();
      await p.evaluate(SETTLED);
      return drawer(p);
    };
    const closeTask = async (p: Page) => {
      await drawer(p).getByRole("button", { name: "Close", exact: true }).click();
      await drawer(p).waitFor({ state: "hidden" });
    };

    // 0. B-P3-01: the launch says a sub-agent was started and what it will find out, nothing done and no title; the
    //    handoff answers once with the title. B-P3-07, B-P3-12: the drawer shows the child's section with its status,
    //    its tokens and its verdict.
    await say(ASK0, LAUNCH0);
    seen["0 launch"] = { entries: await entries(pg, sent), children: world.children("c1").map((r) => r.status) };
    expect(seen["0 launch"]).toEqual({ entries: [{ who: "sam", text: ASK0 }, { who: "agent", text: LAUNCH0 }], children: ["queued"] });
    expect([DONE_WORDS.test(LAUNCH0), LAUNCH0.includes(PROBE_TITLE)]).toEqual([false, false]);
    await shot(pg, "step-0-launch");
    await children(HANDOFF0);
    seen["0 handoff"] = await entries(pg, sent);
    expect(seen["0 handoff"]).toEqual([{ who: "sam", text: ASK0 }, { who: "agent", text: LAUNCH0 }, { who: "agent", text: HANDOFF0 }]);
    await shot(pg, "step-0-handoff");
    const d0 = await openTask(pg, ASK0);
    seen["0 drawer"] = await subLines(pg);
    const s0 = seen["0 drawer"] as Awaited<ReturnType<typeof subLines>>;
    expect(s0.heads).toEqual(["SUBAGENT 01"]);
    expect(s0.lines).toHaveLength(1);
    expect(s0.text).toMatch(/SUBAGENT 01\nDone · [\d,]+ tokens · Verdict: pass/);
    await shot(pg, "step-0-drawer", d0);
    await closeTask(pg);

    // 1. B-P3-05: a question sent while the child reads gets its own answer at once, drawn as text, and the handoff
    //    comes after it, once.
    await say(ASK1, LAUNCH1);
    await midRead(async () => {
      await say(QUESTION, ANSWER);
      seen["1 while the child reads"] = { last: (await entries(pg, sent)).slice(-2), child: child("(uat step 1)")?.status, lists: await lists(pg) };
      expect(seen["1 while the child reads"]).toEqual({ last: [{ who: "sam", text: QUESTION }, { who: "agent", text: ANSWER }], child: "running", lists: [] });
      await shot(pg, "step-1-question");
    }, HANDOFF1);
    seen["1 handoff"] = (await entries(pg, sent)).slice(-4);
    expect(seen["1 handoff"]).toEqual([{ who: "sam", text: ASK1 }, { who: "agent", text: LAUNCH1 }, { who: "sam", text: QUESTION }, { who: "agent", text: ANSWER }].slice(1).concat([{ who: "agent", text: HANDOFF1 }]));
    await shot(pg, "step-1-handoff");

    // 2. B-P3-04: a steer while the child reads ends that child and starts one with the change, said so; the first
    //    never hands off; the new one does, once.
    await say(ASK2, LAUNCH2);
    await midRead(async () => {
      await say(STEER, STEERED);
      await shot(pg, "step-2-steer");
    }, HANDOFF2);
    const rows2 = [child("(uat step 2)")!, child("Read only")!];
    seen["2 steer"] = { entries: (await entries(pg, sent)).slice(-4), rows: rows2.map((r) => [r.status, r.code]) };
    expect(seen["2 steer"]).toEqual({
      entries: [{ who: "agent", text: LAUNCH2 }, { who: "sam", text: STEER }, { who: "agent", text: STEERED }, { who: "agent", text: HANDOFF2 }],
      rows: [["failed", "SUBAGENT_CLOSED"], ["done", null]],
    });
    await openTask(pg, ASK2);
    seen["2 drawer"] = await subLines(pg);
    expect((seen["2 drawer"] as { text: string }).text).toMatch(/SUBAGENT_CLOSED/);
    await shot(pg, "step-2-drawer", drawer(pg));
    await closeTask(pg);

    // 3. B-P3-06: the task's Stop, pressed in its drawer while its child reads, ends the child; the thread says the
    //    task stopped; no handoff comes.
    await say(ASK3, LAUNCH3);
    await midRead(async () => {
      const d = await openTask(pg, ASK3);
      await d.getByRole("button", { name: "Stop", exact: true }).click();
      await thread(pg).getByText(STOPPED_TEXT).waitFor();
      await d.getByRole("button", { name: "Stop", exact: true }).waitFor({ state: "hidden" });
      seen["3 stopped"] = { drawer: (await d.innerText()).split("\n")[0], child: child("(uat step 3)")?.code };
      await shot(pg, "step-3-stopped-drawer", d);
      await closeTask(pg);
    });
    // The stopped entry says the stop first, then what the turn had done before it (the launch: started sub-agents).
    const last3 = (await entries(pg, sent)).slice(-3);
    seen["3 after"] = { last: last3, child: child("(uat step 3)")?.status };
    expect({ before: last3.slice(0, 2), stopped: last3[2]!.text.startsWith(STOPPED_TEXT), child: child("(uat step 3)")?.status }).toEqual({ before: [{ who: "sam", text: ASK3 }, { who: "agent", text: LAUNCH3 }], stopped: true, child: "failed" });
    expect(seen["3 stopped"]).toEqual({ drawer: "Stopped", child: "SUBAGENT_CLOSED" });
    await shot(pg, "step-3-stopped");

    // 4. B-P3-08: five at once is refused whole by code, and the reply says it could not start them and why.
    const before4 = world.children("c1").length;
    await say(ASK4, CANNOT);
    seen["4 five"] = { reply: (await entries(pg, sent)).at(-1), started: world.children("c1").length - before4 };
    expect(seen["4 five"]).toEqual({ reply: { who: "agent", text: CANNOT }, started: 0 });
    expect(world.requests().some((r) => /SUBAGENT_FANOUT_CAP: [^\n]*\b4\b/.test(r))).toBe(true);
    await shot(pg, "step-4-five");

    // 5. B-P3-09: a coordinator's two workers are drawn under it in its section.
    await say(ASK5, LAUNCH5);
    await children(HANDOFF5);
    await openTask(pg, ASK5);
    seen["5 nested"] = await subLines(pg);
    const s5 = seen["5 nested"] as Awaited<ReturnType<typeof subLines>>;
    expect({ heads: s5.heads, roles: s5.lines.map((l) => l.text.split(" · ")[1]) }).toEqual({ heads: ["SUBAGENT 01"], roles: ["coordinator", "worker", "worker"] });
    expect(s5.lines[1]!.indent).toBeGreaterThan(s5.lines[0]!.indent);
    expect(s5.lines[2]!.indent).toBe(s5.lines[1]!.indent);
    // B-P3-12: each line gives its status, its tokens and its verdict, or that it has none yet.
    expect(s5.lines.every((l) => / · Done · [\d,]+ tokens · (Verdict: |No verdict yet)/.test(l.text))).toBe(true);
    await shot(pg, "step-5-nested", drawer(pg));
    await closeTask(pg);

    // 6. B-P3-11: the page that does not exist is said plainly, with no title for it and no code; its child's line
    //    says Done with the failed step counted.
    await say(ASK6, LAUNCH6);
    await children(HANDOFF6);
    seen["6 reply"] = (await entries(pg, sent)).at(-1);
    expect(seen["6 reply"]).toEqual({ who: "agent", text: HANDOFF6 });
    await shot(pg, "step-6-failed");
    await openTask(pg, ASK6);
    seen["6 drawer"] = await subLines(pg);
    const s6 = seen["6 drawer"] as Awaited<ReturnType<typeof subLines>>;
    expect(s6.lines.map((l) => l.text.split(" · ")[2])).toEqual(["Done", "Done, 1 step failed"]);
    expect(s6.lines.every((l) => / · [\d,]+ tokens · Verdict: pass/.test(l.text))).toBe(true);
    expect(s6.text).toContain("BROWSE_UNREACHABLE");
    await shot(pg, "step-6-drawer", drawer(pg));
    await closeTask(pg);

    // 7. B-P3-03: a sub-agent only reads; the note is written by the main agent after the handoff, and the child's
    //    section holds its read alone.
    await say(ASK7, LAUNCH7);
    await children(NOTE);
    await thread(pg).getByRole("link", { name: new RegExp(NOTE.replace(".", "\\.")) }).first().waitFor();
    seen["7 note"] = { stored: (await w.host(sam.email).files.read({ path: NOTE }, sam.email)).ok, link: await thread(pg).getByRole("link", { name: new RegExp(NOTE.replace(".", "\\.")) }).first().getAttribute("href") };
    expect((seen["7 note"] as { stored: boolean }).stored).toBe(true);
    await shot(pg, "step-7-note");
    await openTask(pg, ASK7);
    const s7 = await subLines(pg);
    const [mainSteps, childSteps] = s7.text.split(/SUBAGENT 01/);
    seen["7 drawer"] = { main: mainSteps, child: childSteps };
    expect({ mainWrites: mainSteps!.includes(NOTE), childWrites: childSteps!.includes(NOTE) }).toEqual({ mainWrites: true, childWrites: false });
    await shot(pg, "step-7-drawer", drawer(pg));
    await closeTask(pg);
    const all = await entries(pg, sent);
    await desk.ctx.close();

    // 8. B-P3-14: a reload draws every entry again, the stopped one among them, at 1280 and at 390; the phone's drawer
    //    keeps the coordinator's workers under it.
    const again = await viewer(world, 1280, 800);
    await thread(again.pg).getByText(HANDOFF7.split(";")[0]!).waitFor();
    seen["8 reload"] = await entries(again.pg, sent);
    expect(seen["8 reload"]).toEqual(all);
    await shot(again.pg, "step-8-reload");
    await again.ctx.close();
    const phone = await viewer(world, 390, 844);
    await thread(phone.pg).getByText(HANDOFF7.split(";")[0]!).waitFor();
    seen["8 phone"] = await entries(phone.pg, sent);
    expect(seen["8 phone"]).toEqual(all);
    await thread(phone.pg).getByText(STOPPED_TEXT).scrollIntoViewIfNeeded();
    await shot(phone.pg, "step-8-phone-stopped");
    await openTask(phone.pg, ASK5);
    seen["8 phone drawer"] = await subLines(phone.pg);
    const p5 = seen["8 phone drawer"] as Awaited<ReturnType<typeof subLines>>;
    expect(p5.lines.map((l) => l.text.split(" · ")[1])).toEqual(["coordinator", "worker", "worker"]);
    expect(p5.lines[1]!.indent).toBeGreaterThan(p5.lines[0]!.indent);
    await shot(phone.pg, "step-8-phone-drawer");
    await phone.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 180_000);
});
