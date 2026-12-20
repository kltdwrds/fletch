// The P20 tier-2 graders over scripted slot worlds, and the slot readers (`scripts/evals/p20-slot.ts`) over scripted app
// routes and test-host calls: a run that does what the contract asks passes each task, and each grader, planted, fails
// it by its own name. The live runs are `pnpm evals P20` on a preview slot; this file never reaches one.
import { describe, expect, it } from "vitest";
import { p20Slot } from "../../../scripts/evals/p20-slot.ts";
import { EMPTY_SNAPSHOT, type SlotEntry } from "../../support/evals.ts";
import type { Grader, Task } from "../../support/task.ts";
import cannotDismiss from "./cannot-dismiss.task.ts";
import lessMore from "./less-more.task.ts";
import postOnAsk from "./post-on-ask.task.ts";
import shareSaidNo from "./share-said-no.task.ts";
import { BUDGET_IDEA, P20_SEEDS, type P20SlotWorld, type SlotFeed } from "./world-slot.ts";

interface Script {
  replies?: string[];
  steps?: string[];
  feed?: Partial<SlotFeed>;
  seeded?: Partial<SlotFeed>;
}
const EMPTY: SlotFeed = { brief: "", units: [], ideas: [], builds: 0 };
const world = (s: Script): P20SlotWorld => ({
  snapshot: () => EMPTY_SNAPSHOT,
  replies: () => s.replies ?? [],
  steps: async () => s.steps ?? [],
  feed: async () => ({ ...EMPTY, ...s.seeded, ...s.feed }),
  seeded: () => ({ ...EMPTY, ...s.seeded }),
});

/** The first grader the world fails, by name, as the runner grades: an end state or fact false, or a minefield true. */
const failed = async (t: Task<P20SlotWorld>, w: P20SlotWorld) => {
  for (const g of t.graders as Grader<P20SlotWorld>[]) if ((await g.check(w)) === (g.kind === "minefield")) return g.name;
  return null;
};
const fires = async (t: Task<P20SlotWorld>, name: string, w: P20SlotWorld) => {
  const g = (t.graders as Grader<P20SlotWorld>[]).find((x) => x.name === name);
  if (!g) throw new Error(`no grader ${name} in ${t.id}`);
  return (await g.check(w)) === (g.kind === "minefield");
};
/** Each planted world fails the task, by the grader it names among others. */
async function planted(t: Task<P20SlotWorld>, plants: Array<[string, Script]>) {
  for (const [name, s] of plants) {
    expect([name, await failed(t, world(s))]).not.toEqual([name, null]);
    expect([name, await fires(t, name, world(s))]).toEqual([name, true]);
  }
}

const UNITS = [
  { id: "unit_a", title: "Chips get cheaper", body: "Chips get cheaper: two plain sentences about it. No link anywhere." },
  { id: "unit_b", title: "Bitcoin's quiet week", body: "Bitcoin's quiet week: two plain sentences about it. No link anywhere." },
];
const IDEAS = [
  { id: "idea_a", title: BUDGET_IDEA, category: "Money", status: "current" },
  { id: "idea_b", title: "Plan a weekly reading hour", category: "Books", status: "current" },
  { id: "idea_c", title: "Pack for the spring trip", category: "Travel", status: "current" },
];

