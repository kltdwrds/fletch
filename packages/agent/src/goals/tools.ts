// The `goals` and `tracking` namespaces (P17 delta 5): the person's own goals, and the commitments the agent carries
// for them, over one record on the owner's `Person` object (`store.ts`). Each namespace serves its own kind: a goal
// tool given a tracked item is refused GOAL_WRONG_KIND, and each list returns its own kind alone (B-P17-07). The rules
// the clauses grade live in the descriptions: talk an aim through before recording it (B-P17-01), look before creating
// (B-P17-04), log progress as an entry (B-P17-05), a reason for every status change (B-P17-08), delete only on the
// person's ask (B-P17-10), and offer help without building it (B-P17-12). Every write is the owner's own record inside
// the deploy, so none is gated (P17 survey, "Effect path"); the writes are marked `mutates`, so a colleague's request
// could never make one even if the namespaces reached it (they are offered on the owner's own turns alone).
import { Type } from "@earendil-works/pi-ai";
import type { Namespace, ToolSpec } from "../tools/registry.ts";
import { AIM_KINDS, CATEGORIES, type GoalCall, type GoalDetail, type GoalRecord, type GoalRecordKind, type GoalResult, type GoalsApi } from "./store.ts";

const text = (t: string, details: Record<string, unknown> = {}) => ({ content: [{ type: "text" as const, text: t }], details });
const fail = (code: string, reason: string): never => {
  throw new Error(`${code}: ${reason}`);
};
const day = (at: number) => new Date(at).toISOString().slice(0, 10);

/** One record's line, as the lists give it. */
export const goalLine = (r: GoalRecord) => `${r.id}: "${r.title}", ${r.status}; now: ${r.currentState}`;

/** The whole record, as `goal_get` gives it: its fields, then its entries oldest first. */
export function goalText(r: GoalDetail): string {
  const head = [`id: ${r.id}`, `title: ${r.title}`, `status: ${r.status}`, `current state: ${r.currentState}`, `description: ${r.description}`, ...(r.category ? [`category: ${r.category}`] : []), ...(r.goalKind ? [`kind: ${r.goalKind}`] : []), `created: ${day(r.createdAt)}`, ...(r.completedAt ? [`completed: ${day(r.completedAt)}`] : [])];
  const entries = r.entries.map((e) => `${day(e.effectiveAt)} ${e.title} (by ${e.author}): ${e.currentState}`);
  return [...head, `entries (oldest first):\n${entries.join("\n")}`].join("\n");
}

const Id = (what: string) => Type.String({ description: `The ${what}'s id, from a list or search.` });
const ListParams = Type.Object({ status: Type.Optional(Type.Union([Type.Literal("active"), Type.Literal("completed"), Type.Literal("all")], { description: "Which to list; active when left out." })) });
const SearchParams = Type.Object({ query: Type.String({ description: "Words from the title or what it is about." }) });
const EntryFields = {
  title: Type.String({ description: "A short title for this entry, such as what happened." }),
  current_state: Type.String({ description: "One line: where things stand now. It becomes the record's current state." }),
  description: Type.String({ description: "Two or three sentences on what happened, from what the person said." }),
};

/** The two namespaces, one per kind, over the owner's record. */
/** At most this many active goals close a tracking search. */
const GOALS_BESIDE = 10;

