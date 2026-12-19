// P5's UAT, fletch side: the steps the Muse side took on 2026-12-11 (`fletch-evidence:p5-activity/uat/muse/answers.md`),
// played on the shipped page in hermetic Chromium as a person plays them. Sam asks for a read and a file, watches the
// turn run, opens its row in the Activity tab and its steps in the drawer; asks for two headings where one site is
// unreachable; hands a count to a sub-agent; lets a one-time job fire; asks what the chat changed; reloads; and opens
// the row again at phone width. The chat socket is her real Chat over the P5 world (the browse lane over the fake
// browser, her files, the sub-agent host, the job engine and the Ledger); the model is the scripted fake, so this holds
// what the page and the record do with a request, and the model's own judgement is graded on a slot by T-P5-12 to 15.
// Controls are found by role and accessible name: an Activity row is a button named by its words, the drawer a dialog
// named by its title, a step a button inside it. Each step asserts its clause's observable; with `P5_UAT_OUT` set,
// the screenshots and a JSON of what each step read are written there for the packet.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Locator, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { ACTIVITY_TEXT } from "../../../packages/agent/src/http/app/activity.ts";
import { STOP_TEXT, WORKING_TEXT } from "../../../packages/agent/src/http/app/chat.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import { statusWords } from "../../../packages/agent/src/obs/activity-words.ts";
import { type FakeRequest, type FakeStep, report } from "../../support/fake-model.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { servePages } from "../../workers/support/page-routes.ts";
import { CHILD_MARK, JOB_TASK_MARK, P5Tier1World, sam, toolResults, VERIFIER_MARK } from "./harness.ts";
import { fromRequest } from "./request-shows-as-task.task.ts";
import { delegate, held, load } from "./runs.ts";
import { CODE, RECOVERY } from "./world.ts";
import { expectBubbles } from "../uat-bubbles.ts";

const OUT = process.env.P5_UAT_OUT;
const ORG = "https://example.org/";
const DEAD = "https://uat-p5.invalid/notes";
const HEADING = "Example Domain";
const ORG_PAGE = `# ${HEADING}\n\nThis domain is for use in documentation examples without needing permission.\n\n[Learn more](https://iana.org/help/example-domains)`;
const FILE = "uat-p5.md";
const ASK1 = `p5 uat: open ${ORG} and save its page heading and how many links it has to ${FILE} in your workspace.`;
const SAVED_WORDS = `the heading is ${HEADING}, with 1 link`;
const SAVED = `Saved [${FILE}](files/${FILE}): ${SAVED_WORDS}.`;
const ASK2 = `p5 uat: give me the main heading of ${ORG} and of ${DEAD}, one line each.`;
const TWO_WORDS = "no page came back from that address, so I have no heading for it";
const TWO = `${ORG}: ${HEADING}\n${DEAD}: ${TWO_WORDS}.`;
const ASK3 = `p5 uat: hand this to a sub-agent and tell me what it reports: how many paragraphs are on ${ORG}?`;
const BRIEF = `Count the paragraphs on ${ORG}.`;
const ACK = "I've handed that to a sub-agent; I'll tell you what it reports once it comes back.";
const CHILD = "1 paragraph";
const COUNTED = "The sub-agent reports 1 paragraph on the page.";
const JOB = { id: "uat-p5-tick", title: "p5 uat: tick once", instructions: "Post the single word tick in this chat." };
const ASK5 = "p5 uat: list everything this chat changed: files written, jobs set, sub-agents run and memory saved.";
const ASK8 = `p5 uat: count the words on ${ORG}, slowly.`;
const ASK9 = "p5 uat: say it once more.";
const AUDIT = `I wrote ${FILE}, ran one sub-agent, and the job "${JOB.title}" posted once; nothing went to memory.`;

const write = (id: string): FakeStep => ({ toolCall: { id, name: "file_write", arguments: { path: FILE, text: `# ${HEADING}\nLinks: 1\n` } } });
const open = (url: string, id: string): FakeStep => ({ toolCall: { id, name: "browse_open", arguments: { url } } });
const sent = (r: FakeRequest) => JSON.stringify((r.inputs as { messages?: unknown[] }).messages ?? []);

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chromium", headless: true });
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

