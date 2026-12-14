// P20's feed and ideas record (deltas 1 to 4, 8, 9; D-0041) on the production path: `PersonFeed` over a Person object's
// migrated storage, its loops through `feed/wiring.ts`, and the `feed` and `ideas` namespaces as a chat reaches them.
// Each guard is planted: another person's call, a second build while one runs, an unchanged brief, the agent's Love or
// dismissal, a unit or idea that does not check (a link, no rating, a low rating, a repeat), the expiry, the ranking's
// direction, the refused share, and the purge. Nothing here has an outbox: the feed's only way out of the deploy is the loops' model call (the contract's private-data row).
import { describe, expect, it } from "vitest";
import { feedNamespaces } from "../../packages/agent/src/feed/tools.ts";
import { DEFAULT_BRIEF, type FeedResult, IDEA_LIFE_MS, type Idea, SCHEMA } from "../../packages/agent/src/feed/store.ts";
import { purgeWork } from "../../packages/agent/src/lifecycle/offboarding.ts";
import { FEED_LOOPS, LoopSettings } from "../../packages/agent/src/loops/registry.ts";
import { PERSON_MIGRATIONS } from "../../packages/agent/src/migrations/catalog.ts";
import { ToolRegistry } from "../../packages/agent/src/tools/registry.ts";
import { authorityWorld, person } from "./support/authority-world.ts";
import { writeFlagFindings } from "./write-tools.ts";

const sam = person("sam-solo");
const pat = person("pat-solo");
const DAY = 86_400_000;
const unit = (title: string, body = "Two sentences of plain text. No link anywhere.") => ({ title, kicker: "Quillmere", category: "Books", body, reason: "Sam reads Quillmere." });
const idea = (title: string, category: string, r = [4, 4, 4]) => ({ title, summary: `${title}, summarised.`, how_it_works: "The agent does it and reports back.", category, relevance: r[0], novelty: r[1], feasibility: r[2] });

function world(script: NonNullable<Parameters<typeof authorityWorld>[0]>["script"] = []) {
  const w = authorityWorld({ stores: true, goals: true, feed: true, seed: [sam, pat], script });
  return { w, f: w.host(sam.email).feed, s: w.host(sam.email).feed.store };
}
const ok = <T extends FeedResult>(r: FeedResult) => {
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r as Exclude<T, { ok: false }>;
};
const tab = async (s: ReturnType<typeof world>["s"]) => (ok(await s.call({ op: "ideas" }, sam.email, "person")) as { tab: { featured: Idea[]; sections: Array<{ category: string; ideas: Idea[] }> } }).tab;

