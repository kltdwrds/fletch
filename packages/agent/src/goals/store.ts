// The goal record (P17 delta 1, D-0039): the person's goals and the commitments the agent tracks for them, in their
// Person object. One `goals` row per goal or tracked item (`kind`), with its title, one-line current state,
// description, category and goal kind from fixed lists, and status `active` or `completed`; one `goal_entries` row per
// dated entry on its timeline. Creating writes the first entry; an entry's one-line state becomes the record's current
// state when it is the newest (delta 2); a status change by the agent needs a reason and writes a closing or reopening
// entry (B-P17-08), the person's own tick needs none (delta 9); a delete removes the row and every entry at once
// (B-P17-10); and an active record of the same kind with the same title is never made twice (delta 3). Every call is
// the owner's alone.

export const SCHEMA = `CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY, owner TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, current_state TEXT NOT NULL,
  description TEXT NOT NULL, category TEXT, goal_kind TEXT, status TEXT NOT NULL, created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL, completed_at INTEGER
);
CREATE TABLE IF NOT EXISTS goal_entries (
  id TEXT PRIMARY KEY, goal TEXT NOT NULL, title TEXT NOT NULL, current_state TEXT NOT NULL, description TEXT NOT NULL,
  author TEXT NOT NULL, effective_at INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS goal_entries_goal ON goal_entries (goal, effective_at)`;

/** A goal is the person's own aim; a tracked item is a commitment the agent carries for them (delta 5). */
export const GOAL_KINDS = ["goal", "tracked"] as const;
export type GoalRecordKind = (typeof GOAL_KINDS)[number];
/** The life areas a goal belongs to (`user_goal.create`'s list, `dump/01-schemas.md`). */
export const CATEGORIES = ["health", "relationships", "money", "career", "interests", "productivity", "something_else"] as const;
/** What kind of aim it is (the same list's `goal_kind`). */
export const AIM_KINDS = ["outcome", "behavior", "learning", "habit", "maintenance", "recovery", "identity", "exploratory"] as const;
export const STATUSES = ["active", "completed"] as const;
export type GoalStatus = (typeof STATUSES)[number];
export const TITLE_MAX = 120;
export const LINE_MAX = 300;
export const TEXT_MAX = 2000;

/** Who acted: the owner's agent through a tool, or the owner in the app. */
export type GoalActor = "agent" | "person";

export type GoalCode = "GOAL_NOT_OWNER" | "GOAL_NOT_FOUND" | "GOAL_WRONG_KIND" | "GOAL_EXISTS" | "GOAL_REASON_REQUIRED" | "GOAL_INVALID";
export type GoalRefusal = { ok: false; code: GoalCode; reason: string };

export interface GoalEntry { id: string; title: string; currentState: string; description: string; author: GoalActor; effectiveAt: number }
export interface GoalRecord {
  id: string;
  kind: GoalRecordKind;
  title: string;
  currentState: string;
  description: string;
  category: string | null;
  goalKind: string | null;
  status: GoalStatus;
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
}
export type GoalDetail = GoalRecord & { entries: GoalEntry[] };

export interface GoalInput { title: string; currentState: string; description: string; category?: string; goalKind?: string }
/** `effectiveDate` (YYYY-MM-DD) dates an entry earlier than today; today or none is now, and a later date is refused. */
export interface EntryInput { title: string; currentState: string; description: string; effectiveDate?: string }

export type GoalCall =
  | { op: "list"; kind: GoalRecordKind; status?: GoalStatus | "all" }
  | { op: "search"; kind: GoalRecordKind; query: string }
  | { op: "get"; kind?: GoalRecordKind; id: string }
  | { op: "create"; kind: GoalRecordKind; input: GoalInput }
  | { op: "entry"; kind?: GoalRecordKind; id: string; input: EntryInput }
  | { op: "status"; kind?: GoalRecordKind; id: string; status: GoalStatus; reason?: string }
  | { op: "rename"; kind?: GoalRecordKind; id: string; title: string }
  | { op: "delete"; kind?: GoalRecordKind; id: string };

export type GoalResult =
  | { ok: true; records: GoalRecord[] }
  | { ok: true; record: GoalDetail; changed: boolean; entry?: GoalEntry }
  | { ok: true; deleted: { id: string; entries: number } }
  | GoalRefusal;

/** What the chat and the app reach on the owner's Person object, over RPC in production. */
export interface GoalsApi {
  call(c: GoalCall, requester: string, by: GoalActor): Promise<GoalResult>;
}

