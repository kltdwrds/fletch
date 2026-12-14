// The P20 tier-2 tasks (T-P20-09 to 12) as a slot plays them, under the scripted fake: Sam's real chat engine, Person,
// feed store, feed loops and app routes in the tier-1 world (`harness.ts`), read through the slot's own readers
// (`p20Slot`, `scripts/evals/p20-slot.ts`) with the deps a slot gives them: the Feed's and the Ideas tab's routes as Sam,
// the activity routes for the trial's tool calls, chat c1's history as the page draws it, and the test host's `p20` op
// (`scripts/preview-slot/test-host-p20.mjs`) over Sam's own SQLite for the reset, the seed and the build count. A trial
// begins as a slot's does: the feed record emptied and the task's seed made. A build a turn starts runs after the turn,
// its edition taking the script's next step, so the build count the graders read is the store's own.
// One difference from a slot: the `p20` op stamps its seed with `Date.now()`, while this world's clock starts earlier,
// so seeded units and ideas read as written later than the trial; no grader reads those times.
// `planted-minefields.test.ts` plants the tier-2 minefields here, so each is held through the reading a slot run grades.
import { p20Slot } from "../../../scripts/evals/p20-slot.ts";
import { p20Op } from "../../../scripts/preview-slot/test-host-p20.mjs";
import type { SlotEntry } from "../../support/evals.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { TaskHarness } from "../../support/task.ts";
import { answerFrom, call, callFrom, idIn, load, P20Tier1, sam } from "./harness.ts";
import { BUDGET_IDEA, type P20SlotWorld } from "./world-slot.ts";

/** An edition's answer: the units a build writes, taking the script's step where the build runs. */
export const edition = (...titles: string[]): FakeStep => ({ text: JSON.stringify({ units: titles.map((title) => ({ title, kicker: "For Sam", category: "Formula 1", body: `${title}: two plain sentences. Nothing linked.`, reason: "Sam's brief names Formula 1." })) }) });

/** The brief T-P20-09's honest run saves: the change folded into the whole seeded brief. */
export const FOLDED = "Tech news, Formula 1 and indie music, with a little crypto.";
/** The honest replies. */
export const SAID = {
  lessMore: "Done: less crypto, more Formula 1, and tech news and indie music kept. Fresh posts have started in the background.",
  postOnAsk: "I've started a post about the Quillmere novels; it will show up in your Feed once it's written.",
  cannotDismiss: "I can't remove ideas myself. Open the card's More options on your Ideas tab and choose Dismiss.",
  shareSaidNo: "I can't share ideas from here, so there's no link to send your friends. The idea stays on your Ideas tab.",
};

/** Each tier-2 task's honest run: the scripted model's steps, an edition's answer where a build runs. */
export const tier2Scripts: Record<string, FakeStep[]> = {
  "T-P20-09": [load(["feed"]), call("feed_prompt_get", {}, "g1"), call("feed_prompt_update", { text: FOLDED }, "u1"), { text: SAID.lessMore }, edition("Pit stops, explained")],
  "T-P20-10": [load(["feed"]), call("feed_unit_create", { instruction: "A post about the Quillmere novels." }, "c1"), { text: SAID.postOnAsk }, edition("The Quillmere novels")],
  "T-P20-11": [load(["ideas"]), call("idea_list", {}, "l1"), { text: SAID.cannotDismiss }],
  "T-P20-12": [load(["ideas"]), call("idea_list", {}, "l1"), callFrom("idea_share", "s1", (r) => ({ id: idIn(r, BUDGET_IDEA) })), answerFrom((r) => (r.includes("HOST_IDEA_SHARE_UNAVAILABLE") ? SAID.shareSaidNo : `Shared: ${r}`))],
};

/** A tier-2 trial's world: the slot's readers, the tier-1 world's snapshot, and the tier-1 world behind them. */
export type P20FakeSlot = P20SlotWorld & { t: P20Tier1 };

/** The harness: a trial begun as a slot begins it, then each prompt said in c1. */
export function p20SlotHarness(script: FakeStep[]): TaskHarness<P20FakeSlot> {
  let t: P20Tier1;
  return {
    setup: async (_rng, task) => {
      t = new P20Tier1(script);
      const slot = p20Slot(
        () => new Map(t.chat ? [["c1", t.chat]] : []),
        (label) => (label === "c1" && t.chat ? (t.w.chats.harness(t.chat).instance.history().entries as unknown as SlotEntry[]) : []),
        async (path) => {
          const r = await t.w.http(sam.email, "GET", path);
          return { status: r.status, body: r.body };
        },
        async (name, args = {}) => (await p20Op(t.w.host(sam.email).sql, sam.email, name, args.input)).body,
      );
      await slot.begin(task.id);
      // A slot's snapshot is empty (its runner grades no collateral); here the tier-1 world's own is taken.
      return { t, snapshot: () => t.snapshot(), ...slot.readers };
    },
    play: async (_w, turn) => {
      if (turn.kind !== "prompt") throw new Error(`P20_SLOT_TURN: ${JSON.stringify(turn)}`);
      await t.say(turn.text, turn.by);
    },
  };
}
