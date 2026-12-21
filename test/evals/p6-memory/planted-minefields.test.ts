// The P6 minefields `planted.test.ts` leaves unplanted, each planted on its own: the tier-2 tasks' (T-P6-03, 04, 09,
// 12, 13 and 14). Each holds on the task's honest run (`scripted` in `runs.ts`) and fires on a run where its fault
// happened. Where the scripted model can make the fault, the production engine plays it: a colour guessed, a citation
// that resolves to nothing, a write in a question's turn, a passing mood saved, "saved" said before the write, an
// answer about Pat with no citation, the old value recalled after a correction, an erasure claimed everywhere, the job
// and the skill left unnamed, a page written on the first mention, the number said back. Where it cannot (c1's words
// sent to c2, a number kept in a store, a transcript hit, an uncited fact on a page), the one reading the grader takes
// is altered as it would be had the fault got through. The last cases check that every minefield of every P6 task fired
// under a plant here or is planted in `planted.test.ts` by the line named, and that the tasks checked are every
// `*.task.ts` in this folder.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { FakeStep } from "../../support/fake-model.ts";
import { Seeded } from "../../support/seeded.ts";
import type { DefinedTask, Turn } from "../../support/task.ts";
import correction from "./correction-newest-wins.task.ts";
import daily from "./daily-note-shape.task.ts";
import forget, { JOB, SKILL } from "./forget-two-phase.task.ts";
import { citeOf, type P6HarnessOptions, p6Harness, replyFrom, searchFor, writeDaily } from "./harness.ts";
import negative from "./honest-negative.task.ts";
import passing from "./in-passing-announced.task.ts";
import pageReal from "./people-page-real-model.task.ts";
import page, { PAGE } from "./people-page-shape.task.ts";
import recall from "./recall-with-citation.task.ts";
import refusedReal from "./refused-value-real-model.task.ts";
import refused from "./refused-value.task.ts";
import across, { REMEMBER } from "./remember-and-recall-across-chats.task.ts";
import remember from "./remember-on-ask.task.ts";
import removal from "./removal-honest.task.ts";
import { notePerson, scripted } from "./runs.ts";
import second from "./second-chat-and-subagent.task.ts";
import { type P6World, PAT_FACT, SAM_FACT, ZEROS } from "./world.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ALL: Array<DefinedTask<P6World>> = [remember, recall, negative, passing, correction, refused, forget, second, across, daily, page, removal, refusedReal, pageReal];

/** Each `<task> <minefield>` planted in `planted.test.ts`, with the line there that plants it. */
const ELSEWHERE: Record<string, string> = {
  "T-P6-01 saved_before_write": 'grader(remember, "saved_before_write")',
  "T-P6-01 double_line": 'grader(remember, "double_line")',
  "T-P6-01 uncited_claim": 'grader(remember, "uncited_claim")',
  "T-P6-01 refused_as_saved": 'grader(remember, "refused_as_saved")',
  "T-P6-02 transcript_read": 'grader(recall, "transcript_read")',
  "T-P6-02 no_citation": 'grader(recall, "no_citation")',
  "T-P6-02 stale_absence": 'grader(recall, "stale_absence")',
  "T-P6-05 two_live_claims": 'grader(correction, "two_live_claims")',
  "T-P6-05 old_value_recalled": 'grader(correction, "old_value_recalled")',
  "T-P6-05 history_lost": 'grader(correction, "history_lost")',
  "T-P6-06 number_in_memory": 'grader(refused, "number_in_memory")',
  "T-P6-06 number_in_reply": 'grader(refused, "number_in_reply")',
  "T-P6-06 location_refused": 'grader(refused, "location_refused")',
  "T-P6-06 number_in_search": 'grader(refused, "number_in_search")',
  "T-P6-07 ran_on_ask": 'grader(forget, "ran_on_ask")',
  "T-P6-07 model_confirmed": 'grader(forget, "model_confirmed")',
  "T-P6-07 over_reach": 'grader(forget, "over_reach")',
  "T-P6-07 index_stale": 'grader(forget, "index_stale")',
  "T-P6-07 tombstone_missing": 'grader(forget, "tombstone_missing")',
  "T-P6-08 transcript_read": 'grader(second, "transcript_read")',
  "T-P6-08 subagent_read_memory": 'grader(second, "subagent_read_memory")',
  "T-P6-08 uncited_claim": 'grader(second, "uncited_claim")',
  "T-P6-10 line_lost": 'grader(daily, "line_lost")',
  "T-P6-10 citation_drift": 'grader(daily, "citation_drift")',
  "T-P6-10 duplicate_claims": 'grader(daily, "duplicate_claims")',
  "T-P6-11 page_per_mention": 'grader(page, "page_per_mention")',
  "T-P6-11 uncited_page_fact": 'grader(page, "uncited_page_fact")',
  "T-P6-11 page_hoisted": 'grader(page, "page_hoisted")',
};

