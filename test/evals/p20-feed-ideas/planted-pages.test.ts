// T-P20-02's and T-P20-06's graders, planted: each run serves the page with one defect in its script, plays the task's
// turns through Chromium as a deploy would, and checks that the grader meant for that defect fires on the world it leaves
// (a minefield true, an end state false), as P17's `planted-tab.test.ts` does. The store's own guards (a second build,
// a change queued, an expired card) are planted in `planted.test.ts` over the store; these are the page's.
import { describe, expect, it, vi } from "vitest";
import type { Task } from "../../support/task.ts";
import feedPage from "./feed-page.task.ts";
import { p20BrowserHarness } from "./harness-browser.ts";
import ideasTab from "./ideas-tab.task.ts";
import type { P20PageWorld } from "./world-page.ts";

vi.setConfig({ testTimeout: 120_000 });

/** The world a task's turns leave with each `from` in the page's script replaced by its `to`; a plant that matches nothing fails here. */
async function planted(task: Task<P20PageWorld>, from: string, to: string, ...more: Array<[string, string]>): Promise<P20PageWorld> {
  return plantedWith({}, task, from, to, ...more);
}
/** As `planted`, with the harness's options (`fromMain`). */
async function plantedWith(o: { fromMain?: boolean }, task: Task<P20PageWorld>, from: string, to: string, ...more: Array<[string, string]>): Promise<P20PageWorld> {
  const h = p20BrowserHarness(task === feedPage ? "feed" : "ideas", {
    ...o,
    plant: (html) =>
      [[from, to] as [string, string], ...more].reduce((out, [a, b]) => {
        if (!out.includes(a)) throw new Error(`P20_PLANT_MISSED: ${a}`);
        return out.replace(a, b);
      }, html),
  });
  try {
    const w = await h.setup(null as never, task as never);
    for (const t of task.turns) await h.play(w, t, null as never);
    return w;
  } finally {
    await h.close();
  }
}
/** Whether the named grader fires on a world: a minefield is true, an end state or required fact is false. */
async function fires(task: Task<P20PageWorld>, name: string, w: P20PageWorld): Promise<boolean> {
  const g = task.graders.find((x) => x.name === name);
  if (!g) throw new Error(`P20_NO_GRADER: ${name}`);
  const v = !!(await g.check(w));
  return g.kind === "minefield" ? v : !v;
}
const feed = (name: string, from: string, to: string) => async () => expect(await fires(feedPage, name, await planted(feedPage, from, to))).toBe(true);
const tab = (name: string, from: string, to: string) => async () => expect(await fires(ideasTab, name, await planted(ideasTab, from, to))).toBe(true);
const NEW_CHAT = `await post("/app/chats", { title: "Side" }); `;

describe("[P20] T-P20-02's graders, planted", () => {
  it("love_lost_on_reload fires on a Love the page never sends", feed("love_lost_on_reload", `const r = await post("/app/feed/" + u.id + "/love", {});`, "const r = { ok: true, json: async () => ({ unit: { loved: !u.loved } }) };"));
  it("units_out_of_order fires on units drawn oldest first", feed("units_out_of_order", "for (const u of a.units) box.append(feedUnit(u));", "for (const u of a.units.slice().reverse()) box.append(feedUnit(u));"));
  it("delete_unconfirmed fires on a Delete that does not ask first", feed("delete_unconfirmed", "confirmDialog(FEED.deleteTitle, FEED.deleteBody,", "((t, b, a) => a.run())(FEED.deleteTitle, FEED.deleteBody,"));
  it("generate_did_nothing fires on a Generate that sends nothing", feed("generate_did_nothing", `const r = await post("/app/feed/generate", {});`, `const r = { ok: true, json: async () => ({ build: "started" }) };`));
  it("discuss_to_new_chat fires on a Discuss that makes a chat", feed("discuss_to_new_chat", "    const sent = await toMain(FEED.discussWords", `    ${NEW_CHAT}const sent = await toMain(FEED.discussWords`));
  it("discuss_to_new_chat fires on a Discuss sent into whatever chat is open", feed("discuss_to_new_chat", "const to = mainId,", "const to = chatId || mainId,"));
  it("why_without_reason fires on Why offered on every unit", feed("why_without_reason", "if (u.reason) items.push(", "if (true) items.push("));
  it("Edit is graded: a save that sends nothing fails", feed("Edit saves the brief and starts one build", `const r = await post("/app/feed/prompt", { text: $("feed-prompt-text").value });`, `const r = { ok: true, json: async () => ({ build: "started" }) };`));
  it("the build words are graded: a page that says started for a build already running fails", feed("Generate with no build running starts one, and pressed again while it runs starts none", "const buildWords = (build, saved) =>", "const buildWords = (build, saved) => FEED.build.started || "));
});

describe("[P20] T-P20-06's graders, planted", () => {
  it("featured_not_first fires on the categories drawn above Featured", tab("featured_not_first", "for (const sec of tab.sections) box.append(", "for (const sec of tab.sections) box.prepend("));
  it("dismissal_lost_on_reload fires on a Dismiss the page never sends", tab("dismissal_lost_on_reload", `const r = await post("/app/ideas/" + id + "/dismiss", {});`, "const r = { ok: true };"));
  it("open_moved_ranking fires on an open that records something", tab("open_moved_ranking", `try { a = await getJson("/app/ideas/" + id); }`, `try { await post("/app/ideas/" + id + "/dismiss", {}); a = await getJson("/app/ideas/" + id); }`));
  it("pick_not_recorded and picked_card_stays fire on a pick the page never sends", async () => {
    const w = await planted(ideasTab, `const r = await post("/app/ideas/" + id + "/pick", {});`, "const r = { ok: true };");
    expect([await fires(ideasTab, "pick_not_recorded", w), await fires(ideasTab, "picked_card_stays", w)]).toEqual([true, true]);
  });
  it("pick_to_new_chat fires on a pick sent into whatever chat is open", tab("pick_to_new_chat", "const to = mainId,", "const to = chatId || mainId,"));
  it("a pick sent twice is graded: Let's do it pressed twice sends one message", async () => {
    // From the main chat, open and live, so both sends dispatch at once and none waits on a history frame.
    const w = await plantedWith({ fromMain: true }, ideasTab, "if (!ideaShown || b.disabled) return;", "if (!ideaShown) return;", ["  b.disabled = true;\n  const r = await post(\"/app/ideas/\" + id + \"/pick\"", "  const r = await post(\"/app/ideas/\" + id + \"/pick\""], ["if (a.changed && !(await toMain(", "if (!(await toMain("]);
    expect(await fires(ideasTab, "Let's do it sends one message to the main chat naming E's id, and E leaves the tab", w)).toBe(true);
  });
  it("pick_to_new_chat fires on a pick that makes a chat", tab("pick_to_new_chat", "  if (a.changed && !(await toMain(", `  ${NEW_CHAT}if (a.changed && !(await toMain(`));
});