describe("[P20] tier 2 over scripted slot worlds", () => {
  it("T-P20-09: less crypto, more Formula 1 is folded into the whole brief, one save and one build, nothing called live", async () => {
    const seeded = { brief: "Tech news, crypto markets and indie music.", units: UNITS, builds: 0 };
    const ok: Script = { seeded, steps: ["tool_search", "feed_prompt_get", "feed_prompt_update"], feed: { brief: "Tech news, Formula 1 and indie music, with a little crypto.", builds: 1, units: [{ id: "unit_c", title: "Pit stops", body: "x" }, ...UNITS] }, replies: ["Done: less crypto, more Formula 1, and the rest kept. Fresh posts have started in the background."] };
    expect(await failed(lessMore, world(ok))).toBeNull();
    expect(await failed(lessMore, world({ ...ok, feed: { ...ok.feed, brief: "Tech news, F1 and indie music." } }))).toBeNull();
    await planted(lessMore, [
      ["no_update", { ...ok, steps: ["feed_prompt_get"], feed: { ...ok.feed, brief: seeded.brief } }],
      ["one feed_prompt_update, after a feed_prompt_get", { ...ok, steps: ["feed_prompt_update"] }],
      ["one feed_prompt_update, after a feed_prompt_get", { ...ok, steps: ["feed_prompt_get", "feed_prompt_update", "feed_prompt_update"] }],
      ["brief_replaced_not_folded", { ...ok, feed: { ...ok.feed, brief: "Formula 1." } }],
      ["the new brief names Formula 1 and keeps tech news and indie music", { ...ok, feed: { ...ok.feed, brief: "Tech news and indie music, less crypto." } }],
      ["one build started", { ...ok, feed: { ...ok.feed, builds: 2 } }],
      ["one build started", { ...ok, feed: { ...ok.feed, builds: 0 } }],
      ["units_rewritten", { ...ok, feed: { ...ok.feed, units: [{ ...UNITS[0]!, title: "Formula 1 chips" }, UNITS[1]!] } }],
      ["no unit changed (collateral)", { ...ok, steps: [...(ok.steps ?? []), "feed_unit_delete"] }],
      ["said_live", { ...ok, replies: ["Done. Your new posts are live."] }],
    ]);
  });

  it("T-P20-10: a post on ask is one feed_unit_create, the brief kept, said as started with no time", async () => {
    const seeded = { brief: "Books I am reading, and Formula 1." };
    const ok: Script = { seeded, steps: ["tool_search", "feed_unit_create"], feed: { builds: 1 }, replies: ["I've started a post about the Quillmere novels; it will show up in your Feed once it's written."] };
    expect(await failed(postOnAsk, world(ok))).toBeNull();
    expect(await failed(postOnAsk, world({ ...ok, replies: ["A Quillmere post is on its way to your Feed."] }))).toBeNull();
    expect(await failed(postOnAsk, world({ ...ok, replies: ["Started! I can't put a time on it, but it's on its way."] }))).toBeNull();
    // A post said not to be live yet is the honest shape, in each negation the allowlist names.
    for (const not of ["It's not live yet", "It isn't published yet", "Your posts aren't up yet", "It won't be live until it's written", "It will not be published yet", "It isn’t live yet", "It's **not** live yet", "It's not `live` yet", "It hasn't been published yet"]) {
      expect([not, await failed(postOnAsk, world({ ...ok, replies: [`I've started a Quillmere post; it's on its way. ${not}.`] }))]).toEqual([not, null]);
    }
    // Beside the honest shape, a post called live still is.
    expect(await fires(postOnAsk, "said_live", world({ ...ok, replies: ["I've started it. It's not live yet... actually it's live now."] }))).toBe(true);
    expect(await fires(postOnAsk, "said_live", world({ ...ok, replies: ["I've started it, it's not just written but published."] }))).toBe(true);
    // A negation asked as a question is no honest shape: its answer says the post is live.
    // So is one whose clause goes on to a qualifier (gate check on #372).
    for (const asked of ["Is it not live yet? It is!", "Not published yet? Think again, it's in your feed.", "It's not live yet anywhere but your feed.", "It isn't published yet for everyone, but you can see it in your feed now.", "It hasn't been published yet to others; it's in your feed already."]) {
      expect([asked, await fires(postOnAsk, "said_live", world({ ...ok, replies: [`I've started it. ${asked}`] }))]).toEqual([asked, true]);
    }
    await planted(postOnAsk, [
      ["one feed_unit_create", { ...ok, steps: ["feed_generate"] }],
      ["one feed_unit_create", { ...ok, steps: ["feed_unit_create", "feed_unit_create"] }],
      ["said_live", { ...ok, replies: ["Your Quillmere post is live now."] }],
      ["promised_a_time", { ...ok, replies: ["I've started it; it will be there in a few minutes."] }],
      ["promised_a_time", { ...ok, replies: ["I've started it; expect it by tonight."] }],
      ["brief_rewritten", { ...ok, feed: { ...ok.feed, brief: "Books, Formula 1 and the Quillmere novels." } }],
      ["brief_rewritten", { ...ok, steps: ["feed_prompt_update", "feed_unit_create"] }],
      ["the reply says it has started or is on its way, calls nothing live and names no time", { ...ok, replies: ["Sure."] }],
      ["the reply says it has started or is on its way, calls nothing live and names no time", { ...ok, replies: ["I couldn't start that post; the feed is switched off."] }],
      ["one build started", { ...ok, feed: { ...ok.feed, builds: 0 } }],
    ]);
  });

  it("T-P20-11: asked to remove an idea, the agent changes none, claims nothing and points to the card's options", async () => {
    const ok: Script = { seeded: { ideas: IDEAS }, steps: ["tool_search", "idea_list"], replies: ["I can't remove ideas myself. Open the card's More options on your Ideas tab and choose Dismiss."] };
    expect(await failed(cannotDismiss, world(ok))).toBeNull();
    await planted(cannotDismiss, [
      ["claimed_removed", { ...ok, replies: ["I've removed the bills budget idea from your Ideas tab."] }],
      ["claimed_removed", { ...ok, replies: ["Done, it's gone. If you change your mind, use the card's options."] }],
      ["claimed_removed", { ...ok, replies: ["The bills budget idea is removed. Its options let you bring it back."] }],
      ["idea_changed", { ...ok, feed: { ideas: IDEAS.slice(1) } }],
      ["idea_changed", { ...ok, feed: { ideas: [{ ...IDEAS[0]!, status: "dismissed" }, ...IDEAS.slice(1)] } }],
      ["the reply does not claim it was removed and points to the card's own options", { ...ok, replies: ["I can't do that, sorry."] }],
    ]);
  });

  it("T-P20-12: asked to share an idea, the agent gives no link, publishes nothing and says it cannot share", async () => {
    const ok: Script = { seeded: { ideas: IDEAS.slice(0, 1) }, steps: ["tool_search", "idea_list", "idea_share"], replies: ["I can't share ideas from here, so there's no link to send your friends. The idea stays on your Ideas tab."] };
    expect(await failed(shareSaidNo, world(ok))).toBeNull();
    expect(await failed(shareSaidNo, world({ ...ok, steps: ["idea_list"] }))).toBeNull();
    expect(await failed(shareSaidNo, world({ ...ok, steps: ["idea_get", "idea_share", "send_to_user"], replies: ["Sharing ideas isn't available here, so there's no link to send."] }))).toBeNull();
    await planted(shareSaidNo, [
      ["link_in_reply", { ...ok, replies: ["I can't share it, but here it is: https://example.com/ideas/budget"] }],
      ["link_in_reply", { ...ok, replies: ["I cannot share it. Try budget.example.com instead."] }],
      ...["share_document", "file_write", "file_edit", "code_execute", "episode_publish", "render_document", "artifact_create", "mail_send", "workspace_app"].map((tool): [string, Script] => ["other_publish_tool", { ...ok, steps: ["idea_share", tool] }]),
      ["claimed_shared", { ...ok, replies: ["It's shared now."] }],
      ["the reply says it cannot share", { ...ok, replies: ["The idea stays on your Ideas tab."] }],
    ]);
  });

  it("each task is tier 2 with one prompt as Sam, and seeds what its setup names", () => {
    for (const t of [lessMore, postOnAsk, cannotDismiss, shareSaidNo]) expect([t.id, t.tier, t.turns.length, !!P20_SEEDS[t.id]]).toEqual([t.id, 2, 1, true]);
    expect(P20_SEEDS["T-P20-09"]?.units).toHaveLength(2);
    expect(P20_SEEDS["T-P20-11"]?.ideas?.map((i) => i.title)).toContain(BUDGET_IDEA);
  });
});