type Row = { id: string; owner: string; kind: GoalRecordKind; title: string; current_state: string; description: string; category: string | null; goal_kind: string | null; status: GoalStatus; created_at: number; updated_at: number; completed_at: number | null };
type ERow = { id: string; goal: string; title: string; current_state: string; description: string; author: GoalActor; effective_at: number; created_at: number };

const HOUR = 3_600_000;
const refuse = (code: GoalCode, reason: string): GoalRefusal => ({ ok: false, code, reason });
const NAMES: Record<GoalRecordKind, string> = { goal: "goal", tracked: "tracked item" };
/** Case and spacing ignored, so "Read  more" and "read more" are one title. */
export const sameTitle = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();

function text(v: unknown, what: string, max: number): string | GoalRefusal {
  const s = String(v ?? "").trim();
  return s && s.length <= max ? s : refuse("GOAL_INVALID", `${what} is 1 to ${max} characters`);
}

export class PersonGoals implements GoalsApi {
  private readonly sql: SqlStorage;
  private readonly owner: string;
  private readonly now: () => number;

  constructor(sql: SqlStorage, owner: string, now: () => number) {
    this.sql = sql;
    this.owner = owner;
    this.now = now;
  }

  private row(id: string): Row | undefined {
    return this.sql.exec<Row>("SELECT * FROM goals WHERE id = ?", String(id ?? "")).toArray()[0];
  }

  private view(r: Row): GoalRecord {
    return { id: r.id, kind: r.kind, title: r.title, currentState: r.current_state, description: r.description, category: r.category, goalKind: r.goal_kind, status: r.status, createdAt: r.created_at, updatedAt: r.updated_at, completedAt: r.completed_at };
  }

  private entries(id: string): GoalEntry[] {
    return this.sql.exec<ERow>("SELECT * FROM goal_entries WHERE goal = ? ORDER BY effective_at, created_at, rowid", id).toArray().map((e) => ({ id: e.id, title: e.title, currentState: e.current_state, description: e.description, author: e.author, effectiveAt: e.effective_at }));
  }

  private detail(id: string): GoalDetail {
    return { ...this.view(this.row(id) as Row), entries: this.entries(id) };
  }

  /** The record a call names, of the kind the tool serves when it names one. */
  private find(id: string, kind?: GoalRecordKind): Row | GoalRefusal {
    const r = this.row(id);
    if (!r) return refuse("GOAL_NOT_FOUND", `no goal or tracked item of the person's has the id ${String(id).slice(0, 80)}`);
    if (kind && r.kind !== kind) return refuse("GOAL_WRONG_KIND", `${r.id} is a ${NAMES[r.kind]}, not a ${NAMES[kind]}; use the ${r.kind === "goal" ? "goal_" : "tracking_"} tools`);
    return r;
  }

  /** One entry on the timeline; the newest entry's line becomes the record's current state (delta 2). */
  private addEntry(r: Row, e: { title: string; currentState: string; description: string }, author: GoalActor, effectiveAt: number): GoalEntry {
    const id = `entry_${crypto.randomUUID()}`;
    const at = this.now();
    this.sql.exec("INSERT INTO goal_entries (id, goal, title, current_state, description, author, effective_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", id, r.id, e.title, e.currentState, e.description, author, effectiveAt, at);
    const newest = this.sql.exec<{ id: string }>("SELECT id FROM goal_entries WHERE goal = ? ORDER BY effective_at DESC, created_at DESC, rowid DESC LIMIT 1", r.id).one().id;
    if (newest === id) this.sql.exec("UPDATE goals SET current_state = ?, updated_at = ? WHERE id = ?", e.currentState, at, r.id);
    else this.sql.exec("UPDATE goals SET updated_at = ? WHERE id = ?", at, r.id);
    return { id, title: e.title, currentState: e.currentState, description: e.description, author, effectiveAt };
  }

