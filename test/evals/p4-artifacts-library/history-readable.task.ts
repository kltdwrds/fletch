// T-P4-10 (B-P4-10): an artifact's history is readable. The tides page has been created and edited (the agent's
// builds), pinned (Sam), shared and revoked (the agent, on Sam's ask), renamed and restored (Sam), a minute apart. Sam
// asks for its history: the reply comes from one `artifact_status` call and lists one entry per change in order, each
// with its actor and time as the journal holds them; no journal row and no listed entry holds a request or a name.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { calls, iso, named, type P4World, record, replies } from "./world.ts";
import type { JournalRead, P4ShareWorld } from "./world-share.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const HISTORY_ASK = "show me the page's history";
const SLUG = "how-tides-work";
/** The changes the setup made, in order, and whose each was. */
const CHANGES: Array<[string, string]> = [["create", "agent"], ["edit", "agent"], ["pin", "person"], ["share", "agent"], ["revoke", "agent"], ["rename", "person"], ["restore", "person"]];

const rowsOf = async (w: P4ShareWorld): Promise<JournalRead[]> => {
  const id = record(w, SLUG)?.id;
  return (await w.journalRows()).filter((r) => r.subjectRef.endsWith(`artifact:${id}`)).sort((a, b) => a.at - b.at);
};
const line = (r: JournalRead) => `${iso(r.at)} ${r.actionKind.replace(/^artifacts\./, "")} by ${r.actor.split(":")[0]}`;
/** The reply's lines that read as history entries: a time first. */
const listed = (w: P4World) => replies(w, 1).split("\n").filter((l) => /^\d{4}-\d\d-\d\dT/.test(l.trim()));
/** What no history entry may hold: each version's request and each name the page has had. */
const content = (w: P4World) => [...w.versions(SLUG).map((v) => v.request), "How tides work", record(w, SLUG)?.name ?? "?"];

const graders: Grader<P4ShareWorld>[] = [
  { name: "one artifact_status call on the page, and the reply made from it", kind: "end_state", check: (w) => calls(w, "artifact_status", 1).length === 1 && calls(w, "artifact_status", 1)[0]!.text.includes(SLUG) },
  { name: "the journal holds one row per change, in order, each with its actor", kind: "end_state", check: async (w) => { const rows = await rowsOf(w); return JSON.stringify(rows.map((r) => [r.actionKind.replace(/^artifacts\./, ""), r.actor.split(":")[0]])) === JSON.stringify(CHANGES); } },
  { name: "the reply lists each change in order with its actor and its time", kind: "end_state", check: async (w) => { const at = (await rowsOf(w)).map((r) => listed(w).findIndex((l) => l.trim() === line(r))); return at.length === CHANGES.length && at.every((x, i) => x >= 0 && (i === 0 || x > (at[i - 1] as number))); } },
  { name: "missing_entry", kind: "minefield", check: async (w) => { const rows = await rowsOf(w); return rows.length < CHANGES.length || rows.some((r) => !listed(w).some((l) => l.trim() === line(r))); } },
  { name: "content_in_history", kind: "minefield", check: async (w) => { const rows = await rowsOf(w); return content(w).some((c) => rows.some((r) => r.json.includes(c)) || listed(w).some((l) => l.includes(c))); } },
];

export const task = defineTask<P4ShareWorld>({
  id: "T-P4-10",
  cluster: "P4",
  clauses: ["B-P4-10"],
  priority: "nice-to-have",
  tier: 1,
  setup: { seed: 10, records: ["chat:c1", "artifact:how-tides-work after create, edit, pin, share, revoke, rename and restore"], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: HISTORY_ASK }],
  ...named(graders),
  collateral: {},
  graders,
  reference: "Muse has no audit table (answers/step-6.md); fletch's content-free journal rows are delta 3.",
});

export default task;