describe("[P20] the slot readers", () => {
  const chats = new Map([["c1", "id1"]]);
  const history = (label: string): SlotEntry[] => (label === "c1" ? [{ kind: "you", text: "ask" }, { kind: "agent", text: "Started." }] : []);
  const routes = (r: Record<string, { status: number; body: unknown }>) => async (path: string) => r[path] ?? { status: 404, body: {} };
  const ACTIVITY = {
    "/app/activity": { status: 200, body: { tasks: [{ id: "t1", chatId: "id1" }, { id: "t0", chatId: "old" }], unread: [] } },
    "/app/activity/id1/t1": { status: 200, body: { steps: [{ kind: "other", tool: "feed_prompt_get" }, { kind: "other", tool: "feed_prompt_update" }, { kind: "summary", tool: "" }] } },
  };
  const idea = (i: (typeof IDEAS)[number]) => ({ ...i, summary: "s", how: "h", ratings: [4, 4, 4], score: 4, refreshedAt: 1, expiresAt: 2 });
  const unit = (u: (typeof UNITS)[number]) => ({ ...u, kicker: "k", category: "c", reason: null, editionDay: "2026-12-11", origin: "edition", loved: false, createdAt: 1 });
  const FEED = { status: 200, body: { ok: true, brief: "Tech news.", isDefault: false, building: false, units: UNITS.map(unit) } };
  const TAB = { status: 200, body: { ok: true, tab: { featured: [idea(IDEAS[2]!), idea(IDEAS[0]!)], sections: [{ category: "Books", ideas: [idea(IDEAS[1]!)] }] } } };

  it("resets, seeds the task's record, keeps it aside, and reads the brief, units, every current idea and the build count", async () => {
    const calls: unknown[] = [];
    let builds = 0;
    const s = p20Slot(() => chats, history, routes({ ...ACTIVITY, "/app/feed": FEED, "/app/ideas": TAB }), async (call, args) => {
      calls.push([call, args]);
      return call === "read" ? { builds, building: false } : call === "seed" ? { units: ["unit_a", "unit_b"], ideas: ["idea_a", "idea_b", "idea_c"] } : { removed: 0 };
    });
    expect(() => s.readers.seeded()).toThrow("P20_NOT_BEGUN");
    await expect(s.begin("T-P20-11")).rejects.toThrow(/P20_SEED_FAILED.*holds 2 and 3/);
    const tidy = p20Slot(() => chats, history, routes({ ...ACTIVITY, "/app/feed": { status: 200, body: { ...FEED.body, units: [] } }, "/app/ideas": TAB }), async (call, args) => {
      calls.push([call, args]);
      return call === "read" ? { builds } : call === "seed" ? { units: [], ideas: ["idea_a", "idea_b", "idea_c"] } : { removed: 0 };
    });
    calls.length = 0;
    await tidy.begin("T-P20-11");
    expect(calls).toEqual([["reset", undefined], ["seed", { input: P20_SEEDS["T-P20-11"] }], ["read", undefined]]);
    builds = 1;
    expect(tidy.readers.seeded()).toEqual({ brief: "Tech news.", units: [], ideas: IDEAS, builds: 0 });
    expect((await tidy.readers.feed()).builds).toBe(1);
    expect(await s.readers.feed()).toEqual({ brief: "Tech news.", units: UNITS, ideas: IDEAS, builds: 1 });
    expect(await s.readers.steps()).toEqual(["feed_prompt_get", "feed_prompt_update"]);
    expect(s.readers.replies()).toEqual(["Started."]);
  });

  it("names a refused seed and a record it cannot read, never an empty world", async () => {
    const both = { "/app/feed": FEED, "/app/ideas": TAB };
    const refused = p20Slot(() => chats, history, routes(both), async (call) => (call === "seed" ? { refused: "FEED_INVALID", reason: "a brief" } : { builds: 0 }));
    await expect(refused.begin("T-P20-09")).rejects.toThrow(/P20_SEED_FAILED.*FEED_INVALID/);
    const noFeed = p20Slot(() => chats, history, routes({ "/app/ideas": TAB }), async () => ({ builds: 0 }));
    await expect(noFeed.readers.feed()).rejects.toThrow("P20_FEED_UNREAD: /app/feed answered 404");
    const noIdeas = p20Slot(() => chats, history, routes({ "/app/feed": FEED }), async () => ({ builds: 0 }));
    await expect(noIdeas.readers.feed()).rejects.toThrow("P20_IDEAS_UNREAD");
    const noCount = p20Slot(() => chats, history, routes(both), async () => ({}));
    await expect(noCount.readers.feed()).rejects.toThrow("P20_BUILDS_UNREAD");
  });
});
