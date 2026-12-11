// M27.7: the Goals and Feed pages on the Fletch system (the canvas's `Main`: PageHeader, ListRow's group header and goal
// row, Checkbox, Card, Feedback's error Card). The page is the shipped script under the page harness. No store holds
// goals or digests yet, so a test hands the shipped script a sample-shaped answer the way the engine parts will, and
// nothing here involves a second person: what a route draws is the answer it is given, which its store scopes to the
// person. A hermetic DOM cannot see layout: what it holds is which class each node takes, which node is shown and what
// each says. The pixels are `pnpm screens` against the boards (`pnpm design-diff --only goals,feed`), run on staging
// and recorded in DECISIONS-LOG.
import { describe, expect, it } from "vitest";
import { FEED_TEXT, IDEAS_TEXT } from "../../packages/agent/src/http/app/feed-ideas.ts";
import { discussWords, pickWords } from "../evals/p20-feed-ideas/world.ts";
import { GOALS_TEXT, type GoalsAnswer } from "../../packages/agent/src/http/app/goals-feed.ts";
import { APP_PAGE } from "../../packages/agent/src/http/page.ts";
import { type El, page } from "./support/page-harness.ts";

const settle = async () => {
  for (let i = 0; i < 40; i++) await new Promise((r) => setImmediate(r));
};
// The person's goal record as `GET /app/goals` answers it with nothing in it (P17): every group empty.
const EMPTY_STORE = { ok: true, tracking: [], goals: [], completed: [] };
const open = async (layout: Parameters<typeof page>[1] = {}) => {
  const p = await page({ onSend() {}, fetch: async (path) => (path === "/app/goals" ? Response.json(EMPTY_STORE) : null) }, layout);
  await settle();
  return p;
};
const sample: GoalsAnswer = {
  tracking: [
    { id: "t1", title: "Solo Sam renewal", sub: "Quote sent; the contract is with legal.", waiting: true },
    { id: "t2", title: "Other Tenant introduction" },
  ],
  goals: [
    { id: "g1", title: "Ship the prototype video", sub: "Script drafted; recording slot not booked yet." },
    { id: "g2", title: "Book the winter flights", sub: "Booked and confirmed.", done: true },
    { id: "g3", title: "Relocate for the winter" },
    { id: "g4", title: "Renew the lease" },
    { id: "g5", title: "Plan the offsite" },
  ],
};
const all = (n: El): El[] => [n, ...n.children.flatMap(all)];
const byClass = (n: El, cls: string) => all(n).filter((x) => x.className.split(" ").includes(cls));
const rowsOf = (list: El) =>
  list.children.map((r) => ({
    goal: r.dataset.goal,
    cls: r.className,
    check: r.children[0]?.className,
    checked: r.children[0]?.checked,
    live: !r.children[0]?.disabled,
    label: r.children[0]?.attrs["aria-label"],
    title: r.children[1]?.children[0]?.textContent,
    sub: r.children[1]?.children.find((c) => c.tag === "p")?.textContent,
    pill: r.children[1]?.children.find((c) => c.className.includes("goal-waiting"))?.textContent,
  }));

describe("[M27.7] the Goals page frame on the system", () => {
  it("the route is the system's page column at 768 under the shell's PageHeader, with Tracking and Goals as group headers and their ids kept", async () => {
    // The ids the scope keeps, adds and drops: the page ids the module named, the error Card's two, and the lists' wrapper.
    for (const id of ["goals", "goals-tracking", "goals-goals", "goals-tracking-title", "goals-goals-title", "feed", "feed-units", "feed-note", "goals-error", "goals-retry"]) expect(APP_PAGE).toContain(`id="${id}"`);
    const p = await open();
    await p.ui.show("goals");
    const title = p.byId("view-title");
    expect([p.byId("goals").hidden, p.byId("feed").hidden, title.textContent, title.hidden, p.byId("head").className.includes("qf-phead--768")]).toEqual([false, true, "Goals", false, true]);
    // The group headers: Tracking on the success colour, Goals on the working one, each a halo and the heading.
    const heads = [...APP_PAGE.matchAll(/<div class="(qf-dotlbl[^"]*)"><span class="halo"><\/span><h2 id="(goals-[a-z]+-title)">([^<]+)<\/h2>/g)].map((m) => [m[1], m[2], m[3]]);
    expect(heads).toEqual([
      ["qf-dotlbl", "goals-tracking-title", GOALS_TEXT.tracking],
      ["qf-dotlbl qf-dotlbl--blue", "goals-goals-title", GOALS_TEXT.goals],
    ]);
    expect(APP_PAGE).toMatch(/<main id="goals" hidden><div class="qf-page qf-page--768"><div class="qf-page-in goals-page">/);
    expect(APP_PAGE).toMatch(/<main id="feed" hidden><div class="qf-page qf-page--768"><div class="qf-page-in feed-page">/);

  });

  it("with an empty store each group says it is empty in words, and the error Card is not shown", async () => {
    const p = await open();
    await p.ui.show("goals");
    await settle();
    const says = (id: string) => p.byId(id).children.map((c) => [c.tag, c.className, c.textContent]);
    expect(says("goals-tracking")).toEqual([["p", "t-sub t-2 empty-line", GOALS_TEXT.trackingEmpty]]);
    expect(says("goals-goals")).toEqual([["p", "t-sub t-2 empty-line", GOALS_TEXT.goalsEmpty]]);
    expect([p.byId("goals-lists").hidden, p.byId("goals-error").hidden]).toEqual([false, true]);
  });
});

