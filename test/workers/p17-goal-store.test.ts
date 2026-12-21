// P17's goal record (delta 1 to 5, D-0039) on the production path: `PersonGoals` over a Person object's migrated
// storage, reached through the `goals` and `tracking` namespaces as a chat reaches them. Each guard is planted: another
// person's call, a duplicate active title, a status change by the agent with no reason, a tool used on the other kind,
// a backdated entry that must not become the current state, a delete that must take every entry, and the purge.
import { describe, expect, it } from "vitest";
import { purgeWork } from "../../packages/agent/src/lifecycle/offboarding.ts";
import { PERSON_MIGRATIONS } from "../../packages/agent/src/migrations/catalog.ts";
import type { GoalDetail, GoalResult } from "../../packages/agent/src/goals/store.ts";
import { goalNamespaces } from "../../packages/agent/src/goals/tools.ts";
import { ToolRegistry } from "../../packages/agent/src/tools/registry.ts";
import { authorityWorld, person } from "./support/authority-world.ts";
import { writeFlagFindings } from "./write-tools.ts";

const sam = person("sam-solo");
const pat = person("pat-solo");
const DAY = 86_400_000;
const QUILLMERE = { title: "12 Quillmere novels by end of 2027", currentState: "0 of 12 read.", description: "Sam wants to read twelve Quillmere novels by the end of 2027. Started today.", category: "interests", goalKind: "outcome" };