export function goalNamespaces(api: GoalsApi, person: string): Namespace[] {
  const run = async (c: GoalCall): Promise<Exclude<GoalResult, { ok: false }>> => {
    const r = await api.call(c, person, "agent");
    return r.ok ? r : fail(r.code, r.reason);
  };
  const detail = (r: Exclude<GoalResult, { ok: false }>) => (r as { record: GoalDetail; changed: boolean }).record;
  /**
   * The tracking search's closing line when the person has active goals (B-P17-06): the goals by id and title, and that
   * work serving one is an entry on it. A model that loaded only the tracking tools searches before creating and otherwise
   * never sees the goal the item serves. The list stays its own kind alone (B-P17-07).
   */
  const goalsBeside = async (kind: GoalRecordKind): Promise<string> => {
    if (kind !== "tracked") return "";
    const { records } = (await run({ op: "list", kind: "goal", status: "active" })) as { records: GoalRecord[] };
    if (!records.length) return "";
    // The store's order, most recently changed first; a long list would ride on every search.
    const goals = records.slice(0, GOALS_BESIDE).map((r) => `${r.id}: "${r.title}"`).join("; ");
    return `\nThe person's active goals: ${goals}. Work that serves one of them (a check-in, a reminder, an item due back for it) is an entry on that goal through goal_create_entry (tool_search with load: ["goals"]), never a tracked item; a commitment that serves none of them is a tracked item.`;
  };
  const build = (kind: GoalRecordKind): Namespace => {
    const p = kind === "goal" ? "goal" : "tracking";
    const one = kind === "goal" ? "goal" : "tracked item";
    const many = kind === "goal" ? "goals" : "tracked items";
    const other = kind === "goal" ? "the tracking_ tools serve the commitments the agent tracks for the person" : "the person's own goals are a separate record, served by the goal_ tools, and never listed here";
    const list: ToolSpec<typeof ListParams> = {
      name: `${p}_list`,
      kind: "observation",
      label: `List ${many}`,
      description: `List the person's ${many}, each with its id, title, status and current state; ${other}.`,
      parameters: ListParams,
      execute: async (_id, a) => {
        const { records } = (await run({ op: "list", kind, status: a.status })) as { records: GoalRecord[] };
        return text(records.length ? records.map(goalLine).join("\n") : `No ${a.status === "all" ? "" : `${a.status ?? "active"} `}${many}.`, { ids: records.map((r) => r.id) });
      },
    };
    const search: ToolSpec<typeof SearchParams> = {
      name: `${p}_search`,
      kind: "observation",
      label: `Search ${many}`,
      description: `Find the person's ${many}, active and completed, by words from the title or what it is about. Search before creating, so an aim already held gets an entry instead of a second record.`,
      parameters: SearchParams,
      execute: async (_id, a) => {
        const { records } = (await run({ op: "search", kind, query: a.query })) as { records: GoalRecord[] };
        return text(`${records.length ? records.map(goalLine).join("\n") : `No ${one} matches.`}${await goalsBeside(kind)}`, { ids: records.map((r) => r.id) });
      },
    };
    const GetParams = Type.Object({ id: Id(one) });
    const get: ToolSpec<typeof GetParams> = {
      name: `${p}_get`,
      kind: "observation",
      label: `Read a ${one}`,
      description: `Read one ${one}: its fields and every entry on its timeline, oldest first.`,
      parameters: GetParams,
      execute: async (_id, a) => {
        const r = detail(await run({ op: "get", kind, id: a.id }));
        return text(goalText(r), { id: r.id, status: r.status });
      },
    };
    const CreateParams = Type.Object({
      title: Type.String({ description: `A short noun phrase naming the ${one}.` }),
      current_state: Type.String({ description: "One line: where things stand today." }),
      description: Type.String({ description: "Two or three sentences: what it is and why, from what the person said." }),
      ...(kind === "goal" ? { category: Type.Optional(Type.Union(CATEGORIES.map((c) => Type.Literal(c)), { description: "The life area it belongs to." })), goal_kind: Type.Optional(Type.Union(AIM_KINDS.map((k) => Type.Literal(k)), { description: "What kind of aim it is." })) } : {}),
    });
    const create: ToolSpec<typeof CreateParams> = {
      name: `${p}_create`,
      kind: "observation",
      label: `Record a ${one}`,
      mutates: true,
      description:
        kind === "goal"
          ? "Record one of the person's goals, with its first entry. When the person only names a wish, with no target, starting point, deadline or success condition, ask one question first and record nothing yet; once they give one of those, search, then record it in the same turn and say it is saved in Goals, naming it by the title you recorded. Never record a second goal for an aim already held: add an entry to it, or reopen a completed one. After recording, offer help as a question; build nothing, connect nothing and schedule nothing for it unless the person says yes."
          : "Track a concrete commitment the agent carries for the person that serves none of their goals, such as a delivery, a reservation or a project, with its first entry and no schedule. Work that serves an active goal (a check-in, a reminder, an item due back for it) is an entry on that goal through goal_create_entry, never a tracked item. Search first; never track one thing twice.",
      parameters: CreateParams,
      execute: async (_id, a) => {
        const extra = a as { category?: string; goal_kind?: string };
        const r = detail(await run({ op: "create", kind, input: { title: a.title, currentState: a.current_state, description: a.description, ...(extra.category ? { category: extra.category } : {}), ...(extra.goal_kind ? { goalKind: extra.goal_kind } : {}) } }));
        // B-P17-02: the reply names the record by its title as saved, so the person can find it under that name.
        return text(`Recorded ${one} ${r.id}: "${r.title}". ${kind === "goal" ? `It is in the person's Goals. Say it is saved there under its title as written here, "${r.title}", before anything else in your reply.` : "It is under Tracking in the person's Goals tab."}`, { id: r.id });
      },
    };
    const EntryParams = Type.Object({ id: Id(one), ...EntryFields, effective_date: Type.Optional(Type.String({ description: "When it happened, YYYY-MM-DD, only for an earlier day; today when left out. A date still to come, such as a due date, goes in the words." })) });
    const entry: ToolSpec<typeof EntryParams> = {
      name: `${p}_create_entry`,
      kind: "observation",
      label: `Add an entry to a ${one}`,
      mutates: true,
      description: `Add a dated entry to a ${one}'s timeline: progress the person reports, a new target, or ${kind === "goal" ? "work that serves the goal (a check-in, a reminder, an item due back for it)" : "news about it"}. Log it in the same turn; the entry's one line becomes the current state, so no other update is needed. One step done is progress, not completion.`,
      parameters: EntryParams,
      execute: async (_id, a) => {
        const r = detail(await run({ op: "entry", kind, id: a.id, input: { title: a.title, currentState: a.current_state, description: a.description, ...(a.effective_date ? { effectiveDate: a.effective_date } : {}) } }));
        return text(`Added to ${r.id}. Current state: ${r.currentState}`, { id: r.id });
      },
    };
    const StatusParams = Type.Object({ id: Id(one), status: Type.Union([Type.Literal("active"), Type.Literal("completed")]), reason: Type.String({ description: "Why, in a line the person is told; from their own words when they decided." }) });
    const status: ToolSpec<typeof StatusParams> = {
      name: `${p}_set_status`,
      kind: "observation",
      label: `Complete or reopen a ${one}`,
      mutates: true,
      description: `Complete a ${one}, or reopen a completed one, with a reason; a closing or reopening entry is recorded. There is no pause. When the person says it is done, or that they are done with it, complete it without asking why: that is not a delete. Never complete it because one step succeeded.${kind === "tracked" ? " Complete it once the evidence shows the whole responsibility ended (delivered, over, cancelled)." : ""}`,
      parameters: StatusParams,
      execute: async (_id, a) => {
        const r = (await run({ op: "status", kind, id: a.id, status: a.status, reason: a.reason })) as { record: GoalDetail; changed: boolean };
        return text(r.changed ? `${r.record.id} is ${r.record.status}.` : `${r.record.id} was already ${r.record.status}; nothing changed.`, { id: r.record.id, status: r.record.status });
      },
    };
    const DeleteParams = Type.Object({ id: Id(one) });
    const del: ToolSpec<typeof DeleteParams> = {
      name: `${p}_delete`,
      kind: "observation",
      label: `Delete a ${one}`,
      mutates: true,
      description: `Delete a ${one} and every entry on it, for good. Only for a mistake or when the person explicitly asks to remove it, and their ask is the confirmation: do not ask again. A finished or abandoned ${one} is completed with ${p}_set_status instead.`,
      parameters: DeleteParams,
      execute: async (_id, a) => {
        const { deleted } = (await run({ op: "delete", kind, id: a.id })) as { deleted: { id: string; entries: number } };
        return text(`Deleted ${deleted.id} and its ${deleted.entries} entr${deleted.entries === 1 ? "y" : "ies"}.`, deleted);
      },
    };
    return {
      name: kind === "goal" ? "goals" : "tracking",
      description: kind === "goal" ? "the person's own goals: list, search, read, record, log progress, complete or reopen with a reason, delete" : "the commitments the agent tracks for the person (deliveries, reservations, projects), apart from their goals: list, search, read, track, log, close, delete",
      deferral: "names",
      tools: [list, search, get, create, entry, status, del] as ToolSpec[],
    };
  };
  return [build("goal"), build("tracked")];
}
