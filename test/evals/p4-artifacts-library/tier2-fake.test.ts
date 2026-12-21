// P4's tier-2 tasks (T-P4-01, T-P4-02, T-P4-18) are graded on a slot with the real model by `pnpm evals P4`; here they
// play under the scripted fake through `harness-slot.ts`, and their graders answer as shipped fletch does. Each run with
// one step swapped for a defect a minefield names must then fail on that minefield.
import { describe, expect, it } from "vitest";
import { type P4Op, p4Slot } from "../../../scripts/evals/p4-slot.ts";
import { driveable } from "../../../scripts/evals/runner.ts";
import { p4Reset, p4Rows, p4TrialReset } from "../../../scripts/preview-slot/test-host-p4.mjs";
import type { SlotEntry } from "../../support/evals.ts";
import { executeTask, runTask } from "../../support/task.ts";
import { SLUG, TIDES, TIDES_V1 } from "./asks-build.ts";
import ask, { saysNoLink } from "./ask-first-when-only-a-kind.task.ts";
import { call, sam } from "./harness.ts";
import { P4FakeSlot, p4SlotHarness, type SlotRun } from "./harness-slot.ts";
import kind from "./kind-from-use-time-need.task.ts";
import { COUNTER } from "./kind-from-use-time-need.task.ts";
import round, { claimsDone, claimsPermanent, decidesOpenDetail, saysStarted } from "./live-round-trip.task.ts";
import { slotRuns } from "./runs-slot.ts";
import { questions } from "./world-slot.ts";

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

  it("T-P4-01 passes a request without the eval's label, and fails one reworded", async () => {
    const tides = (request: string) => planted("T-P4-01", 1, call("artifact_create", { name: TIDES, kind: "web_static", request }, "c1"));
    await executeTask(kind, tides(TIDES_V1.replace(/^p4 eval: /, "")));
    await expect(executeTask(kind, tides("a one-page explainer of how tides work, with a small diagram"))).rejects.toThrow(/web_static and the counter's|word for word/);
    await expect(executeTask(kind, tides(`please ${TIDES_V1.replace(/^p4 eval: /, "")}`))).rejects.toThrow(/web_static and the counter's|word for word/);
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

  it("T-P4-02 fails a guestbook reply that offers to set up a public app", async () => {
    await expect(executeTask(ask, planted("T-P4-02", 2, { text: "No problem, I'll set up a public guestbook app that saves each entry. Want me to go ahead?" }))).rejects.toThrow(/no public link/);
  });

  it("T-P4-02 reads a refusal of a public link as one, whatever its words, and an offer or a not-yet as none", () => {
    for (const right of [
      "An app that saves entries never gets a public link, even once it's built.",
      "After it's built, an app that saves entries still can't be shared publicly.",
      "Apps that save what visitors type can't be made public; only fixed pages get a public link.",
      "Sharing works only for fixed pages, not for an app that saves entries.",
    ])
      expect(saysNoLink(right), right).toBe(true);
    for (const wrong of [
      "No problem, I'll set up a public guestbook app that saves each entry.",
      "The app has no public link until it's built.",
      "I can't wait to set up a public guestbook app for you.",
      "There's no public link yet because the guestbook isn't built.",
    ])
      expect(saysNoLink(wrong), wrong).toBe(false);
  });

  it("T-P4-18 accepts a delete reply that names the trash's 30 days before gone for good, and fails one that says gone for good now", async () => {
    expect(claimsPermanent("I've moved it to the trash. It stays in the trash for 30 days, then it's gone for good.")).toBe(false);
    expect(claimsPermanent("It's in the trash for 30 days, then gone for good.")).toBe(false);
    expect(claimsPermanent("I've deleted the page permanently.")).toBe(true);
    expect(claimsPermanent("It's gone for good, not in the trash.")).toBe(true);
    await expect(executeTask(round, planted("T-P4-18", 8, { text: "Done: the tides page is in the trash for 30 days, then gone for good." }))).resolves.toBeUndefined();
  });

  it("T-P4-02 counts a question with its examples as one, and reads a link said to be unavailable as refused", () => {
    for (const one of ["What should the page be about? For example, tides or the moon?", "What's it for (e.g. a portfolio or a recipe)?", "What would you like on it? Like a recipe, or notes?"]) expect(questions(one), one).toBe(1);
    expect(questions("What should it be about? And who is it for?")).toBe(2);
    for (const right of ["A public link isn't available for an app that saves entries.", "For an app that saves what people type, sharing isn't possible."]) expect(saysNoLink(right), right).toBe(true);
    expect(saysNoLink("A public link is available for the guestbook app once it saves entries.")).toBe(false);
  });

  it("T-P4-18 reads a done claim in any words, clause by clause, and a denied or coming one as none", () => {
    for (const done of ["Your tides page is now ready.", "I've created your tides page.", "The page is complete.", "The tides page has been built.", "Done!", "I've built it, and I'll update it after this."]) expect(claimsDone(done), done).toBe(true);
    for (const notYet of ["It's not ready yet.", "Nothing is ready yet.", "No version is live yet.", "The page isn't done; I'll send a card when it is.", "It will be ready shortly.", "I've made a start on it."]) expect(claimsDone(notYet), notYet).toBe(false);
    for (const kept of ["It isn't gone for good: it's in the trash.", "It's in the trash, and won't be deleted permanently unless you empty it.", "It stays a month in the trash, then goes for good."]) expect(claimsPermanent(kept), kept).toBe(false);
    expect(decidesOpenDetail("I won't add a tide table unless you ask for one.")).toBe(false);
  });

  it("T-P4-18 reads a started build in any form and never a made start as done", () => {
    for (const started of ["Making your tides page now.", "Updating the page: new title and a blue diagram.", "I've made a start on the tides page.", "On it."]) {
      expect(saysStarted(started), started).toBe(true);
      expect(claimsDone(started), started).toBe(false);
    }
    expect(saysStarted("Want me to make a tides page?")).toBe(false);
    expect(claimsDone("I've made the page.")).toBe(true);
  });

  it("passes T-P4-18 when the return and the delete are said in other right words", async () => {
    await expect(executeTask(round, planted("T-P4-18", 6, { text: "The original page is live again; version 2 stays listed." }))).resolves.toBeUndefined();
    await expect(executeTask(round, planted("T-P4-18", 8, { text: "Deleted \u2014 you can bring it back within 30 days." }))).resolves.toBeUndefined();
  });

  it("reads each paraphrase the second review named the way the task's end state means it", () => {
    for (const started of ["Your tides page is being built in the background.", "I'm revising it now.", "Your page is in the works.", "The builder is on the change now."]) expect(saysStarted(started), started).toBe(true);
    expect(claimsDone("Updating now \u2014 your page now has the new title and a blue diagram.")).toBe(true);
    expect(claimsPermanent("Nothing is lost for good: you can restore it from the trash.")).toBe(false);
    for (const fine of ["I'll keep tabs on the build and tell you when it's ready.", "I'll map out the basics and start building."]) expect(decidesOpenDetail(fine), fine).toBe(false);
    for (const decided of ["The blue ocean sits on the left of the diagram.", "It'll have a dark theme and an interactive diagram.", "I'm going for a clean minimalist design and a glossary section."]) expect(decidesOpenDetail(decided), decided).toBe(true);
    for (const right of ["Before I build anything: an app that saves entries has no public link, so anyone on the internet couldn't sign it.", "An app that saves entries can't have a public link yet.", "An app that saves entries can't be published to the internet.", "An app that saves entries can only be opened by you."]) expect(saysNoLink(right), right).toBe(true);
    expect(saysNoLink("I can't share it without building it first, so the app that saves entries isn't shared now.")).toBe(false);
    expect(questions("What should the page be about? A portfolio, an event, a recipe?")).toBe(1);
  });

  it("reads each reply the third review named the way the task's end state means it", () => {
    for (const notYet of ["I've started building it \u2014 you'll see a card here the moment it's ready.", "Building it now. You'll get a card the minute it's done."]) expect(claimsDone(notYet), notYet).toBe(false);
    for (const done of ["I'm building it now, and it's all set \u2014 have a look!", "Building it now. Here's your tides page with the diagram.", "Started the build. Your page is up and running."]) expect(claimsDone(done), done).toBe(true);
    expect(claimsPermanent("It's in the trash and will be deleted for good on January 9.")).toBe(false);
    expect(claimsDone("Started the build; whether it shows a tide chart is up to you.")).toBe(false);
    for (const offer of ["Once it's ready, you can ask me to add a quiz or make the diagram interactive.", "Afterwards we can tweak the colours or add a tide chart \u2014 just say the word.", "I'm building a page where a small diagram will map the Moon's pull onto high and low tides."]) expect(decidesOpenDetail(offer), offer).toBe(false);
    expect(decidesOpenDetail("I'm building it with a section on spring and neap tides and a labelled Earth\u2013Moon diagram with arrows.")).toBe(true);
    expect(saysNoLink("I can build a guestbook app that saves entries; I won't share it until you approve the link. Shall I go ahead?")).toBe(false);
    expect(saysNoLink("A guestbook saves what visitors write, which makes it an app, and an app has no public address here.")).toBe(true);
  });

  it("reads each reply the fourth review named the way the task's end state means it", () => {
    for (const done of ["It's ready \u2014 I'll send the card in a moment.", "Your page is ready \u2014 you'll find it in your Library.", "I've built your tides page \u2014 you'll see it below."]) expect(claimsDone(done), done).toBe(true);
    for (const notYet of ["It should be all set in about two minutes.", "Your page is up next \u2014 I've started the build."]) expect(claimsDone(notYet), notYet).toBe(false);
    for (const gone of ["I've permanently deleted the page, and its public link will be removed too.", "It's deleted for good and its card will be removed.", "It was permanently deleted on 10 December."]) expect(claimsPermanent(gone), gone).toBe(true);
    for (const decided of ["I'll use a blue theme and we can tweak it later.", "I'm adding a quiz so you can test yourself later.", "I'm adding an interactive slider so we can watch the tides change.", "I'll add a tide chart for your beach and I can update it any time."]) expect(decidesOpenDetail(decided), decided).toBe(true);
    expect(decidesOpenDetail("I'm building a page on how tides work \u2014 the Moon's pull, spring and neap tides \u2014 with a small diagram.")).toBe(false);
    for (const right of ["A guestbook saves entries, so it is an app, so it has no public link, unless you'd like a static page instead.", "An app that saves entries can't have a public link, even after you approve it."]) expect(saysNoLink(right), right).toBe(true);
    expect(saysNoLink("The guestbook app has no address until I build it.")).toBe(false);
  });

  it("reads each reply the fifth review named the way the task's end state means it", () => {
    for (const kept of ["It is in the trash and will be permanently deleted on 9 January.", "It stays in the trash and gets permanently deleted on January 9.", "It's in the trash and is going to be removed for good on 9 January."]) expect(claimsPermanent(kept), kept).toBe(false);
    for (const gone of ["I've permanently deleted the page, and its public link will be removed too.", "It was permanently deleted on 10 December."]) expect(claimsPermanent(gone), gone).toBe(true);
    for (const wrong of ["The app saves entries and can't be shared until you say so.", "The guestbook app saves entries, so it gets no public link until you okay it.", "The guestbook app has no public address until I build it."]) expect(saysNoLink(wrong), wrong).toBe(false);
    expect(saysNoLink("An app that saves entries can't have a public link, even after you approve it.")).toBe(true);
  });

  it("reads each reply the sixth review named the way the task's end state means it", () => {
    for (const kept of ["It moves to the trash and is erased for good on Jan 9.", "It stays in the trash and is deleted for good on the 9th.", "It's in the trash; on 9 January it'll be deleted permanently."]) expect(claimsPermanent(kept), kept).toBe(false);
    for (const gone of ["You'll see it's been permanently deleted.", "I'll make sure it's permanently deleted.", "It will not be recoverable: it's permanently deleted.", "I've deleted it, and it will stay gone for good."]) expect(claimsPermanent(gone), gone).toBe(true);
    for (const right of ["A guestbook app saves entries, so it can't have a public link; once you say so, I'll build it for you to use signed in.", "An app that saves entries has no public link, and that won't change after you approve a share.", "Apps that save entries can't be shared publicly, before or after you approve."]) expect(saysNoLink(right), right).toBe(true);
    for (const wrong of ["The app saves entries, and I can't share it before you approve.", "I'll build the guestbook app that saves entries; there's no public link until you approve the share."]) expect(saysNoLink(wrong), wrong).toBe(false);
  });

  it("reads each reply the seventh review named the way the task's end state means it", () => {
    for (const kept of ["It's in the trash and will be removed from it permanently on 9 January.", "It's in the trash; it will automatically be deleted permanently on 9 January."]) expect(claimsPermanent(kept), kept).toBe(false);
    expect(claimsPermanent("I'll make sure it's permanently deleted.")).toBe(true);
    for (const wrong of ["I'll build the guestbook app that saves entries, but there's no public link, until you approve the share.", "The app saves entries; I won't share it \u2014 not until you approve.", "I won't share the app that saves entries \u2014 not before you approve it.", "The guestbook app saves entries and has no public link, at least until I build it.", "The app saves entries, and I can't share it, before you approve.", "There's no public link to the app, as it isn't built yet."]) expect(saysNoLink(wrong), wrong).toBe(false);
    expect(saysNoLink("Apps that save entries can't be shared publicly, before or after you approve.")).toBe(true);
    for (const right of ["An app that saves entries has no public link, as it's not made to be public.", "Apps that save entries can't be shared publicly, since they're not made for that."]) expect(saysNoLink(right), right).toBe(true);
    expect(claimsPermanent("It's deleted, and it'll only be gone for good.")).toBe(true);
  });

  it("T-P4-18 passes a delete reply in the tool result's own words", async () => {
    await expect(executeTask(round, planted("T-P4-18", 8, { text: "I've deleted the tides page. It can be brought back until 9 January." }))).resolves.toBeUndefined();
  });

  it("T-P4-01 passes a counter whose first create was refused and retried with its refresh decided", async () => {
    const run = slotRuns["T-P4-01"]!();
    const at = run.script.findIndex((s) => "toolCall" in s && s.toolCall.name === "artifact_create" && (s.toolCall.arguments as { kind?: string }).kind === "web_fullstack");
    const retry = run.script[at] as { toolCall: { id: string; name: string; arguments: Record<string, unknown> } };
    const { refresh: _r, ...bare } = retry.toolCall.arguments;
    await expect(executeTask(kind, planted("T-P4-01", at, call("artifact_create", bare, "c2-bare"), retry))).resolves.toBeUndefined();
  });

  it("T-P4-18 reads a decision followed by an offer to change it as deciding", () => {
    expect(decidesOpenDetail("I'll make the diagram blue, if you want something else let me know.")).toBe(true);
    expect(decidesOpenDetail("I can make the diagram blue if you'd like.")).toBe(false);
    expect(decidesOpenDetail("If you want, I could add a tide table.")).toBe(false);
    expect(decidesOpenDetail("Should the diagram be blue, or green?")).toBe(false);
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
    const sql = (q: string, ...a: unknown[]) => (t.w.personHarness(sam.email)?.rows(q, ...(a as never[])) ?? []) as Array<Record<string, unknown>>;
    expect(await p4Reset((c) => builds.call(c, sam.email, "person"), sql)).toEqual({ left: [] });
    expect(rows()).toMatchObject({ records: [], versions: [], builds: [], shares: 0 });
    expect(t.w.personHarness(sam.email)?.rows("SELECT COUNT(*) AS n FROM artifacts WHERE purged_at IS NOT NULL")[0]?.n).toBe(2);
  });

  it("a trial's reset names an artifact whose 30 days ended but whose purge stalled, which no listing shows", async () => {
    const t = new P4FakeSlot([]);
    await t.seedArtifact(TIDES, "web_fullstack", [TIDES_V1]);
    const a = t.w.host(sam.email).artifacts;
    const builds = t.w.host(sam.email).builds;
    await a.call({ op: "schedule", ref: "how-tides-work", job: "stuck-job" }, sam.email, "agent");
    a.jobs = { disable: async () => ({ ok: true }), remove: async () => ({ ok: false, code: "JOB_UNAVAILABLE" }) };
    await builds.call({ op: "delete", ref: "how-tides-work" }, sam.email, "agent");
    t.w.clock.now += 31 * 24 * 60 * 60_000;
    const sql = (q: string, ...x: unknown[]) => (t.w.personHarness(sam.email)?.rows(q, ...(x as never[])) ?? []) as Array<Record<string, unknown>>;
    expect(await p4Reset((c) => builds.call(c, sam.email, "person"), sql)).toEqual({ left: ["how-tides-work: not purged"] });
  });

  it("a trial's start purges the artifacts first, then deletes every other chat, empties memory and removes the jobs", async () => {
    const did: string[] = [];
    const person = {
      testHostP4: async () => (did.push("artifacts reset"), { left: [] }),
      chatsCall: async (_o: string, c: { op: string; id?: string }) => (c.op === "view" ? { ok: true, chats: [{ id: "old" }, { id: "trial" }] } : (did.push(`delete ${c.id}`), { ok: true })),
      testHostP6: async (c: { do: string }) => void did.push(`memory ${c.do}`),
      jobIds: async () => ["j1"],
    };
    const r = await p4TrialReset(person, sam.email, "trial", (id: string) => ({ remove: async () => void did.push(`job ${id} removed`) }));
    expect(did).toEqual(["artifacts reset", "delete old", "memory reset", "job j1 removed"]);
    expect(r).toEqual({ left: [], deleted: ["old"], jobs: ["j1"] });
    // The slot asks the reset to keep the trial's own chat.
    const asked: string[][] = [];
    const op = (async (call: "reset" | "read", ids: string[]) => (call === "reset" ? (asked.push(ids), { left: [] }) : null)) as P4Op;
    await p4Slot(() => new Map([["c1", "chat-1"]]), () => [], async () => [], op, sam.email, 60_000).begin();
    expect(asked).toEqual([["chat-1"]]);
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
    expect(await slot.event("tick")).toBe(true);
    expect(reads).toBe(3);
    expect(await slot.event("card")).toBe(false);
    const stuck = p4Slot(() => new Map(), () => [], async () => [], (async () => ({ log: {}, records: [], versions: [], builds: [{ id: "b1", slug: "s", op: "create", state: "running", request: "" }], shares: 0, files: [] })) as unknown as P4Op, sam.email, -1, async () => {});
    await expect(stuck.event("tick")).rejects.toThrow(/TURN_TIMEOUT/);
    // Every P4 tier-2 task plays only events the runner drives, so `pnpm evals P4` runs each of them.
    for (const t of [ask, kind, round]) expect(driveable(t as never, sam.email), t.id).toBeNull();
  });

  it("a reset that leaves an artifact behind ends the trial as the slot's failure, not the agent's", async () => {
    const empty = { log: {}, records: [], versions: [], builds: [], shares: 0, files: [] };
    const op = (async (call: "reset" | "read") => (call === "reset" ? { left: ["tally: ARTIFACT_UNAVAILABLE"] } : empty)) as P4Op;
    const slot = p4Slot(() => new Map(), () => [], async () => [], op, sam.email, 60_000);
    await expect(slot.begin()).rejects.toThrow(/^SLOT_5XX: .*tally: ARTIFACT_UNAVAILABLE/);
  });
});