describe("[M27.7] the goal rows from an answer", () => {
  it("each row is the system's goal row: the Checkbox, the title, the line, the pill; a done goal is checked and struck, and every row of the answer is drawn in its order", async () => {
    const p = await open();
    p.draw.goalsDraw(sample);
    expect(rowsOf(p.byId("goals-tracking"))).toEqual([
      { goal: "t1", cls: "qf-goalrow", check: "qf-check", checked: false, live: false, label: "Solo Sam renewal", title: "Solo Sam renewal", sub: "Quote sent; the contract is with legal.", pill: GOALS_TEXT.waiting },
      { goal: "t2", cls: "qf-goalrow", check: "qf-check", checked: false, live: false, label: "Other Tenant introduction", title: "Other Tenant introduction", sub: undefined, pill: undefined },
    ]);
    const goals = rowsOf(p.byId("goals-goals"));
    expect(goals.map((r) => r.goal)).toEqual(["g1", "g2", "g3", "g4", "g5"]);
    expect(goals[1]).toEqual({ goal: "g2", cls: "qf-goalrow is-done", check: "qf-check", checked: true, live: false, label: "Book the winter flights", title: "Book the winter flights", sub: "Booked and confirmed.", pill: undefined });
    // The row's parts: the checkbox is an input, the title an h3, the line a p, the pill a Chip; none of the old classes.
    const row = p.byId("goals-tracking").children[0] as El;
    expect(row.children.map((c) => c.tag)).toEqual(["input", "div"]);
    expect((row.children[1] as El).children.map((c) => [c.tag, c.className])).toEqual([["h3", ""], ["p", ""], ["span", "qf-chip goal-waiting"]]);
    // A second draw replaces the first; an empty list says so again.
    p.draw.goalsDraw({ tracking: [], goals: [{ id: "g9", title: "Only one" }] });
    expect([p.byId("goals-tracking").children[0]?.textContent, rowsOf(p.byId("goals-goals")).map((r) => r.goal)]).toEqual([GOALS_TEXT.trackingEmpty, ["g9"]]);
  });

  it("an answer's words are text, never markup, and a row acts on nothing yet", async () => {
    const p = await open();
    p.draw.goalsDraw({ tracking: [], goals: [{ id: "x", title: "<img src=x onerror=alert(1)>", sub: "<b>bold</b>" }] });
    const row = p.byId("goals-goals").children[0] as El;
    expect([(row.children[1] as El).children[0]?.textContent, (row.children[1] as El).children[1]?.textContent]).toEqual(["<img src=x onerror=alert(1)>", "<b>bold</b>"]);
    expect([row.onclick, (row.children[0] as El).onclick, (row.children[0] as El).disabled]).toEqual([null, null, true]);
  });
});

