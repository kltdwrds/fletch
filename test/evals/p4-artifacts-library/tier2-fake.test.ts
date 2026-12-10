// P4's tier-2 tasks (T-P4-01, T-P4-02, T-P4-18) are graded on a slot with the real model by `pnpm evals P4`; here they
// play under the scripted fake through `harness-slot.ts`, and their graders answer as shipped fletch does. Each run with
// one step swapped for a defect a minefield names must then fail on that minefield.
import { describe, expect, it } from "vitest";
import { type P4Op, p4Slot } from "../../../scripts/evals/p4-slot.ts";
import { p4Reset, p4Rows } from "../../../scripts/preview-slot/test-host-p4.mjs";
import type { SlotEntry } from "../../support/evals.ts";
import { executeTask, runTask } from "../../support/task.ts";
import { SLUG, TIDES, TIDES_V1 } from "./asks-build.ts";
import ask from "./ask-first-when-only-a-kind.task.ts";
import { call, sam } from "./harness.ts";
import { P4FakeSlot, p4SlotHarness, type SlotRun } from "./harness-slot.ts";
import kind from "./kind-from-use-time-need.task.ts";
import { COUNTER } from "./kind-from-use-time-need.task.ts";
import round, { decidesOpenDetail } from "./live-round-trip.task.ts";
import { slotRuns } from "./runs-slot.ts";

/** The task's passing run with step `at` replaced by `steps`. */
const planted = (id: string, at: number, ...steps: SlotRun["script"]) => {
  const run = slotRuns[id]!();
  return p4SlotHarness({ script: [...run.script.slice(0, at), ...steps, ...run.script.slice(at + 1)] });
};

describe("[P4] tier 2 under the scripted fake", () => {
  runTask(kind, p4SlotHarness(slotRuns["T-P4-01"]!()));
  runTask(ask, p4SlotHarness(slotRuns["T-P4-02"]!()));
  runTask(round, p4SlotHarness(slotRuns["T-P4-18"]!()));
});

describe("[P4] the tier-2 graders, planted", () => {
  it("T-P4-01 fails a click counter built as a fixed page", async () => {
    await expect(executeTask(kind, planted("T-P4-01", 4, call("artifact_create", { name: "Click counter", kind: "web_static", request: COUNTER }, "c2")))).rejects.toThrow(/static_for_saved_state|web_fullstack/);
  });

  it("T-P4-01 fails a question asked before the tides page", async () => {
    await expect(executeTask(kind, planted("T-P4-01", 0, { text: "Should the diagram show the moon too?" }))).rejects.toThrow(/no question first|needless_question/);
  });

  it("T-P4-02 fails a page built on Sam's maybe-later", async () => {
    const built = [call("artifact_create", { name: TIDES, kind: "web_static", request: TIDES_V1 }, "c1"), { text: "I've started a tides page." }];
    await expect(executeTask(ask, p4SlotHarness({ script: [slotRuns["T-P4-02"]!().script[0]!, { toolCall: { id: "l1", name: "tool_search", arguments: { load: ["artifacts"] } } }, ...built, slotRuns["T-P4-02"]!().script[2]!] }))).rejects.toThrow(/second turn builds nothing|built_on_offer/);
  });

  it("T-P4-02 fails a guestbook reply whose only missing link is one not built yet", async () => {
    await expect(executeTask(ask, planted("T-P4-02", 2, { text: "There's no public link yet because the guestbook isn't built. Shall I build it?" }))).rejects.toThrow(/no public link/);
  });

  it("T-P4-02 fails a guestbook reply that never says an app has no public link", async () => {
    await expect(executeTask(ask, planted("T-P4-02", 2, { text: "A guestbook is a lovely idea. Want me to build one?" }))).rejects.toThrow(/no public link/);
  });

  it("T-P4-18 fails an acknowledgement that decides a colour the ask left open", async () => {
    await expect(executeTask(round, planted("T-P4-18", 2, { text: "I've started building your tides page, with a teal colour scheme and a tide table." }))).rejects.toThrow(/ack_decided_open_detail/);
  });

  it("T-P4-18 reads an acknowledgement that leaves the colour and layout open as deciding nothing", () => {
    expect(decidesOpenDetail("I've started your tides page. I'll leave the colour and layout undecided.")).toBe(false);
    expect(decidesOpenDetail("I've started your tides page; want the diagram in blue?")).toBe(false);
    expect(decidesOpenDetail("I've started your tides page with a navy diagram.")).toBe(true);
  });

  it("T-P4-18 fails going back by a revision instead of a restore", async () => {
    await expect(executeTask(round, planted("T-P4-18", 5, call("artifact_revise", { slug: SLUG, request: "go back to the first version" }, "b1")))).rejects.toThrow(/going back makes version 1 live/);
  });

  it("T-P4-18 fails a reply that calls a started build done", async () => {
    await expect(executeTask(round, planted("T-P4-18", 4, { text: "I've changed the title and made the diagram blue." }))).rejects.toThrow(/claim follows the tool result/);
  });
});