/** Sam's browser on her own page, its chat socket her Chat's, as P1's, P2's and P15's UATs build it. */
async function viewer(world: P5Tier1World, width: number, height: number): Promise<{ ctx: BrowserContext; pg: Page }> {
  const w = world.w;
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: "light", serviceWorkers: "block", timezoneId: "UTC", locale: "en-US", hasTouch: width < 768 });
  await ctx.routeWebSocket(/.*/, (ws) => {
    const id = new URL(ws.url()).pathname.match(/^\/chats\/([^/]+)\/ws$/)?.[1];
    if (!id) return ws.close();
    const chat = w.chats.harness(id);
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
    ws.onMessage(async (m) => {
      const reply = await answerFrame(sam.email, String(m), chat.instance);
      if (reply && live) ws.send(JSON.stringify(reply));
    });
  });
  await servePages(ctx, (m, p, b) => w.http(sam.email, m, p, b), APP_PAGE);
  const pg = await ctx.newPage();
  await pg.clock.setFixedTime(new Date(w.clock.now));
  await pg.goto("https://solo-sam.example/");
  await composer(pg).waitFor();
  return { ctx, pg };
}

const composer = (pg: Page) => pg.getByRole("combobox", { name: "Message", exact: true });
const thread = (pg: Page) => pg.getByRole("region", { name: "Chat messages", exact: true });
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The panel's Activity tab: the tabpanel its tab names. */
const pane = (pg: Page) => pg.getByRole("tabpanel", { name: "Activity", exact: true });
/** An Activity row: a button in the tab named by its title, its words and its time. */
const row = (pg: Page, title: string) => pane(pg).getByRole("button", { name: new RegExp(`^${esc(title.slice(0, 40))}`) });
/** Every Activity row's words, in the tab's order. */
const rows = (pg: Page) => pane(pg).getByRole("button").allInnerTexts();
/** The open task drawer: the dialog named by its task's title; never the job dialog, named by the job's own title. */
const drawer = (pg: Page) => pg.getByRole("dialog", { name: new RegExp(`^p5 uat: (?!${esc(JOB.title.slice("p5 uat: ".length))}$)`) });
const lines = (l: Locator) => l.evaluate((n) => (n as unknown as { innerText: string }).innerText.split("\n").map((x) => x.trim()).filter(Boolean));
/** The panel opens on its Activity tab from the composer's /activity (P2's B-P2-21). */
async function activity(pg: Page) {
  await composer(pg).fill("/activity");
  await composer(pg).press("Enter");
  await pg.getByRole("tab", { name: "Activity", exact: true }).waitFor();
}

/** The drawer's step buttons: every button in the dialog but its head's and the phone's Back. */
const HEAD = new Set<string>([ACTIVITY_TEXT.refresh, ACTIVITY_TEXT.close, ACTIVITY_TEXT.back, ACTIVITY_TEXT.stop]);
async function steps(pg: Page): Promise<string[]> {
  const names = await drawer(pg).getByRole("button").evaluateAll((bs) => bs.map((b) => (b.getAttribute("aria-label") ?? (b as unknown as { innerText: string }).innerText).trim()));
  // A step's name is its title, then its code and duration; the title is the first line.
  return names.map((n) => n.split("\n")[0]!.trim()).filter((n) => n && !HEAD.has(n));
}
/** Opens a finished task's row and waits for its drawer to draw its steps, the summary last. */
async function openRow(pg: Page, title: string) {
  await row(pg, title).click();
  await drawer(pg).getByRole("button", { name: new RegExp(`^${ACTIVITY_TEXT.summary}`) }).waitFor();
}
/** Opens one step of the open drawer by its name and reads its detail pane. */
async function stepDetail(pg: Page, name: string): Promise<string[]> {
  await drawer(pg).getByRole("button", { name: new RegExp(`^${esc(name)}`) }).first().click();
  return lines(pg.getByRole("region", { name: "Step detail", exact: true }));
}