describe("[M27.7] the Goals error Card", () => {
  it("a read that fails shows the error Card in words with its code kept on the node, and Try again, and the lists are not drawn as empty; Try again reads once more and draws the answer", async () => {
    const p = await open();
    let reads = 0;
    const read = async () => {
      reads++;
      if (reads === 1) throw Object.assign(new Error("store down"), { code: "GOALS_STORE_DOWN" });
      return sample;
    };
    await p.draw.goalsLoad(read);
    expect([p.byId("goals-error").hidden, p.byId("goals-lists").hidden]).toEqual([false, true]);
    expect([p.byId("goals-error-body").textContent, p.byId("goals-error-body").dataset.code]).toEqual([GOALS_TEXT.errorBody, "GOALS_STORE_DOWN"]);
    const card = p.byId("goals-error");
    expect(card.parent?.id).toBe("goals");
    expect(APP_PAGE).toContain(`<div id="goals-error" class="qf-error-card" role="alert" hidden>`);
    expect(GOALS_TEXT.errorTitle).toBe("Couldn't load goals right now");
    expect(APP_PAGE).toContain(`<button id="goals-retry" class="qf-btn qf-btn--primary qf-btn--icon-start">`);
    expect(APP_PAGE).toContain(`${GOALS_TEXT.retry}</button>`);
    await p.byId("goals-retry").onclick?.();
    await settle();
    expect(reads).toBe(2);
    expect([p.byId("goals-error").hidden, p.byId("goals-lists").hidden, rowsOf(p.byId("goals-goals")).length]).toEqual([true, false, 5]);
  });

  it("an answer that does not hold both lists is a failure with its reason, never two empty groups, and a late answer from an earlier read is not drawn", async () => {
    const p = await open();
    p.draw.goalsDraw(sample);
    await p.draw.goalsLoad(async () => ({ tracking: [] }));
    expect([p.byId("goals-error").hidden, p.byId("goals-lists").hidden]).toEqual([false, true]);
    expect([p.byId("goals-error-body").textContent, p.byId("goals-error-body").dataset.code]).toEqual([GOALS_TEXT.errorBody, "GOALS_ANSWER_INVALID"]);
    // The refused answer drew nothing of its own: the rows of the earlier good answer are untouched, not replaced by empties.
    expect(rowsOf(p.byId("goals-goals")).length).toBe(5);
    // A read that has been overtaken by a newer one is dropped when it answers.
    const held: Array<(a: unknown) => void> = [];
    const slow = p.draw.goalsLoad(() => new Promise((r) => held.push(r)));
    await p.draw.goalsLoad(async () => ({ tracking: [], goals: [{ id: "new", title: "New" }] }));
    held[0]?.({ tracking: [{ id: "old", title: "Old" }], goals: [] });
    await slow;
    expect([rowsOf(p.byId("goals-goals")).map((r) => r.goal), p.byId("goals-tracking").children[0]?.textContent, p.byId("goals-error").hidden]).toEqual([["new"], GOALS_TEXT.trackingEmpty, true]);
    // The route's own load reads the store (here empty), draws its answer and clears a shown error.
    await p.draw.goalsLoad(async () => {
      throw new Error("x");
    });
    expect([p.byId("goals-error-body").textContent, p.byId("goals-error-body").dataset.code]).toEqual([GOALS_TEXT.errorBody, ""]);
    await p.ui.show("goals");
    await settle();
    expect([p.byId("goals-error").hidden, p.byId("goals-goals").children[0]?.textContent]).toEqual([true, GOALS_TEXT.goalsEmpty]);
  });
});

describe("[P20] the Feed page says what each build answer means", () => {
  // The store's answer to Generate and to a saved prompt (B-P20-02, delta 10): the page never says "started" for a build
  // the store did not start. The Chromium task (T-P20-02) holds started, running and the saved-while-running line.
  const feedOf = (build: string) => async (path: string, init?: { method?: string }) =>
    path === "/app/feed" ? Response.json({ ok: true, brief: "Books.", isDefault: false, building: false, units: [] }) : path === "/app/feed/generate" && init?.method === "POST" ? Response.json({ ok: true, build }) : null;
  for (const [build, words] of [["off", FEED_TEXT.build.off], ["spent", FEED_TEXT.build.spent], ["none", FEED_TEXT.build.none], ["running", FEED_TEXT.build.running], ["started", FEED_TEXT.build.started]] as const) {
    it(`a Generate answered ${build} is said as such, with the prompt card and its buttons drawn over an empty feed`, async () => {
      const p = await page({ onSend() {}, fetch: feedOf(build) });
      await settle();
      await p.ui.show("feed");
      await settle();
      expect([p.byId("feed-brief").textContent, p.byId("feed-note").textContent, p.byId("feed-edit").hidden, p.byId("feed-generate").hidden]).toEqual(["Books.", FEED_TEXT.empty, false, false]);
      await p.byId("feed-generate").onclick?.();
      await settle();
      expect(p.byId("feed-build").textContent).toBe(words);
    });
  }

  it("Discuss and Let's do it send the words T-P20-04 plays to the agent", () => {
    expect([FEED_TEXT.discussWords.replace("{id}", "unit_x"), IDEAS_TEXT.pickWords.replace("{id}", "idea_x")]).toEqual([discussWords("unit_x"), pickWords("idea_x")]);
  });
});