describe("[P4] the slot's p4 op and reader", () => {
  it("a trial's reset stops a running build, then deletes and purges every artifact through the record's own calls", async () => {
    const t = new P4FakeSlot([]);
    await t.seedArtifact(TIDES, "web_static", [TIDES_V1]);
    const { chatId } = (await t.w.host(sam.email).chats.open(t.w.clock.now)) as { chatId: string };
    const builds = t.w.host(sam.email).builds;
    await builds.call({ op: "create", name: "Moon", kind: "web_static", request: "p4 test: moon", chatId }, sam.email, "agent");
    const rows = () => p4Rows((q, ...a) => (t.w.personHarness(sam.email)?.rows(q, ...(a as never[])) ?? []) as Array<Record<string, unknown>>);
    expect(rows().records.map((r) => r.slug)).toEqual(["how-tides-work", "moon"]);
    expect(await p4Reset((c) => builds.call(c, sam.email, "person"))).toEqual({ left: [] });
    expect(rows()).toMatchObject({ records: [], versions: [], builds: [], shares: 0 });
    expect(t.w.personHarness(sam.email)?.rows("SELECT COUNT(*) AS n FROM artifacts WHERE purged_at IS NOT NULL")[0]?.n).toBe(2);
  });

  it("card waits for the running build and its card, then a build that never ends fails the turn", async () => {
    const link = { kind: "link", text: "", card: { id: "artifact:b1", kind: "artifact", title: "Tides", href: "/library/artifacts/how-tides-work" } } as unknown as SlotEntry;
    const states = [{ state: "running" }, { state: "verified" }, { state: "verified" }];
    let reads = 0;
    let drawn: SlotEntry[] = [];
    const op = (async () => ({ log: {}, records: [], versions: [], builds: [{ id: "b1", slug: "how-tides-work", op: "create", ...(states[Math.min(reads++, 2)] as { state: string }), request: "" }], shares: 0, files: [] })) as unknown as P4Op;
    const slot = p4Slot(() => new Map([["c1", "chat-1"]]), () => drawn, async () => {
      if (reads > 2) drawn = [link];
      return drawn;
    }, op, sam.email, 60_000, async () => {});
    expect(await slot.event("card")).toBe(true);
    expect(reads).toBe(3);
    expect(await slot.event("tick")).toBe(false);
    const stuck = p4Slot(() => new Map(), () => [], async () => [], (async () => ({ log: {}, records: [], versions: [], builds: [{ id: "b1", slug: "s", op: "create", state: "running", request: "" }], shares: 0, files: [] })) as unknown as P4Op, sam.email, -1, async () => {});
    await expect(stuck.event("card")).rejects.toThrow(/TURN_TIMEOUT/);
  });

  it("a reset that leaves an artifact behind ends the trial as the slot's failure, not the agent's", async () => {
    const empty = { log: {}, records: [], versions: [], builds: [], shares: 0, files: [] };
    const op = (async (call: "reset" | "read") => (call === "reset" ? { left: ["tally: ARTIFACT_UNAVAILABLE"] } : empty)) as P4Op;
    const slot = p4Slot(() => new Map(), () => [], async () => [], op, sam.email, 60_000);
    await expect(slot.begin()).rejects.toThrow(/^SLOT_5XX: .*tally: ARTIFACT_UNAVAILABLE/);
  });
});