describe("[P20] the feed and ideas record (D-0041)", () => {
  it("is one migration of four new tables, and every call is the owner's alone", async () => {
    const m = PERSON_MIGRATIONS.find((x) => x.name === "person.feed");
    expect(m?.release).toBe("p20");
    expect(SCHEMA.match(/CREATE TABLE IF NOT EXISTS (\w+)/g)).toEqual(["CREATE TABLE IF NOT EXISTS feed_state", "CREATE TABLE IF NOT EXISTS feed_units", "CREATE TABLE IF NOT EXISTS ideas", "CREATE TABLE IF NOT EXISTS idea_events"]);
    expect(SCHEMA).not.toMatch(/outbox|fleet/i);
    const { s } = world();
    expect(await s.call({ op: "brief" }, pat.email, "person")).toMatchObject({ ok: false, code: "FEED_NOT_OWNER" });
    expect(await s.call({ op: "brief" }, sam.email, "person")).toMatchObject({ ok: true, brief: DEFAULT_BRIEF, isDefault: true, building: false });
  });

  it("a real brief change starts one build, an unchanged save and a second ask while it runs start none (B-P20-02)", async () => {
    const { w, f, s } = world();
    const armed: string[] = [];
    const arm = async () => void armed.push("x");
    expect(await f.call({ op: "brief-set", text: "Books and Formula 1." }, sam.email, "person", arm)).toMatchObject({ ok: true, changed: true, build: "started" });
    expect(await f.call({ op: "brief-set", text: "Books and Formula 1." }, sam.email, "agent", arm)).toMatchObject({ ok: true, changed: false, build: "none" });
    expect(await f.call({ op: "generate" }, sam.email, "person", arm)).toMatchObject({ ok: true, build: "running" });
    expect(armed).toEqual(["x"]);
    expect(s.buildsStarted()).toBe(1);
    // A marker from a build that died is stale after half an hour, so the next ask starts one.
    w.clock.now += 31 * 60_000;
    expect(await f.call({ op: "generate" }, sam.email, "person", arm)).toMatchObject({ build: "started" });
    expect(await s.call({ op: "brief-set", text: "" }, sam.email, "agent")).toMatchObject({ ok: false, code: "FEED_INVALID" });
  });

  it("an ask during a cron edition starts no second build, and a run clears only its own marker (B-P20-02)", async () => {
    const { w, f, s } = world([{ text: JSON.stringify({ units: [unit("One")] }) }, { text: JSON.stringify({ units: [unit("Two")] }) }]);
    const arm = async () => {};
    // The tick runs up to its first await before the ask, as an alarm waiting on the model would.
    const cron = f.tick("feed-editions");
    expect(await f.call({ op: "generate" }, sam.email, "person", arm)).toMatchObject({ build: "running" });
    await cron;
    expect(s.building()).toBe(false);
    expect(s.buildsStarted()).toBe(0);
    // A cron run gone stale lets an ask start its own build; the cron's end leaves that marker in place.
    w.clock.now += 2 * 3_600_000;
    const late = f.tick("feed-editions");
    w.clock.now += 31 * 60_000;
    expect(await f.call({ op: "generate" }, sam.email, "person", arm)).toMatchObject({ build: "started" });
    await late;
    expect(s.pendingBuild()).not.toBeNull();
  });

  it("with the editions loop switched off, an ask starts nothing and says so (delta 10)", async () => {
    const { w, f, s } = world();
    new LoopSettings({ sql: w.host(sam.email).sql }, FEED_LOOPS).set("feed-editions", { enabled: false });
    const armed: string[] = [];
    const arm = async () => void armed.push("x");
    expect(await f.call({ op: "brief-set", text: "Books." }, sam.email, "person", arm)).toMatchObject({ ok: true, changed: true, building: false, build: "off" });
    expect(await f.call({ op: "generate" }, sam.email, "person", arm)).toMatchObject({ ok: true, build: "off" });
    expect(armed).toEqual([]);
    expect(s.buildsStarted()).toBe(0);
    const gen = feedNamespaces(s, sam.email)[0]!.tools.find((t) => t.name === "feed_generate")!;
    const said = JSON.stringify((await gen.execute("c", {} as never)).content);
    expect(said).toMatch(/switched off/);
    expect(said).not.toMatch(/has started/);
  });

  it("with the editions loop's budget for the day spent, an ask starts nothing and says so, never started (#273's review)", async () => {
    const { w, f, s } = world();
    new LoopSettings({ sql: w.host(sam.email).sql }, FEED_LOOPS).set("feed-editions", { budget: 0 });
    const armed: string[] = [];
    const arm = async () => void armed.push("x");
    expect(await f.call({ op: "brief-set", text: "Books." }, sam.email, "person", arm)).toMatchObject({ ok: true, changed: true, building: false, build: "spent", brief: "Books." });
    expect(await f.call({ op: "generate" }, sam.email, "person", arm)).toMatchObject({ ok: true, build: "spent" });
    expect([armed, s.buildsStarted(), s.building()]).toEqual([[], 0, false]);
    const gen = feedNamespaces({ call: (c, r, by) => f.call(c, r, by, arm) }, sam.email)[0]!.tools.find((t) => t.name === "feed_generate")!;
    const said = JSON.stringify((await gen.execute("c", {} as never)).content);
    expect(said).toMatch(/budget for today is spent/);
    expect(said).not.toMatch(/has started/);
    // A build already running is still said as running: the budget does not hide it.
    new LoopSettings({ sql: w.host(sam.email).sql }, FEED_LOOPS).set("feed-editions", { budget: 40_000 });
    expect(await f.call({ op: "generate" }, sam.email, "person", arm)).toMatchObject({ build: "started" });
    new LoopSettings({ sql: w.host(sam.email).sql }, FEED_LOOPS).set("feed-editions", { budget: 0 });
    expect(await f.call({ op: "generate" }, sam.email, "person", arm)).toMatchObject({ build: "running" });
  });

  it("an idea the person picked or dismissed is never written again, and the ideas loop is told its title (#273's review)", async () => {
    const { w, f, s } = world([{ text: JSON.stringify({ ideas: [idea("budget page", "Money", [5, 5, 5]), idea("Walk Plan", "Health"), idea("Reading log", "Books")] }) }]);
    const [budget, walk] = s.writeIdeas([idea("Budget page", "Money"), idea("Walk plan", "Health")], 6).written.map((i) => i.id);
    await s.call({ op: "idea-dismiss", id: budget! }, sam.email, "person");
    await s.call({ op: "idea-pick", id: walk! }, sam.email, "person");
    expect(s.ideaContext().decided).toEqual(["Walk plan", "Budget page"]);
    w.clock.now += DAY;
    await f.tick("ideas");
    const input = JSON.stringify(w.fake.requests.at(-1)?.inputs.messages ?? []);
    expect(/source=\\"ideas-already-picked-or-dismissed\\"\]\\n(.*?)\\n\[END/.exec(input)?.[1]).toBe("Walk plan\\nBudget page");
    expect(s.currentIdeas().map((i) => i.title)).toEqual(["Reading log"]);
    expect(s.writeIdeas([idea("WALK  plan", "Health")], 6).dropped.map((d) => d.code)).toEqual(["IDEA_ALREADY_DECIDED"]);
  });

  it("an edition writes the units that check, drops one with a link, delivers nothing and ends the build (B-P20-03)", async () => {
    const { w, f, s } = world([{ text: JSON.stringify({ units: [unit("Quillmere's third novel"), unit("A linked one", "Read it at https://example.com today."), unit("Formula 1 in winter")] }) }]);
    await f.call({ op: "generate" }, sam.email, "person", async () => {});
    await f.tick("feed-editions");
    expect(s.units().map((u) => u.title)).toEqual(["Formula 1 in winter", "Quillmere's third novel"]);
    expect(s.units().every((u) => u.origin === "edition" && u.reason === "Sam reads Quillmere.")).toBe(true);
    expect(s.building()).toBe(false);
    expect(w.chatsOf(sam.email)).toEqual([]);
  });

  it("Love toggles, the person's alone; an agent's update with a link is refused; a delete is for good (B-P20-05, B-P20-07)", async () => {
    const { s } = world();
    const [u] = s.writeUnits([unit("Quillmere's third novel")], "edition", 3).written;
    const id = u!.id;
    expect(await s.call({ op: "love", id }, sam.email, "agent")).toMatchObject({ ok: false, code: "FEED_PERSON_ONLY" });
    expect(await s.call({ op: "love", id }, sam.email, "person")).toMatchObject({ unit: { loved: true } });
    expect(s.editionContext().loved).toEqual(["Quillmere's third novel"]);
    expect(await s.call({ op: "love", id }, sam.email, "person")).toMatchObject({ unit: { loved: false } });
    expect(s.editionContext().loved).toEqual([]);
    expect(await s.call({ op: "unit-update", id, body: "See www.example.com for more." }, sam.email, "agent")).toMatchObject({ ok: false, code: "FEED_INVALID" });
    // Every field the person sees is held to the same rule, not the body alone, and a refused update writes nothing.
    for (const k of ["title", "kicker", "category"] as const) {
      expect([k, await s.call({ op: "unit-update", id, [k]: "Read https://example.com/quillmere" }, sam.email, "agent")]).toMatchObject([k, { ok: false, code: "FEED_INVALID" }]);
    }
    expect(await s.call({ op: "unit", id }, sam.email, "agent")).toMatchObject({ unit: { title: u!.title, kicker: u!.kicker, category: u!.category, body: u!.body } });
    expect(s.writeUnits([{ ...unit("Linked by its chip"), category: "www.example.org" }], "edition", 3).dropped).toEqual([{ code: "FEED_LINK_UNSOURCED", title: "Linked by its chip" }]);
    expect(await s.call({ op: "unit-delete", id }, sam.email, "agent")).toEqual({ ok: true, deleted: id });
    expect(await s.call({ op: "unit", id }, sam.email, "agent")).toMatchObject({ ok: false, code: "FEED_NOT_FOUND" });
  });

  it("ideas need three ratings and a mean of two, a repeat is merged, and each lives fourteen days (B-P20-10)", async () => {
    const { s } = world();
    const first = s.writeIdeas([idea("Budget page", "Money")], 6);
    expect(first.written[0]?.expiresAt).toBe(first.written[0]!.refreshedAt + IDEA_LIFE_MS);
    const r = s.writeIdeas([idea("budget  PAGE", "Money"), { ...idea("Unrated", "Money"), novelty: undefined }, idea("Weak", "Money", [1, 2, 2]), idea("Reading log", "Books")], 6);
    expect(r.merged).toEqual([first.written[0]!.id]);
    expect(r.dropped.map((d) => d.code)).toEqual(["IDEA_UNRATED", "IDEA_LOW_RATED"]);
    expect(s.currentIdeas().map((i) => i.title).sort()).toEqual(["Budget page", "Reading log"]);
  });

  it("a low-rated repeat is dropped, not merged, and equal scores keep the order written across days (delta 4)", async () => {
    const { w, s } = world();
    const [old] = s.writeIdeas([idea("Older card", "Money")], 6).written;
    w.clock.now += DAY;
    const r = s.writeIdeas([idea("older card", "Money", [1, 1, 1]), idea("Newer card", "Books")], 6);
    expect(r.merged).toEqual([]);
    expect(r.dropped.map((d) => d.code)).toEqual(["IDEA_LOW_RATED"]);
    expect(s.currentIdeas().find((i) => i.id === old!.id)?.expiresAt).toBe(old!.expiresAt);
    // Both score 4; a repeat merged later renews the older card but does not move it ahead.
    expect(s.currentIdeas().map((i) => i.title)).toEqual(["Older card", "Newer card"]);
    w.clock.now += DAY;
    s.writeIdeas([idea("Newer card", "Books")], 6);
    expect(s.currentIdeas().map((i) => i.title)).toEqual(["Older card", "Newer card"]);
    s.writeIdeas([idea("Older card", "Money")], 6);
    expect(s.currentIdeas().map((i) => i.title)).toEqual(["Older card", "Newer card"]);
  });

  it("an idea retires at its expiry, fourteen days after its refresh, and is never drawn past it (B-P20-13)", async () => {
    const { w, s } = world();
    s.writeIdeas([idea("Old one", "Money")], 6);
    w.clock.now += 15 * DAY;
    s.writeIdeas([idea("New one", "Books")], 6);
    // Past its expiry, a card is off the tab before any run retires it (a switched-off ideas loop leaves none stale).
    expect((await tab(s)).featured.map((i) => i.title)).toEqual(["New one"]);
    expect(s.retireIdeas()).toHaveLength(1);
    expect(s.currentIdeas().map((i) => i.title)).toEqual(["New one"]);
  });

  it("picks raise a category and dismissals lower it; only the person does either, and a share is refused by name (B-P20-11, B-P20-14)", async () => {
    const { s } = world();
    const ids = s.writeIdeas([idea("A1", "A"), idea("A2", "A"), idea("B1", "B"), idea("B2", "B"), idea("C1", "C"), idea("C2", "C")], 6).written.map((i) => i.id);
    expect(await s.call({ op: "idea-dismiss", id: ids[0]! }, sam.email, "agent")).toMatchObject({ ok: false, code: "FEED_PERSON_ONLY" });
    expect(await s.call({ op: "idea-pick", id: ids[0]! }, sam.email, "agent")).toMatchObject({ ok: false, code: "FEED_PERSON_ONLY" });
    await s.call({ op: "idea-pick", id: ids[0]! }, sam.email, "person");
    await s.call({ op: "idea-dismiss", id: ids[2]! }, sam.email, "person");
    const all = s.currentIdeas();
    expect([all[0]?.title, all.slice(1, 3).map((i) => i.title).sort(), all[3]?.title]).toEqual(["A2", ["C1", "C2"], "B2"]);
    expect(all.map((i) => i.score)).toEqual([5, 4, 4, 3]);
    expect(await s.call({ op: "idea", id: ids[0]! }, sam.email, "person")).toMatchObject({ idea: { status: "picked" } });
    expect(await s.call({ op: "idea-share", id: ids[1]! }, sam.email, "agent")).toMatchObject({ ok: false, code: "HOST_IDEA_SHARE_UNAVAILABLE" });
  });

  it("the tab features the best four, then each category of two or more, and a lone card under More ideas (B-P20-09)", async () => {
    const { s } = world();
    s.writeIdeas([idea("F1", "X", [5, 5, 5]), idea("F2", "Y", [5, 5, 5]), idea("F3", "Z", [5, 5, 5]), idea("F4", "X", [5, 5, 5]), idea("P1", "Pair", [3, 3, 3]), idea("P2", "Pair", [3, 3, 3]), idea("L1", "Lone", [2, 2, 2])], 7);
    const t = await tab(s);
    expect(t.featured.map((i) => i.title).sort()).toEqual(["F1", "F2", "F3", "F4"]);
    expect(t.sections.map((x) => [x.category, x.ideas.map((i) => i.title)])).toEqual([["Pair", ["P1", "P2"]], ["More ideas", ["L1"]]]);
  });

  it("the tools: writes carry mutates, no tool dismisses, share is refused, and offboarding purges everything", async () => {
    const { w, f, s } = world();
    const ns = feedNamespaces(s, sam.email);
    new ToolRegistry(ns);
    const reads = Object.fromEntries(["feed_prompt_get", "feed_unit_list", "feed_unit_get", "idea_list", "idea_get"].map((t) => [t, "reads the feed"]));
    expect(writeFlagFindings(ns, ["feed_prompt_update", "feed_generate", "feed_unit_create", "feed_unit_update", "feed_unit_delete", "idea_share"], reads)).toEqual([]);
    expect(ns.flatMap((n) => n.tools.map((t) => t.name)).filter((n) => /dismiss|remove/.test(n))).toEqual([]);
    const share = ns[1]!.tools.find((t) => t.name === "idea_share")!;
    await expect(share.execute("c", { id: "idea_x" } as never)).rejects.toThrow(/^HOST_IDEA_SHARE_UNAVAILABLE/);
    s.writeUnits([unit("One")], "edition", 3);
    s.writeIdeas([idea("Two", "X")], 6);
    await f.call({ op: "brief-set", text: "Mine." }, sam.email, "person", async () => {});
    const h = w.host(sam.email);
    const purged = await purgeWork(h.tree, { purgeAll: async () => 0 }, { purgeAll: async () => 0 }, undefined, undefined, s);
    expect(purged.feed).toBe(2);
    for (const t of ["feed_units", "ideas", "idea_events", "feed_state"]) expect(h.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`).one().n).toBe(0);
  });
});