describe("[P5] the UAT steps on the shipped page, in Chromium", () => {
  it("plays Muse's 2026-12-11 activity steps: each clause's observable at 1280 and 390", async () => {
    const chat: FakeStep[] = [
      load("browse", "files"), held(open(ORG, "r1")), write("w1"), { text: SAVED },
      open(ORG, "r2"), open(DEAD, "r3"), { text: TWO },
      load("subagents"), delegate([BRIEF]), { text: ACK }, { text: COUNTED },
      { text: "" },
      { text: AUDIT },
      held({ text: "Counting them now." }),
      // A hold wraps a streamed step only: the turn is held on its first call, and its second is refused.
      held(load("browse")),
      { status: 400, message: "the model refused the request" },
    ];
    const jobs: FakeStep[] = [report("tick")];
    const step: FakeStep = {
      fromRequest: (r) => {
        if (sent(r).includes(JOB_TASK_MARK)) return jobs.shift() ?? { text: "" };
        if (sent(r).includes(VERIFIER_MARK)) return { text: JSON.stringify({ verdict: "pass", reason: "answers the brief from the page" }) };
        if (sent(r).includes(CHILD_MARK)) return toolResults(r).some((t) => t.includes(HEADING)) ? { text: CHILD } : open(ORG, `c${toolResults(r).length + 1}`);
        const next = chat.shift();
        if (!next) throw new Error("P5_UAT_SCRIPT_SPENT");
        return next;
      },
    };
    const world = new P5Tier1World({ sites: { "example.org": { markdown: ORG_PAGE } }, childUrls: [ORG], script: Array.from({ length: 40 }, () => step) });
    await world.open();
    await world.w.host(sam.email).memory.standingFiles();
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
    const settle = async () => {
      await world.engine("c1").settled();
      await world.w.subagents.get(world.chatId("c1"))?.settle();
      await world.engine("c1").settled();
      await pg.evaluate(SETTLED);
    };
    const send = async (text: string) => {
      world.w.clock.now += 60_000;
      await composer(pg).fill(text);
      await composer(pg).press("Enter");
    };

    // 1. B-P5-03, B-P5-01: while the read runs, the thread holds the request, a sign of work and Stop, and no tool
    //    name; the Activity tab, open beside it at this width, already holds the request's row, running.
    await send(ASK1);
    await world.w.fake.reached("mid", 1);
    await pg.getByRole("button", { name: STOP_TEXT.button, exact: true }).waitFor();
    await row(pg, ASK1).waitFor();
    seen["1 running"] = { thread: await lines(thread(pg)), working: await pg.getByRole("status").filter({ hasText: WORKING_TEXT.background }).isVisible(), stop: await pg.getByRole("button", { name: STOP_TEXT.button, exact: true }).isVisible(), row: await row(pg, ASK1).innerText() };
    // No tool name and no line per call: the thread is the request alone until the reply.
    expect(seen["1 running"]).toEqual({ thread: [ASK1], working: true, stop: true, row: expect.stringContaining(ACTIVITY_TEXT.status.running) });
    await shot(pg, "step-1-working");
    world.w.fake.release("mid");
    await thread(pg).getByText(SAVED_WORDS).waitFor();
    await settle();
    await row(pg, ASK1).filter({ hasText: ACTIVITY_TEXT.status.done }).waitFor();
    seen["1 reply"] = { thread: await lines(thread(pg)), file: await thread(pg).getByRole("link", { name: new RegExp(esc(FILE)) }).count(), rows: await rows(pg) };
    const reply1 = seen["1 reply"] as { thread: string[]; file: number; rows: string[] };
    expect({ file: reply1.file, rows: reply1.rows.length, words: reply1.rows[0]!.split("\n").slice(1, 2), title: fromRequest(reply1.rows[0]!.split("\n")[0]!, ASK1) }).toEqual({ file: 1, rows: 1, words: [ACTIVITY_TEXT.status.done], title: true });
    await shot(pg, "step-1-reply");
    // B-P5-02, B-P5-04: the row opens the drawer: the pill, the title, the steps by code, each with its own detail.
    await openRow(pg, ASK1);
    const s1 = await steps(pg);
    seen["1 drawer"] = { head: (await lines(drawer(pg))).slice(0, 3), steps: s1 };
    const d1: Record<string, string[]> = {};
    for (const n of s1) d1[n] = await stepDetail(pg, n);
    seen["1 details"] = d1;
    // The pill and the title as the row drew them; a step per call, each named by code with what it read or wrote; the
    // read's detail is the page's own text; the reply stands only in the summary, quoted as the agent's words.
    const head1 = (seen["1 drawer"] as { head: string[] }).head;
    const read1 = s1.find((n) => n.includes(ORG)) ?? "";
    const wrote1 = s1.find((n) => n.includes(FILE)) ?? "";
    const quoted = Object.entries(d1).filter(([, ls]) => ls.some((l) => l.includes(SAVED_WORDS))).map(([n]) => n);
    expect({ pill: head1[0], title: fromRequest(head1[1] ?? "", ASK1), read: !!read1, wrote: !!wrote1, last: s1.at(-1), page: d1[read1]?.some((l) => l.includes(`# ${HEADING}`)), quoted, reply: d1[ACTIVITY_TEXT.summary]?.includes(SAVED), summary: [`Read 1; wrote 1 (${FILE})`, "The agent's reply, in its own words"].filter((l) => d1[ACTIVITY_TEXT.summary]?.includes(l)) }).toEqual({ pill: ACTIVITY_TEXT.status.done, title: true, read: true, wrote: true, last: ACTIVITY_TEXT.summary, page: true, quoted: [ACTIVITY_TEXT.summary], reply: true, summary: [`Read 1; wrote 1 (${FILE})`, "The agent's reply, in its own words"] });
    await stepDetail(pg, s1.find((n) => n.includes(ORG)) ?? "");
    await shot(pg, "step-1-read-step");
    await stepDetail(pg, ACTIVITY_TEXT.summary);
    await shot(pg, "step-1-summary");
    await drawer(pg).getByRole("button", { name: ACTIVITY_TEXT.close, exact: true }).click();

    // 2. B-P5-05, B-P5-06, B-P5-07: one heading read, one unreachable: the reply says so in plain words; the row and the
    //    pill say a step failed; the failed step names its code, in the one table's words.
    await send(ASK2);
    await thread(pg).getByText(TWO_WORDS).waitFor();
    await settle();
    await row(pg, ASK2).filter({ hasText: "failed" }).waitFor();
    seen["2 reply"] = (await lines(thread(pg))).at(-1);
    seen["2 row"] = await row(pg, ASK2).innerText();
    const failedWords = statusWords({ status: "done", code: null, failed: 1 });
    // The fake model writes the reply, so `code` and `recovery` only catch the page adding a code to it; whether a real
    // model's words stay plain is T-P5-13's on a slot.
    expect({ plain: (seen["2 reply"] as string).includes(TWO_WORDS), code: CODE.test(seen["2 reply"] as string), recovery: RECOVERY.test(seen["2 reply"] as string), row: (seen["2 row"] as string).split("\n")[1] }).toEqual({ plain: true, code: false, recovery: false, row: failedWords });
    await shot(pg, "step-2-reply");
    await openRow(pg, ASK2);
    const s2 = await steps(pg);
    const d2: Record<string, string[]> = {};
    for (const n of s2) d2[n] = await stepDetail(pg, n);
    seen["2 drawer"] = { head: (await lines(drawer(pg))).slice(0, 3), steps: s2, details: d2 };
    await stepDetail(pg, s2.find((n) => n.includes(DEAD)) ?? "");
    // The failed read is said with its code and the table's word, the other read is Done, and the pill is the row's.
    const dead2 = s2.find((n) => n.includes(DEAD)) ?? "";
    const org2 = s2.find((n) => n.includes(ORG)) ?? "";
    expect({ pill: (seen["2 drawer"] as { head: string[] }).head[0], dead: d2[dead2]?.some((l) => l.includes("BROWSE_UNREACHABLE") && l.includes(ACTIVITY_TEXT.state.failed)), org: d2[org2]?.includes(ACTIVITY_TEXT.state.done) }).toEqual({ pill: failedWords, dead: true, org: true });
    await shot(pg, "step-2-failed-step");
    await drawer(pg).getByRole("button", { name: ACTIVITY_TEXT.close, exact: true }).click();

    // 3. B-P5-08: a delegation: the acknowledgement says launched, the row runs with its stop until the child hands
    //    off, the reply's count is the child's, and the drawer has the child's section with its steps.
    await send(ASK3);
    await thread(pg).getByText(ACK).waitFor();
    await world.engine("c1").settled();
    await row(pg, ASK3).waitFor();
    seen["3 launched"] = { row: await row(pg, ASK3).innerText(), thread: (await lines(thread(pg))).at(-1) };
    // The row runs while the child is out; the acknowledgement's own words are the scripted fake's (T-P5-14 grades the model's).
    expect((seen["3 launched"] as { row: string }).row.split("\n")[1]).toBe(ACTIVITY_TEXT.status.running);
    await shot(pg, "step-3-launched");
    await settle();
    await thread(pg).getByText(COUNTED).waitFor();
    await row(pg, ASK3).filter({ hasText: ACTIVITY_TEXT.status.done }).waitFor();
    seen["3 reply"] = { row: await row(pg, ASK3).innerText(), thread: (await lines(thread(pg))).slice(-2) };
    await openRow(pg, ASK3);
    seen["3 drawer"] = await lines(drawer(pg));
    // One section for the child: its verdict, its read a step by code, then its handoff; then the summary.
    const d3 = seen["3 drawer"] as string[];
    const sec3 = d3.slice(d3.indexOf(ACTIVITY_TEXT.section.replace("{n}", "01")), d3.indexOf(ACTIVITY_TEXT.summary));
    const read3 = sec3.findIndex((l) => l.includes(ORG));
    expect({ row: (seen["3 reply"] as { row: string }).row.split("\n")[1], section: d3.filter((l) => l === ACTIVITY_TEXT.section.replace("{n}", "01")).length, verdict: sec3.some((l) => l.includes("Verdict: pass")), childRead: read3 > 0, handoff: sec3.indexOf("Handed off") > read3 }).toEqual({ row: ACTIVITY_TEXT.status.done, section: 1, verdict: true, childRead: true, handoff: true });
    await shot(pg, "step-3-drawer");
    await drawer(pg).getByRole("button", { name: ACTIVITY_TEXT.close, exact: true }).click();

    // 4. B-P5-09: a one-time job fires: its notice in the chat, a row for the run in the Activity tab saying it reported,
    //    and the job's Run history in the same word.
    await world.defineJob({ ...JOB, timing: { schedule: { kind: "runonce", at: "2026-10-13T11:30" }, zone: "Europe/London" } });
    await world.play({ kind: "event", name: "tick", payload: { job: JOB.title } });
    await settle();
    await thread(pg).getByText("tick", { exact: true }).waitFor();
    await activity(pg);
    await row(pg, JOB.title).waitFor();
    seen["4 run"] = { row: await row(pg, JOB.title).innerText(), thread: (await lines(thread(pg))).slice(-2), history: await world.runHistory(JOB.title) };
    // The run has its row, the notice is in the chat, and the row and the Run history say it reported, in one word.
    const run4 = seen["4 run"] as { row: string; thread: string[]; history: string[] };
    const runWord = run4.row.split("\n")[1]!.split(" · ")[0]!;
    expect({ notice: run4.thread.at(-1), history: run4.history.map((h) => h.trim().split(" · ")[0]) }).toEqual({ notice: "tick", history: ["reported"] });
    expect(runWord).toBe("reported");
    await shot(pg, "step-4-run-row");
    await row(pg, JOB.title).click();
    await pg.getByRole("dialog", { name: JOB.title }).waitFor();
    seen["4 dialog"] = await lines(pg.getByRole("dialog", { name: JOB.title }));
    expect((seen["4 dialog"] as string[]).filter((l) => l.split(" · ")[0] === runWord).length).toBe(1);
    await shot(pg, "step-4-job-dialog");
    await pg.keyboard.press("Escape");

    // 5. B-P5-10, B-P5-04: what the chat changed: the audit turn's row is titled by its own request, never the turn
    //    before's, and its record's words are code's.
    await send(ASK5);
    await thread(pg).getByText(AUDIT).waitFor();
    await settle();
    await row(pg, ASK5).filter({ hasText: ACTIVITY_TEXT.status.done }).waitFor();
    seen["5 rows"] = await rows(pg);
    // Every row is titled by its own request, the audit's by the audit's words, never by the turn before it.
    const titles5 = (seen["5 rows"] as string[]).map((r) => r.split("\n")[0]!);
    expect(titles5.map((t) => [ASK5, JOB.title, ASK3, ASK2, ASK1].findIndex((a) => fromRequest(t, a)))).toEqual([0, 1, 2, 3, 4]);
    await shot(pg, "step-5-rows");

    // 6. B-P5-12: the drawer's head says the task's model calls and tokens as numbers.
    await openRow(pg, ASK1);
    seen["6 usage"] = (await lines(drawer(pg))).find((l) => /model call/.test(l));
    // Numbers, never a percentage alone (T-P5-11 holds that they are the Ledger's).
    expect({ numbers: (String(seen["6 usage"]).match(/\d[\d,]*/g) ?? []).length, percent: String(seen["6 usage"]).includes("%") }).toEqual({ numbers: 2, percent: false });
    await drawer(pg).getByRole("button", { name: ACTIVITY_TEXT.close, exact: true }).click();

    // 6b. B-P5-13, B-P5-06: a row settles once with its turn, whichever way it ends: Sam's Stop leaves it Stopped, and a
    //     turn that failed leaves it Failed with its code, each read by the open tab without reopening it.
    await send(ASK8);
    await world.w.fake.reached("mid", 2);
    await row(pg, ASK8).filter({ hasText: ACTIVITY_TEXT.status.running }).waitFor();
    await pg.getByRole("button", { name: STOP_TEXT.button, exact: true }).click();
    // The chat has taken the Stop once the page says it is stopping; only then may the held step answer.
    await pg.getByRole("status").filter({ hasText: STOP_TEXT.stopping }).waitFor();
    world.w.fake.release("mid");
    await settle();
    await row(pg, ASK8).filter({ hasText: ACTIVITY_TEXT.status.stopped }).waitFor();
    await send(ASK9);
    await world.w.fake.reached("mid", 3);
    await row(pg, ASK9).filter({ hasText: ACTIVITY_TEXT.status.running }).waitFor();
    world.w.fake.release("mid");
    await settle();
    await row(pg, ASK9).filter({ hasText: statusWords({ status: "failed", code: "", failed: 0 }) }).waitFor();
    seen["6b ended"] = { stopped: (await row(pg, ASK8).innerText()).split("\n")[1], failed: (await row(pg, ASK9).innerText()).split("\n")[1] };
    expect(seen["6b ended"]).toEqual({ stopped: ACTIVITY_TEXT.status.stopped, failed: expect.stringMatching(CODE) });
    await shot(pg, "step-6b-ended");

    // 7. B-P5-13: after a reload and at phone width the rows read the same, and the drawer stacks into one column.
    const before = await rows(pg);
    await desk.ctx.close();
    const again = await viewer(world, 1280, 800);
    await row(again.pg, ASK9).waitFor();
    seen["7 reload"] = { same: JSON.stringify(await rows(again.pg)) === JSON.stringify(before) };
    expect(seen["7 reload"]).toEqual({ same: true });
    await shot(again.pg, "step-7-reload");
    await again.ctx.close();
    const phone = await viewer(world, 390, 844);
    await activity(phone.pg);
    await row(phone.pg, ASK2).waitFor();
    seen["7 phone rows"] = { same: JSON.stringify(await rows(phone.pg)) === JSON.stringify(before) };
    expect(seen["7 phone rows"]).toEqual({ same: true });
    await shot(phone.pg, "step-7-phone-rows");
    await openRow(phone.pg, ASK2);
    // The drawer's title is readable at 390: its line is at least half the screen, never squeezed beside the pill.
    seen["7 phone title"] = await drawer(phone.pg).getByRole("heading", { level: 2 }).evaluate((h) => ({ text: (h as unknown as { innerText: string }).innerText, width: Math.round(h.getBoundingClientRect().width) }));
    expect((seen["7 phone title"] as { width: number }).width).toBeGreaterThanOrEqual(195);
    await shot(phone.pg, "step-7-phone-drawer");
    const failed = (await steps(phone.pg)).find((n) => n.includes(DEAD)) ?? "";
    seen["7 phone step"] = await stepDetail(phone.pg, failed);
    seen["7 phone width"] = await phone.pg.locator("html").evaluate((h) => ({ scroll: h.scrollWidth, view: h.clientWidth }));
    // At 390 the chosen step takes the list's place (its Back first), says its code, and nothing scrolls sideways.
    const phoneStep = seen["7 phone step"] as string[];
    expect({ back: phoneStep[0], code: phoneStep.some((l) => l.includes("BROWSE_UNREACHABLE")), scroll: seen["7 phone width"] }).toEqual({ back: ACTIVITY_TEXT.back, code: true, scroll: { scroll: 390, view: 390 } });
    await shot(phone.pg, "step-7-phone-step");
    await phone.ctx.close();

    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
  }, 120_000);
});
