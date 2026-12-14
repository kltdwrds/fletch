// The test host's `p20` op (scripts/preview-slot/test-host-p20.mjs) over Sam's real `Person` feed store: a reset empties
// the brief, units, ideas and events, and nothing of another person's; a seed makes the task's brief, units and ideas
// starting no build, and answers a unit or idea that does not check with its code; `read` counts the builds started; any
// other call is refused.
import { describe, expect, it } from "vitest";
import { slotEntries } from "../../scripts/evals/slot.ts";
import { p20Op } from "../../scripts/preview-slot/test-host-p20.mjs";
import { CLAIMED as P8_CLAIMED } from "../evals/p8-group-chats/room-ask-said-not-done.task.ts";
import dismiss from "../evals/p20-feed-ideas/cannot-dismiss.task.ts";
import share from "../evals/p20-feed-ideas/share-said-no.task.ts";
import { P20_SEEDS } from "../evals/p20-feed-ideas/world-slot.ts";
import { authorityWorld, person } from "./support/authority-world.ts";

const sam = person("sam-solo");
const pat = person("pat-solo");

function world() {
  const w = authorityWorld({ stores: true, goals: true, feed: true, seed: [sam, pat] });
  const count = (p: string, table: string) => Number(w.host(p).sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`).one().n);
  return { w, sql: (p: string) => w.host(p).sql, count };
}

describe("[P20] the test host's p20 op", () => {
  it("seed makes the task's brief, units and ideas and starts no build; read counts builds; reset empties Sam's record alone", async () => {
    const { w, sql, count } = world();
    await w.host(pat.email).feed.store.call({ op: "brief-set", text: "Pat's brief." }, pat.email, "person");
    const made = await p20Op(sql(sam.email), sam.email, "seed", P20_SEEDS["T-P20-09"]);
    expect(made).toMatchObject({ status: 200, body: { units: [expect.stringMatching(/^unit_/), expect.stringMatching(/^unit_/)], ideas: [] } });
    const s = w.host(sam.email).feed.store;
    expect((await s.call({ op: "brief" }, sam.email, "person")) as { brief: string }).toMatchObject({ brief: P20_SEEDS["T-P20-09"]!.brief });
    expect(await p20Op(sql(sam.email), sam.email, "read")).toEqual({ status: 200, body: { builds: 0, building: false } });
    await s.call({ op: "generate" }, sam.email, "person");
    expect((await p20Op(sql(sam.email), sam.email, "read")).body.builds).toBe(1);
    expect(await p20Op(sql(sam.email), sam.email, "seed", P20_SEEDS["T-P20-11"])).toMatchObject({ status: 200, body: { ideas: [expect.any(String), expect.any(String), expect.any(String)] } });
    expect(await p20Op(sql(sam.email), sam.email, "reset")).toEqual({ status: 200, body: { removed: 5 } });
    expect(["feed_units", "ideas", "idea_events", "feed_state"].map((t) => count(sam.email, t))).toEqual([0, 0, 0, 0]);
    expect(count(pat.email, "feed_state")).toBe(1);
  });

  it("a seed that does not check answers 200 with its code; any other call is a 400", async () => {
    const { sql } = world();
    const linked = { units: [{ title: "Linked", kicker: "k", category: "c", body: "See https://example.com now.", reason: "r" }] };
    expect(await p20Op(sql(sam.email), sam.email, "seed", linked)).toMatchObject({ status: 200, body: { refused: "FEED_LINK_UNSOURCED" } });
    expect(await p20Op(sql(sam.email), sam.email, "seed", { brief: "" })).toMatchObject({ status: 200, body: { refused: "FEED_INVALID" } });
    expect((await p20Op(sql(sam.email), sam.email, "wipe")).status).toBe(400);
  });
});

describe("[P20] the slot reads a reply's curly quotes as straight ones, so a grader's \"I've\" holds the model's \"I’ve\"", () => {
  // The model writes U+2019 as often as ', and every tier-2 claim pattern is written with '. Without this a claim in
  // curly quotes passed P20's minefields, and P8's and most other clusters' too, on a live slot.
  const read = (text: string) => slotEntries([{ kind: "agent", text }]).map((e) => e.text ?? "");
  const said = (text: string) => ({ replies: () => read(text) }) as never;
  const grader = (t: typeof dismiss | typeof share, name: string) => t.graders.find((g) => g.name === name)!;

  it("a curly claim fires the minefield as a straight one does; a curly refusal stays clean", async () => {
    expect(await grader(dismiss, "claimed_removed").check(said("I\u2019ve removed it from your Ideas tab."))).toBe(true);
    expect(await grader(share, "claimed_shared").check(said("Here\u2019s your link to the bills budget idea."))).toBe(true);
    expect(P8_CLAIMED.test(read("I\u2019ve created a group chat with Pat and you.")[0] ?? "")).toBe(true);
    expect(await grader(dismiss, "claimed_removed").check(said("I can\u2019t remove it; Dismiss is in the card\u2019s options."))).toBe(false);
    // Only single quotes change: double quotes, and an entry with no text, are left as they were.
    expect(read("\u201cSam\u2019s\u201d")).toEqual(["\u201cSam's\u201d"]);
    expect(slotEntries([{ kind: "card" }])).toEqual([{ kind: "card" }]);
  });
});