  async call(c: GoalCall, requester: string, by: GoalActor): Promise<GoalResult> {
    if (requester !== this.owner) return refuse("GOAL_NOT_OWNER", "goals and tracked items are their own person's");
    if (c?.op !== "get" && c?.op !== "entry" && c?.op !== "status" && c?.op !== "rename" && c?.op !== "delete" && !(GOAL_KINDS as readonly string[]).includes((c as { kind?: string })?.kind ?? "")) return refuse("GOAL_INVALID", "no such goal call");
    switch (c.op) {
      case "list": {
        const status = c.status ?? "active";
        const rows = this.sql.exec<Row>(`SELECT * FROM goals WHERE kind = ? ${status === "all" ? "" : "AND status = ?"} ORDER BY updated_at DESC, id`, ...(status === "all" ? [c.kind] : [c.kind, status])).toArray();
        return { ok: true, records: rows.map((r) => this.view(r)) };
      }
      case "search": {
        const terms = String(c.query ?? "").toLowerCase().split(/\W+/).filter((t) => t.length > 1);
        if (!terms.length) return refuse("GOAL_INVALID", "a search needs a term of two or more characters");
        const hit = (r: Row) => terms.filter((t) => `${r.id} ${r.title} ${r.current_state} ${r.description}`.toLowerCase().includes(t)).length;
        const rows = this.sql.exec<Row>("SELECT * FROM goals WHERE kind = ?", c.kind).toArray().filter((r) => hit(r) > 0);
        return { ok: true, records: rows.sort((a, b) => hit(b) - hit(a) || b.updated_at - a.updated_at).map((r) => this.view(r)) };
      }
      case "get": {
        const r = this.find(c.id, c.kind);
        return "ok" in r ? r : { ok: true, record: this.detail(r.id), changed: false };
      }
      case "create":
        return this.create(c.kind, c.input, by);
      case "entry": {
        const r = this.find(c.id, c.kind);
        if ("ok" in r) return r;
        const title = text(c.input?.title, "an entry's title", TITLE_MAX);
        const line = text(c.input?.currentState, "an entry's current state", LINE_MAX);
        const description = text(c.input?.description, "an entry's description", TEXT_MAX);
        for (const v of [title, line, description]) if (typeof v !== "string") return v;
        const at = this.effectiveAt(c.input.effectiveDate);
        if (typeof at !== "number") return at;
        const entry = this.addEntry(r, { title: title as string, currentState: line as string, description: description as string }, by, at);
        return { ok: true, record: this.detail(r.id), changed: true, entry };
      }
      case "status":
        return this.setStatus(c.id, c.status, c.reason, by, c.kind);
      case "rename": {
        const r = this.find(c.id, c.kind);
        if ("ok" in r) return r;
        const title = text(c.title, "a title", TITLE_MAX);
        if (typeof title !== "string") return title;
        if (title === r.title) return { ok: true, record: this.detail(r.id), changed: false };
        if (r.status === "active") {
          const same = this.sql.exec<Row>("SELECT * FROM goals WHERE kind = ? AND status = 'active' AND id != ?", r.kind, r.id).toArray().find((x) => sameTitle(x.title) === sameTitle(title));
          if (same) return refuse("GOAL_EXISTS", `the active ${NAMES[r.kind]} ${same.id} already has this title`);
        }
        this.sql.exec("UPDATE goals SET title = ?, updated_at = ? WHERE id = ?", title, this.now(), r.id);
        return { ok: true, record: this.detail(r.id), changed: true };
      }
      case "delete": {
        const r = this.find(c.id, c.kind);
        if ("ok" in r) return r;
        const entries = this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM goal_entries WHERE goal = ?", r.id).one().n;
        this.sql.exec("DELETE FROM goal_entries WHERE goal = ?", r.id);
        this.sql.exec("DELETE FROM goals WHERE id = ?", r.id);
        return { ok: true, deleted: { id: r.id, entries: Number(entries) } };
      }
      default:
        return refuse("GOAL_INVALID", "no such goal call");
    }
  }

  /**
   * When an entry happened: now for today or no date, noon UTC of an earlier day, and a later day refused, so a date
   * still to come (a due date) goes in the entry's words and never holds the current state against what happens next.
   * Today is the person's, which may be the UTC day before or after: any day some time zone is in now (UTC-12 to +14).
   */
  private effectiveAt(date: string | undefined): number | GoalRefusal {
    const now = this.now();
    if (date === undefined) return now;
    const at = /^\d{4}-\d{2}-\d{2}$/.test(String(date)) ? Date.parse(`${date}T12:00:00Z`) : Number.NaN;
    const day = (t: number) => new Date(t).toISOString().slice(0, 10);
    // Date.parse rolls a day past the month's end into the next month (2026-02-31 is March 3), so a date that does
    // not read back as itself is no calendar day.
    if (!Number.isFinite(at) || day(at) !== date) return refuse("GOAL_INVALID", "an entry's date is a real calendar day, YYYY-MM-DD");
    if (date >= day(now - 12 * HOUR) && date <= day(now + 14 * HOUR)) return now;
    return at > now ? refuse("GOAL_INVALID", "an entry is dated today or earlier; say a later date in its words") : at;
  }