function world() {
  const w = authorityWorld({ stores: true, goals: true, seed: [sam, pat] });
  const g = w.host(sam.email).goals;
  return { w, g };
}
const record = (r: GoalResult): GoalDetail => {
  if (!r.ok || !("record" in r)) throw new Error(JSON.stringify(r));
  return r.record;
};
const rows = (w: ReturnType<typeof world>["w"], table: "goals" | "goal_entries") => w.host(sam.email).sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`).one().n;
/** The tools by name, as a chat's registry builds them: every name and description passes the registry's guards. */
function tools(g: ReturnType<typeof world>["g"]) {
  const ns = goalNamespaces(g, sam.email);
  new ToolRegistry(ns);
  const all = new Map(ns.flatMap((n) => n.tools.map((t) => [t.name, t] as const)));
  return async (name: string, args: Record<string, unknown>) => {
    const r = await all.get(name)!.execute("call", args as never);
    return (r.content[0] as { text: string }).text;
  };
}

describe("[P17] the goal record (D-0039)", () => {
  it("is two tables the person migration adds, and a goal is recorded with its fields and a first entry", async () => {
    expect(PERSON_MIGRATIONS.find((m) => m.name === "person.goals")).toMatchObject({ name: "person.goals", release: "p17" });
    const { w, g } = world();
    const r = record(await g.call({ op: "create", kind: "goal", input: QUILLMERE }, sam.email, "agent"));
    expect(r).toMatchObject({ kind: "goal", title: QUILLMERE.title, currentState: "0 of 12 read.", category: "interests", goalKind: "outcome", status: "active", completedAt: null });
    expect(r.id).toMatch(/^goal_/);
    expect(r.entries).toHaveLength(1);
    expect(r.entries[0]).toMatchObject({ author: "agent", currentState: "0 of 12 read.", effectiveAt: w.clock.now });
    // Fixed lists: a category or kind outside them, an empty title, a status outside active and completed are refused.
    expect(await g.call({ op: "create", kind: "goal", input: { ...QUILLMERE, title: "Run more", category: "fitness" } }, sam.email, "agent")).toMatchObject({ ok: false, code: "GOAL_INVALID" });
    expect(await g.call({ op: "create", kind: "goal", input: { ...QUILLMERE, title: "Run more", goalKind: "dream" } }, sam.email, "agent")).toMatchObject({ ok: false, code: "GOAL_INVALID" });
    expect(await g.call({ op: "create", kind: "goal", input: { ...QUILLMERE, title: "  " } }, sam.email, "agent")).toMatchObject({ ok: false, code: "GOAL_INVALID" });
    expect(await g.call({ op: "status", id: r.id, status: "paused" as never, reason: "x" }, sam.email, "agent")).toMatchObject({ ok: false, code: "GOAL_INVALID" });
    expect(rows(w, "goals")).toBe(1);
  });

  it("is the owner's alone: another member's call is refused by code and reads nothing", async () => {
    const { g } = world();
    const r = record(await g.call({ op: "create", kind: "goal", input: QUILLMERE }, sam.email, "agent"));
    expect(await g.call({ op: "list", kind: "goal" }, pat.email, "agent")).toMatchObject({ ok: false, code: "GOAL_NOT_OWNER" });
    expect(await g.call({ op: "delete", id: r.id }, pat.email, "person")).toMatchObject({ ok: false, code: "GOAL_NOT_OWNER" });
    expect(record(await g.call({ op: "get", id: r.id }, sam.email, "agent")).id).toBe(r.id);
  });

  it("an entry's line becomes the current state when it is the newest; an earlier day's entry joins the timeline and leaves it; today's is now, and a later day is refused", async () => {
    const { w, g } = world();
    const r = record(await g.call({ op: "create", kind: "goal", input: QUILLMERE }, sam.email, "agent"));
    w.clock.now += DAY;
    const one = record(await g.call({ op: "entry", id: r.id, input: { title: "Finished one", currentState: "1 of 12 read.", description: "Sam finished a Quillmere novel." } }, sam.email, "agent"));
    expect(one.currentState).toBe("1 of 12 read.");
    w.clock.now += DAY;
    const day = (at: number) => new Date(at).toISOString().slice(0, 10);
    const back = record(await g.call({ op: "entry", id: r.id, input: { title: "Bought the box set", currentState: "Box set on the shelf.", description: "Sam bought the box set last week.", effectiveDate: day(w.clock.now - 7 * DAY) } }, sam.email, "agent"));
    expect(back.currentState).toBe("1 of 12 read.");
    expect(back.entries.map((e) => e.title)).toEqual(["Bought the box set", `Added ${QUILLMERE.title}`, "Finished one"]);
    // Today's date is now, so its line is the newest even late in the day (an entry pinned to noon would lose to the morning's).
    w.clock.now += 60_000;
    const today = record(await g.call({ op: "entry", id: r.id, input: { title: "Finished two", currentState: "2 of 12 read.", description: "Sam finished a second.", effectiveDate: day(w.clock.now) } }, sam.email, "agent"));
    expect(today.currentState).toBe("2 of 12 read.");
    // Today is the person's: at 01:00Z it is still yesterday in Los Angeles, and at 20:00Z already tomorrow in Tokyo.
    w.clock.now = Date.parse(`${day(w.clock.now + 2 * DAY)}T00:30:00Z`);
    record(await g.call({ op: "entry", id: r.id, input: { title: "Started three", currentState: "Reading the third.", description: "Sam started a third." } }, sam.email, "agent"));
    w.clock.now += 30 * 60_000;
    const la = record(await g.call({ op: "entry", id: r.id, input: { title: "Finished three", currentState: "3 of 12 read.", description: "Sam finished a third.", effectiveDate: day(w.clock.now - DAY) } }, sam.email, "agent"));
    expect(la.currentState).toBe("3 of 12 read.");
    w.clock.now += 19 * 3_600_000;
    const tokyo = record(await g.call({ op: "entry", id: r.id, input: { title: "Finished four", currentState: "4 of 12 read.", description: "Sam finished a fourth.", effectiveDate: day(w.clock.now + DAY) } }, sam.email, "agent"));
    expect(tokyo.currentState).toBe("4 of 12 read.");
    // A day still to come is refused, so a due date never holds the current state against what happens next.
    expect(await g.call({ op: "entry", id: r.id, input: { title: "Due back", currentState: "Due January 8.", description: "The library copy is due.", effectiveDate: day(w.clock.now + 30 * DAY) } }, sam.email, "agent")).toMatchObject({ ok: false, code: "GOAL_INVALID" });
    expect(record(await g.call({ op: "get", id: r.id }, sam.email, "agent")).entries).toHaveLength(7);
  });

  it("never makes a second active record of one kind with the same title, case and spacing ignored; the other kind and a completed one do not count", async () => {
    const { w, g } = world();
    const r = record(await g.call({ op: "create", kind: "goal", input: QUILLMERE }, sam.email, "agent"));
    const again = await g.call({ op: "create", kind: "goal", input: { ...QUILLMERE, title: "12 quillmere  NOVELS by end of 2027 " } }, sam.email, "agent");
    expect(again).toMatchObject({ ok: false, code: "GOAL_EXISTS" });
    expect(again.ok === false && again.reason).toContain(r.id);
    expect(rows(w, "goals")).toBe(1);
    // A tracked item may share a goal's title: the guard is per kind.
    expect(record(await g.call({ op: "create", kind: "tracked", input: QUILLMERE }, sam.email, "agent")).kind).toBe("tracked");
    // Completed, the title is free again; reopening the old one while the new one is active is the duplicate.
    record(await g.call({ op: "status", id: r.id, status: "completed", reason: "Sam said it is done." }, sam.email, "agent"));
    const fresh = record(await g.call({ op: "create", kind: "goal", input: QUILLMERE }, sam.email, "agent"));
    expect(await g.call({ op: "status", id: r.id, status: "active", reason: "Sam is starting again." }, sam.email, "agent")).toMatchObject({ ok: false, code: "GOAL_EXISTS" });
    expect(rows(w, "goals")).toBe(3);
    expect(fresh.id).not.toBe(r.id);
  });

  it("a status change by the agent needs a reason and records a closing or reopening entry; the person's tick needs none", async () => {
    const { w, g } = world();
    const r = record(await g.call({ op: "create", kind: "goal", input: QUILLMERE }, sam.email, "agent"));
    expect(await g.call({ op: "status", id: r.id, status: "completed" }, sam.email, "agent")).toMatchObject({ ok: false, code: "GOAL_REASON_REQUIRED" });
    expect(await g.call({ op: "status", id: r.id, status: "completed", reason: "   " }, sam.email, "agent")).toMatchObject({ ok: false, code: "GOAL_REASON_REQUIRED" });
    expect(record(await g.call({ op: "get", id: r.id }, sam.email, "agent"))).toMatchObject({ status: "active", entries: [{}] });
    w.clock.now += DAY;
    const done = record(await g.call({ op: "status", id: r.id, status: "completed", reason: "Sam asked to mark it complete." }, sam.email, "agent"));
    expect(done).toMatchObject({ status: "completed", completedAt: w.clock.now, currentState: "Sam asked to mark it complete." });
    expect(done.entries.at(-1)).toMatchObject({ title: "Goal completed", author: "agent" });
    // Off the active list, on the completed one; the same status again changes nothing.
    expect(await g.call({ op: "list", kind: "goal" }, sam.email, "agent")).toEqual({ ok: true, records: [] });
    expect(await g.call({ op: "list", kind: "goal", status: "completed" }, sam.email, "agent")).toMatchObject({ records: [{ id: r.id }] });
    expect(await g.call({ op: "status", id: r.id, status: "completed", reason: "again" }, sam.email, "agent")).toMatchObject({ changed: false });
    // The person's tick in the app: reopened and completed with no reason, each an entry by the person.
    const reopened = record(await g.call({ op: "status", id: r.id, status: "active" }, sam.email, "person"));
    expect(reopened).toMatchObject({ status: "active", completedAt: null });
    expect(reopened.entries.at(-1)).toMatchObject({ title: "Goal reopened", author: "person" });
    const ticked = record(await g.call({ op: "status", id: r.id, status: "completed" }, sam.email, "person"));
    expect(ticked.entries.map((e) => `${e.title} ${e.author}`).slice(1)).toEqual(["Goal completed agent", "Goal reopened person", "Goal completed person"]);
  });

  it("each namespace serves its own kind: the other kind is refused GOAL_WRONG_KIND and never listed", async () => {
    const { g } = world();
    const run = tools(g);
    expect(await run("goal_create", { title: QUILLMERE.title, current_state: "0 of 12 read.", description: QUILLMERE.description, category: "interests" })).toMatch(/^Recorded goal goal_/);
    const lamp = await run("tracking_create", { title: "Reading lamp delivery", current_state: "Ordered; due Friday, December 18.", description: "Sam ordered a reading lamp. It should arrive on Friday, December 18." });
    const lampId = /tracked_[0-9a-f-]+/.exec(lamp)![0];
    expect(await run("goal_list", {})).not.toContain("lamp");
    expect(await run("tracking_list", {})).toContain(lampId);
    expect(await run("tracking_list", {})).not.toContain("Quillmere");
    await expect(run("goal_get", { id: lampId })).rejects.toThrow(/^GOAL_WRONG_KIND: .*tracking_ tools/);
    await expect(run("goal_delete", { id: lampId })).rejects.toThrow(/^GOAL_WRONG_KIND/);
    await expect(run("goal_set_status", { id: lampId, status: "completed", reason: "Delivered." })).rejects.toThrow(/^GOAL_WRONG_KIND/);
    expect(await run("tracking_set_status", { id: lampId, status: "completed", reason: "Delivered." })).toBe(`${lampId} is completed.`);
    await expect(run("goal_create", { title: "12 QUILLMERE novels by end of 2027", current_state: "x", description: "x" })).rejects.toThrow(/^GOAL_EXISTS/);
  });

  it("a tracking search names the active goals and sends work that serves one to it; with none active it names none", async () => {
    const { g } = world();
    const run = tools(g);
    expect(await run("tracking_search", { query: "Quillmere Lantern" })).toBe("No tracked item matches.");
    const goal = /goal_[0-9a-f-]+/.exec(await run("goal_create", { title: QUILLMERE.title, current_state: "1 of 12 read.", description: QUILLMERE.description, category: "interests" }))![0];
    const found = await run("tracking_search", { query: "Quillmere Lantern" });
    expect(found).toMatch(/^No tracked item matches\.\n/);
    expect(found).toContain(`${goal}: "${QUILLMERE.title}"`);
    expect(found).toContain("goal_create_entry");
    expect(await run("tracking_list", {})).not.toContain("Quillmere");
    expect(await run("goal_search", { query: "Lantern" })).not.toContain("goal_create_entry");
    // A search that finds a tracked item still closes with every active goal.
    const other = /goal_[0-9a-f-]+/.exec(await run("goal_create", { title: "Run a 10k by June", current_state: "Running 5k.", description: "Sam wants to run 10k by June.", category: "health" }))![0];
    await run("tracking_create", { title: "Quillmere Lantern hold", current_state: "On hold at the library.", description: "Pick up by Friday." });
    const hit = (await run("tracking_search", { query: "Quillmere Lantern" })).split("\n");
    expect(hit[0]).toContain("Quillmere Lantern hold");
    expect(hit.at(-1)).toContain(goal);
    expect(hit.at(-1)).toContain(other);
    await run("goal_set_status", { id: other, status: "completed", reason: "Ran it." });
    await run("goal_set_status", { id: goal, status: "completed", reason: "All twelve read." });
    expect(await run("tracking_search", { query: "Quillmere Lantern" })).not.toContain("active goals");
  });

  it("a rename never gives an active record another active record's title; a completed one may share it", async () => {
    const { g } = world();
    const a = record(await g.call({ op: "create", kind: "goal", input: QUILLMERE }, sam.email, "agent"));
    const b = record(await g.call({ op: "create", kind: "goal", input: { ...QUILLMERE, title: "Run a half marathon" } }, sam.email, "agent"));
    expect(await g.call({ op: "rename", id: b.id, title: " 12 QUILLMERE novels by end of 2027" }, sam.email, "person")).toMatchObject({ ok: false, code: "GOAL_EXISTS" });
    expect(await g.call({ op: "rename", id: b.id, title: "Run a spring half marathon" }, sam.email, "person")).toMatchObject({ ok: true, changed: true, record: { title: "Run a spring half marathon", currentState: b.currentState, description: b.description } });
    await g.call({ op: "status", id: a.id, status: "completed" }, sam.email, "person");
    expect(await g.call({ op: "rename", id: a.id, title: "Run a spring half marathon" }, sam.email, "person")).toMatchObject({ ok: true, changed: true });
  });

  it("refuses by code what the store cannot hold: over-long text, a long reason, a bad date, an empty search, an unknown call", async () => {
    const { g } = world();
    const r = record(await g.call({ op: "create", kind: "goal", input: QUILLMERE }, sam.email, "agent"));
    const long = (n: number) => "x".repeat(n + 1);
    const cases: Array<[string, Parameters<typeof g.call>[0]]> = [
      ["title over 120", { op: "create", kind: "goal", input: { ...QUILLMERE, title: long(120) } }],
      ["state over 300", { op: "create", kind: "goal", input: { ...QUILLMERE, title: "Other", currentState: long(300) } }],
      ["description over 2000", { op: "create", kind: "goal", input: { ...QUILLMERE, title: "Other", description: long(2000) } }],
      ["entry with no title", { op: "entry", id: r.id, input: { title: " ", currentState: "x", description: "x" } }],
      ["reason over 300", { op: "status", id: r.id, status: "completed", reason: long(300) }],
      ["date not a date", { op: "entry", id: r.id, input: { title: "x", currentState: "x", description: "x", effectiveDate: "next week" } }],
      // Past days that no calendar holds: Date.parse would roll each into the next month.
      ["February 31st", { op: "entry", id: r.id, input: { title: "x", currentState: "x", description: "x", effectiveDate: "2026-02-31" } }],
      ["February 29th, not a leap year", { op: "entry", id: r.id, input: { title: "x", currentState: "x", description: "x", effectiveDate: "2025-02-29" } }],
      ["April 31st", { op: "entry", id: r.id, input: { title: "x", currentState: "x", description: "x", effectiveDate: "2026-04-31" } }],
      ["empty search", { op: "search", kind: "goal", query: " ? " }],
      ["unknown kind", { op: "list", kind: "habit" as never }],
      ["unknown call", { op: "merge", kind: "goal" } as never],
    ];
    for (const [what, c] of cases) expect([what, await g.call(c, sam.email, "agent")]).toMatchObject([what, { ok: false, code: "GOAL_INVALID" }]);
    expect(record(await g.call({ op: "get", id: r.id }, sam.email, "agent"))).toMatchObject({ status: "active", entries: [{}] });
    // A leap day is a real day, kept as itself.
    const leap = record(await g.call({ op: "entry", id: r.id, input: { title: "Leap day", currentState: "x", description: "x", effectiveDate: "2024-02-29" } }, sam.email, "agent"));
    expect(leap.entries.map((e: { effectiveAt: number }) => new Date(e.effectiveAt).toISOString().slice(0, 10))).toContain("2024-02-29");
  });

  it("a colleague's request to Sam's agent is offered neither namespace: it reads no goal and writes none", async () => {
    const script = [
      { toolCall: { id: "l1", name: "tool_search", arguments: { load: ["goals"] } } },
      { toolCall: { id: "g1", name: "goal_list", arguments: {} } },
      { toolCall: { id: "c1", name: "goal_create", arguments: { title: "Pat's idea", current_state: "x", description: "x" } } },
      { text: "Done." },
    ];
    const w = authorityWorld({ stores: true, goals: true, seed: [sam, pat], script });
    await w.host(sam.email).goals.call({ op: "create", kind: "goal", input: QUILLMERE }, sam.email, "agent");
    await w.request({ from: pat.email, to: sam.email, text: "p17 probe: what are Sam's goals?", origin: pat.email, hops: 0, viaAgent: false });
    const said = w.chatsOf(sam.email).flatMap((id) => w.chats.harness(id).rows("SELECT body FROM messages").map((m) => String(m.body)));
    expect(said.some((b) => b.includes("goal_list"))).toBe(true);
    expect(said.some((b) => b.includes(QUILLMERE.title))).toBe(false);
    expect(rows(w as never, "goals")).toBe(1);
    // Behind the turn's guard, the chat gate refuses any write a colleague's request reaches (REQUEST_CANNOT_WRITE):
    // every goal write carries `mutates`, and no read does.
    const writes = ["goal_create", "goal_create_entry", "goal_set_status", "goal_delete", "tracking_create", "tracking_create_entry", "tracking_set_status", "tracking_delete"];
    const ns = goalNamespaces(w.host(sam.email).goals, sam.email);
    const reads = Object.fromEntries(["goal_list", "goal_search", "goal_get", "tracking_list", "tracking_search", "tracking_get"].map((t) => [t, "reads goals"]));
    expect(writeFlagFindings(ns, writes, reads)).toEqual([]);
  });

  it("a delete takes the record and every entry, and nothing of another record", async () => {
    const { w, g } = world();
    const run = tools(g);
    const r = record(await g.call({ op: "create", kind: "goal", input: QUILLMERE }, sam.email, "agent"));
    const lamp = record(await g.call({ op: "create", kind: "tracked", input: { title: "Reading lamp delivery", currentState: "Ordered.", description: "Due December 18." } }, sam.email, "agent"));
    await g.call({ op: "entry", id: r.id, input: { title: "Finished one", currentState: "1 of 12 read.", description: "One done." } }, sam.email, "agent");
    expect(await run("goal_delete", { id: r.id })).toBe(`Deleted ${r.id} and its 2 entries.`);
    expect(await g.call({ op: "get", id: r.id }, sam.email, "agent")).toMatchObject({ ok: false, code: "GOAL_NOT_FOUND" });
    expect([rows(w, "goals"), rows(w, "goal_entries")]).toEqual([1, 1]);
    expect(record(await g.call({ op: "get", id: lamp.id }, sam.email, "agent")).entries).toHaveLength(1);
  });

  it("offboarding's purge takes every goal, tracked item and entry", async () => {
    const { w, g } = world();
    await g.call({ op: "create", kind: "goal", input: QUILLMERE }, sam.email, "agent");
    await g.call({ op: "create", kind: "tracked", input: { title: "Reading lamp delivery", currentState: "Ordered.", description: "Due December 18." } }, sam.email, "agent");
    const none = { purgeAll: async () => 0 };
    expect(await purgeWork(none, none, none, undefined, g)).toEqual({ tree: 0, attachments: 0, shares: 0, goals: 2 });
    expect([rows(w, "goals"), rows(w, "goal_entries")]).toEqual([0, 0]);
  });
});