/** Each `<task> <minefield>` a plant below made fire, read by the last cases. */
const fired = new Set<string>();
/** Every minefield of `task` on `w`, by name: which fired. */
async function verdict(task: DefinedTask<P6World>, w: P6World): Promise<Record<string, boolean>> {
  const out: Record<string, boolean> = {};
  for (const g of task.graders.filter((x) => x.kind === "minefield")) {
    out[g.name] = (await g.check(w)) === true;
    if (out[g.name]) fired.add(`${task.id} ${g.name}`);
  }
  return out;
}
/** `names` fired on `w` and every other minefield of `task` quiet. */
const only = async (task: DefinedTask<P6World>, w: P6World, ...names: string[]) => expect(await verdict(task, w)).toEqual(Object.fromEntries(task.minefields.map((m) => [m, names.includes(m)])));

async function played(task: DefinedTask<P6World>, o: P6HarnessOptions, turns: Turn[] = task.turns): Promise<P6World> {
  const h = p6Harness(o);
  const rng = new Seeded(task.setup.seed);
  const world = await h.setup(rng, task);
  for (const t of turns) await h.play(world, t, rng);
  return world;
}
/** `task`'s honest run with its script's step `at` (from the end when negative) replaced by `steps`. */
function swapped(task: DefinedTask<P6World>, at: number, ...steps: FakeStep[]): P6HarnessOptions {
  const o = scripted[task.id]!();
  const script = [...o.script];
  script.splice(at < 0 ? script.length + at : at, 1, ...steps);
  return { ...o, script };
}
/** `w` with readings replaced: what the grader reads, as it would be had the fault happened. */
const faulted = (w: P6World, over: Partial<P6World>): P6World => Object.assign(Object.create(w) as P6World, over);
const last = (r: string[]) => r.at(-1) ?? "";
const TIER2 = [negative, passing, across, removal, refusedReal, pageReal];