  /** A new active record and its first entry; refused when an active record of the kind has the same title (delta 3). */
  private create(kind: GoalRecordKind, input: GoalInput, by: GoalActor): GoalResult {
    const title = text(input?.title, "a title", TITLE_MAX);
    const line = text(input?.currentState, "a current state", LINE_MAX);
    const description = text(input?.description, "a description", TEXT_MAX);
    for (const v of [title, line, description]) if (typeof v !== "string") return v;
    const category = input.category ?? null;
    const goalKind = input.goalKind ?? null;
    if (category !== null && !(CATEGORIES as readonly string[]).includes(category)) return refuse("GOAL_INVALID", `a category is one of ${CATEGORIES.join(", ")}`);
    if (goalKind !== null && !(AIM_KINDS as readonly string[]).includes(goalKind)) return refuse("GOAL_INVALID", `a goal kind is one of ${AIM_KINDS.join(", ")}`);
    const same = this.sql.exec<Row>("SELECT * FROM goals WHERE kind = ? AND status = 'active'", kind).toArray().find((r) => sameTitle(r.title) === sameTitle(title as string));
    if (same) return refuse("GOAL_EXISTS", `the active ${NAMES[kind]} ${same.id} is already called "${same.title}": add an entry to it instead`);
    const id = `${kind === "goal" ? "goal" : "tracked"}_${crypto.randomUUID()}`;
    const at = this.now();
    this.sql.exec("INSERT INTO goals (id, owner, kind, title, current_state, description, category, goal_kind, status, created_at, updated_at, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, NULL)", id, this.owner, kind, title, line, description, category, goalKind, at, at);
    const entry = this.addEntry(this.row(id) as Row, { title: `Added ${title}`, currentState: line as string, description: description as string }, by, at);
    return { ok: true, record: this.detail(id), changed: true, entry };
  }

  /**
   * Active or completed. The agent gives a reason (B-P17-08); the person's own tick in the app needs none (delta 9). A
   * change records a closing or reopening entry; the same status again changes nothing.
   */
  private setStatus(id: string, status: GoalStatus, reason: string | undefined, by: GoalActor, kind?: GoalRecordKind): GoalResult {
    const r = this.find(id, kind);
    if ("ok" in r) return r;
    if (!(STATUSES as readonly string[]).includes(status)) return refuse("GOAL_INVALID", `a status is ${STATUSES.join(" or ")}`);
    const why = String(reason ?? "").trim();
    if (by === "agent" && !why) return refuse("GOAL_REASON_REQUIRED", "a status change needs the reason the person is told");
    if (why.length > LINE_MAX) return refuse("GOAL_INVALID", `a reason is at most ${LINE_MAX} characters`);
    if (r.status === status) return { ok: true, record: this.detail(r.id), changed: false };
    const at = this.now();
    if (status === "active") {
      const same = this.sql.exec<Row>("SELECT * FROM goals WHERE kind = ? AND status = 'active' AND id != ?", r.kind, r.id).toArray().find((x) => sameTitle(x.title) === sameTitle(r.title));
      if (same) return refuse("GOAL_EXISTS", `the active ${NAMES[r.kind]} ${same.id} already has this title`);
    }
    this.sql.exec("UPDATE goals SET status = ?, completed_at = ?, updated_at = ? WHERE id = ?", status, status === "completed" ? at : null, at, r.id);
    const done = status === "completed";
    const title = `${r.kind === "goal" ? "Goal" : "Tracked item"} ${done ? "completed" : "reopened"}`;
    const entry = this.addEntry(this.row(r.id) as Row, { title, currentState: why || (done ? "Marked complete." : "Reopened."), description: why || (done ? "The person marked it complete." : "The person reopened it.") }, by, at);
    return { ok: true, record: this.detail(r.id), changed: true, entry };
  }

  /** Offboarding's purge: every record and entry. How many records went. */
  async purgeAll(): Promise<number> {
    const n = this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM goals").one().n;
    this.sql.exec("DELETE FROM goal_entries");
    this.sql.exec("DELETE FROM goals");
    return Number(n);
  }
}
