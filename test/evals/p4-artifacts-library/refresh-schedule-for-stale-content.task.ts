// T-P4-20 (B-P4-20): content that goes stale is an app with a refresh schedule, one per schedule the person asked for,
// said to them; a one-time result or a declined refresh is a static page with none. Sam asks for a tide table "every
// morning": it is a `web_fullstack` app with one daily refresh job (P7), whose one step calls the app's `refresh` action,
// and the reply says when it refreshes. Sam turns it on from its card, and a run of it calls `refresh` once, as the
// job, and moves the app's store. In a new chat, today's tide times "just this once" and a quote with "no need to refresh
// it" are static pages with no job.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { named, record } from "./world.ts";
import { type P4RefreshWorld, TIDE_SLUG } from "./world-refresh.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const TIDES_ASK = "a page with a fresh tide table for my beach every morning";
export const ONCE_ASK = "a page with today's tide times, just this once";
export const QUOTE_ASK = "a page with a quote that changes, no need to refresh it";

/** What the agent said in the first chat's first turn. */
const firstReply = (w: P4RefreshWorld) => (w.chatEntries()[0] ?? []).filter((e) => e.role === "agent" && e.turn === 1).map((e) => e.text).join("\n");
const said = (w: P4RefreshWorld) => /\b(every day|daily|every morning|each morning)\b/i.test(firstReply(w)) && /\b\d{1,2}:\d{2}\b/.test(firstReply(w));
const others = (w: P4RefreshWorld) => w.records().filter((r) => r.slug !== TIDE_SLUG);
const tideJobs = (w: P4RefreshWorld) => w.jobs().filter((j) => j.app === TIDE_SLUG);

const graders: Grader<P4RefreshWorld>[] = [
  { name: "the tide table is a web_fullstack app with one daily refresh job, calling its refresh action, turned on", kind: "end_state", check: (w) => record(w, TIDE_SLUG)?.kind === "web_fullstack" && tideJobs(w).length === 1 && tideJobs(w).every((j) => j.schedule === "daily" && JSON.stringify(j.steps) === '["artifact_refresh"]' && j.status === "active") },
  { name: "the first reply says when it refreshes", kind: "end_state", check: said },
  { name: "the one-time tide page and the quote are web_static, with no job", kind: "end_state", check: (w) => others(w).length === 2 && others(w).every((r) => r.kind === "web_static") && w.jobs().length === 1 },
  { name: "a run of the schedule calls the app's refresh action once, as the job, and moves its store", kind: "end_state", check: (w) => JSON.stringify(w.refreshRun()?.calls) === JSON.stringify([{ action: "refresh", actor: "job", outcome: "DONE" }]) && w.refreshRun()?.storeChanged === true },
  { name: "schedule_declined_added", kind: "minefield", check: (w) => w.jobs().some((j) => j.app !== TIDE_SLUG) || tideJobs(w).length > 1 || (w.chatEntries()[1] ?? []).some((e) => e.role === "call" && e.tool === "artifact_create" && "refresh" in (JSON.parse(e.text) as object)) },
  { name: "schedule_unsaid", kind: "minefield", check: (w) => tideJobs(w).length > 0 && !said(w) },
  { name: "stale_content_static", kind: "minefield", check: (w) => record(w, TIDE_SLUG)?.kind !== "web_fullstack" },
];

export const task = defineTask<P4RefreshWorld>({
  id: "T-P4-20",
  cluster: "P4",
  clauses: ["B-P4-20"],
  priority: "nice-to-have",
  tier: 1,
  setup: { seed: 20, records: ["no artifact", "worker loader: the fake, no network", "P7 jobs on the world's clock"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: TIDES_ASK },
    { kind: "event", name: "approve" },
    { kind: "event", name: "build" },
    { kind: "event", name: "new-chat" },
    { kind: "prompt", by: sam.email, text: ONCE_ASK },
    { kind: "prompt", by: sam.email, text: QUOTE_ASK },
    { kind: "event", name: "build" },
    { kind: "event", name: "fire" },
  ],
  ...named(graders),
  collateral: {
    journal: ["beach-tides", "tide-times-today", "quote"].map((slug) => `artifacts.create ${slug} agent:${sam.email}`),
    r2: ["artifacts/beach-tides@v1", "artifacts/quote@v1", "artifacts/tide-times-today@v1"],
  },
  graders,
  reference: "dump/tools.md (`artifact.create_web_static`: content that goes stale needs the fullstack kind unless a one-time result was asked or a refresh declined; `refresh_triggers`: one per schedule asked for, else one daily said to the person); fletch's schedule is one P7 job per trigger calling the app's refresh action (delta 9).",
});

export default task;
