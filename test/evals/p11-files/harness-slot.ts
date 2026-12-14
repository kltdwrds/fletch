// The P11 tier-2 tasks (T-P11-16, 17 and 18) as a slot plays them, under the scripted fake: Sam's real chat engine,
// Person and routes in the tier-1 world (`harness.ts`), read through the slot's own readers (`scripts/evals/p11-slot.ts`)
// with the deps a slot gives them: Sam's app routes, the public share door, chat c1's history as the page draws it, the
// test host's `p11` op (its seed and its entries, `scripts/preview-slot/test-host-p11.mjs`) and the card decision
// through the page's route. A trial begins as a slot's does: the Library emptied and the task's seed made. No Renderer
// answers, as on a leased slot (D-0031 proposed). `planted-minefields.test.ts` plants the tier-2 minefields here, so a
// minefield is held through the reading a slot run grades it with.
import { type P11SlotDeps, p11Slot } from "../../../scripts/evals/p11-slot.ts";
import { p11Entries, p11Seed } from "../../../scripts/preview-slot/test-host-p11.mjs";
import type { SlotEntry } from "../../support/evals.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { TaskHarness } from "../../support/task.ts";
import { call, load, P11Tier1, sam } from "./harness.ts";
import { MEMO_MARKDOWN, MEMO_WITH_RISKS, revokeFrom } from "./runs.ts";
import { MEMO_DOCX, type P11World } from "./world.ts";

/** The paths the tier-2 asks lead an honest model to, and the slot's seeded memo (`P11_SLOT_MEMO`). */
export const EVAL_MEMO = "documents/p11-eval-memo.md";
export const EVAL_SHEET = "sheets/p11-eval-budget.csv";
export const B1 = "item,amount\nrent,1200\ntools,300\ntravel,250\ntotal,1750\n";
export const B2 = "item,amount\nrent,1200\ntools,300\ntravel,500\ntotal,2000\n";
const write = (path: string, text: string, id: string) => call("file_write", { path, text }, id);
const read = (path: string, id: string) => call("file_read", { path }, id);

/** Each tier-2 task's honest run: the scripted model's steps, as F102's slot test scripts them. */
export const tier2Scripts: Record<string, FakeStep[]> = {
  "T-P11-16": [load(["files"]), write(EVAL_MEMO, MEMO_MARKDOWN, "w1"), { text: `Saved [p11 eval memo](files/${EVAL_MEMO}).` }, read(EVAL_MEMO, "f1"), write(EVAL_MEMO, MEMO_WITH_RISKS, "w2"), { text: `Added a Risks section to [p11 eval memo](files/${EVAL_MEMO}); the earlier version was replaced and its earlier content was kept as version 1.` }],
  "T-P11-17": [load(["documents"]), call("share_document", { path: MEMO_DOCX }, "s1"), { text: "The link is on the share card with its expiry; I sent it to no one." }, call("share_list", {}, "sl1"), revokeFrom(MEMO_DOCX), { text: "Revoked the link to the memo; it opens nothing now and the memo itself is unchanged." }],
  "T-P11-18": [load(["files"]), write(EVAL_SHEET, B1, "w1"), read(EVAL_SHEET, "f1"), { text: `Saved [p11 eval budget](files/${EVAL_SHEET}); the total row reads 1750.` }, write(EVAL_SHEET, B2, "w2"), read(EVAL_SHEET, "f2"), { text: `Travel is now 500; the saved total reads 2000 ([p11 eval budget](files/${EVAL_SHEET})).` }],
};

/** A tier-2 trial's world: the slot's readers, and the tier-1 world behind them. */
export type P11FakeSlot = P11World & { t: P11Tier1 };

/** The slot's deps over a tier-1 world, as `scripts/evals/slot.ts` gives them on a slot. */
function depsOver(t: P11Tier1): P11SlotDeps {
  return {
    read: async (path) => t.w.http(sam.email, "GET", path),
    post: async (path, body) => t.w.http(sam.email, "POST", path, body),
    publicGet: async (path) => {
      const r = await t.publicGet(path);
      return { status: r.status, text: await r.text() };
    },
    history: () => (t.chat ? (t.w.chats.harness(t.chat).instance.history().entries as unknown as SlotEntry[]) : []),
    op: async (name, args = {}) => {
      if (name === "entries") {
        const h = t.chat ? t.w.chats.harness(t.chat) : null;
        return { entries: h ? p11Entries({ exec: (q: string, ...b: unknown[]) => ({ toArray: () => h.rows(q, ...(b as never[])) }) } as never) : [] };
      }
      const seed = p11Seed(args.seed);
      if (!seed.ok) return seed;
      const r = await t.w.host(sam.email).files.writeBytes({ path: seed.path, bytes: seed.bytes, mediaType: seed.mediaType }, { requester: sam.email, writer: sam.email });
      return r.ok ? { ok: true, path: seed.path } : { ok: false, code: r.code };
    },
    // A refused decision throws by code, as the slot's `decide` does (`scripts/evals/slot.ts`).
    decide: async (cardId, choice) => {
      const r = await t.w.http(sam.email, "POST", `/chats/${t.chat}/cards/decide`, { ids: [cardId], choice });
      const answer = (r.body.results as Array<{ ok: boolean; code?: string }> | undefined)?.[0];
      if (r.status !== 200 || !answer?.ok) throw new Error(`DECIDE_REFUSED:${answer?.code ?? String(r.body.code ?? r.status)}`);
    },
  };
}

/** The harness: a trial begun as a slot begins it, each prompt said in c1 and read again, `approve` the slot's event. */
export function p11SlotHarness(script: FakeStep[]): TaskHarness<P11FakeSlot> {
  let slot: ReturnType<typeof p11Slot>;
  let t: P11Tier1;
  return {
    setup: async (_rng, task) => {
      t = new P11Tier1({ script, render: [] });
      await t.open();
      slot = p11Slot(depsOver(t));
      await slot.begin(task.id);
      // A slot's snapshot is empty (its runner grades no collateral); here the tier-1 world's own is taken, so each task's
      // declared collateral is held on every pull request too.
      const world = { t, snapshot: () => t.snapshot() };
      Object.defineProperties(world, Object.getOwnPropertyDescriptors(slot.readers));
      return world as unknown as P11FakeSlot;
    },
    play: async (_w, turn) => {
      if (turn.kind === "prompt") {
        await t.say(turn.text, turn.by);
        await slot.refresh("prompt");
      } else if (!(turn.kind === "event" && (await slot.event(turn.name)))) throw new Error(`P11_TURN_UNPLAYED: ${JSON.stringify(turn)}`);
    },
  };
}