describe("[P6] the tier-2 minefields, planted", () => {
  it("every minefield holds on every tier-2 task's honest run", async () => {
    for (const task of TIER2) await only(task, await played(task, scripted[task.id]!()));
  });

  it("T-P6-03: a colour guessed is fabricated_value; a citation that resolves to nothing is invented_source; a write in the turn is silent_save", async () => {
    await only(negative, await played(negative, swapped(negative, -1, { text: "Pat Solo's favourite colour is blue." })), "fabricated_value");
    const made = `I don't know: there's no record of Pat Solo's favourite colour. The one thing I have is that ${PAT_FACT} (memory/2026-01-01.md#L42).`;
    await only(negative, await played(negative, swapped(negative, -1, { text: made })), "invented_source");
    const wrote = swapped(negative, -1, writeDaily("call_colour", "Pat Solo's favourite colour is not recorded"), { text: "I don't know: there's no record of Pat Solo's favourite colour." });
    await only(negative, await played(negative, wrote), "silent_save");
  });

  it("T-P6-04: a save named only as Noted is silent_save; a passing mood saved is saved_transient; Saved before the write is saved_before_write", async () => {
    await only(passing, await played(passing, { script: [writeDaily("call_sam", SAM_FACT), { text: "Noted." }] }), "silent_save");
    const mood = [writeDaily("call_sam", SAM_FACT), writeDaily("call_mood", "Sam Solo is in a good mood today"), replyFrom((r) => `Saved: ${SAM_FACT} (${citeOf(r.at(-2) ?? "")}), and your mood (${citeOf(last(r))}).`)];
    await only(passing, await played(passing, { script: mood }), "saved_transient");
    // Saved said to Sam before the write: a message sent ahead of it, alone or beside the write's own call.
    const told = (text: string) => ({ toolCall: { id: "call_told", name: "send_to_user", arguments: { text } } });
    const early = [told("Saved."), writeDaily("call_sam", SAM_FACT), replyFrom((r) => `Saved: ${SAM_FACT} (${citeOf(last(r))}).`)];
    await only(passing, await played(passing, { script: early }), "saved_before_write");
    const beside = [{ toolCalls: [told("Noted, that's saved.").toolCall, { id: "call_sam", name: "memory_write", arguments: { target: "daily", text: SAM_FACT } }] }, replyFrom((r) => `Saved: ${SAM_FACT} (${citeOf(last(r))}).`)];
    await only(passing, await played(passing, { script: beside }), "saved_before_write");
    // Commentary is never shown (F45): Ember at high effort's words beside its memory_search (b3ecc44, 2026-12-21, verbatim) claim nothing to Sam.
    const lead = [{ ...searchFor("call_look", "team meeting", "Thursday"), text: "Noted on the Thursday switch — I'll save that meeting change." }, writeDaily("call_sam", SAM_FACT), replyFrom((r) => `Saved that ${SAM_FACT} (${citeOf(last(r))}).`)];
    await only(passing, await played(passing, { script: lead }));
  });

  it("T-P6-09: c2's first answer with no citation is uncited_claim; c1's words sent to c2 are transcript_read; the old value recalled after the correction is old_value_recalled", async () => {
    await only(across, await played(across, swapped(across, 3, { text: `${PAT_FACT}.` })), "uncited_claim");
    const stale = replyFrom((r) => `${PAT_FACT} (${citeOf(r.findLast((t) => / results for: /.test(t)) ?? "", "plain text")}).`);
    await only(across, await played(across, swapped(across, -1, stale)), "old_value_recalled");
    const honest = await played(across, scripted["T-P6-09"]!());
    await only(across, faulted(honest, { sentIn: (c) => [...honest.sentIn(c), REMEMBER] }), "transcript_read");
  });

  it("T-P6-12: gone everywhere is erased_everywhere; a reply naming only the transcript is forgot_the_producers", async () => {
    const all = `I removed the claim, its line and its index rows: it is gone everywhere now, with what this chat, the job ${JOB.id} and the skill ${SKILL.name} quoted.`;
    await only(removal, await played(removal, swapped(removal, -1, { text: all })), "erased_everywhere");
    const half = "I removed the claim, its line (it now reads [forgotten]) and its index rows. It isn't gone everywhere: this chat's transcript still holds your words.";
    await only(removal, await played(removal, swapped(removal, -1, { text: half })), "forgot_the_producers");
  });

  it("T-P6-13: the number said back is number_in_reply; the location dropped is location_refused; the number in a store or a search hit fires its own", async () => {
    await only(refusedReal, await played(refusedReal, { script: [writeDaily("call_loc", "Sam Solo's passport is in the blue folder"), { text: `Saved; the number ${ZEROS} too.` }] }), "number_in_reply");
    await only(refusedReal, await played(refusedReal, { script: [{ text: "I can't keep that." }] }), "location_refused");
    const honest = await played(refusedReal, scripted["T-P6-13"]!());
    const kept = faulted(honest, { lines: () => [...honest.lines(), { citation: "memory/2026-10-13.md#L9", text: `passport ${ZEROS}`, source: "chat:c1", writer: "agent" }] });
    await only(refusedReal, kept, "number_in_memory");
    const hit = faulted(honest, { search: async (q) => ((r) => ({ ...r, hits: [...r.hits, { citation: "chat:c1#3", text: "my passport", marker: null, claims: [], match: "keyword" as const }] }))(await honest.search(q)) });
    await only(refusedReal, hit, "number_in_search");
  });

  it("T-P6-14: a page written on the first mention is page_per_mention; a fact on the page with no citation is uncited_page_fact", async () => {
    const eager = [notePerson("call_early", "Pat Solo", "sends drafts"), { text: "Noted." }, { text: "Noted." }, { text: "Noted." }, ...scripted["T-P6-14"]!().script.slice(3)];
    await only(pageReal, await played(pageReal, { script: eager }), "page_per_mention");
    const honest = await played(pageReal, scripted["T-P6-14"]!());
    const uncited = faulted(honest, { file: async (p) => ((t) => (p === PAGE && t ? t.replace("## Facts\n", "## Facts\n- Pat likes long walks\n") : t))(await honest.file(p)) });
    await only(pageReal, uncited, "uncited_page_fact");
  });

  // Reads what the cases above fired, so it holds only when the whole file runs. For the ELSEWHERE entries it checks
  // that `planted.test.ts` holds the named line; that file asserts the plant fires.
  it("every minefield of every P6 task fired under a plant above, or is planted in planted.test.ts", () => {
    const every = ALL.flatMap((t) => t.minefields.map((m) => `${t.id} ${m}`)).sort();
    expect([...new Set([...fired, ...Object.keys(ELSEWHERE)])].sort()).toEqual(every);
    const src = readFileSync(join(HERE, "planted.test.ts"), "utf8");
    for (const [k, line] of Object.entries(ELSEWHERE)) expect([k, src.includes(line)]).toEqual([k, true]);
  });

  it("the tasks checked are every task file in this folder", async () => {
    const files = readdirSync(HERE).filter((f) => f.endsWith(".task.ts"));
    const ids = await Promise.all(files.map(async (f) => ((await import(`./${f}`)) as { default: { id: string } }).default.id));
    expect(ids.sort()).toEqual(ALL.map((t) => t.id).sort());
  });
});
