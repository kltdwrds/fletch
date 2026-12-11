// The feed and ideas record (P20 delta 1, D-0041): the person's one brief, the units the editions loop writes for them,
// and the ideas the ideas loop proposes, in their Person object. A real change to the brief, Generate or the agent's ask
// starts one build, and a build in flight starts no second (B-P20-02); Love is the person's toggle (B-P20-05); a unit
// is deleted for good (B-P20-07). An idea carries three ratings and an expiry; the tab ranks the current ideas by
// their mean rating times their category's weight from the person's picks and dismissals (delta 4); a pick or a
// dismissal takes the card off the tab (B-P20-12, B-P20-13); the agent cannot dismiss one. Sharing an idea would reach
// people outside the deploy, so it is refused by name (delta 9). Every call is the owner's alone, and nothing here
// leaves the deploy (delta 8).

export const SCHEMA = `CREATE TABLE IF NOT EXISTS feed_state (
  id INTEGER PRIMARY KEY CHECK (id = 1), brief TEXT NOT NULL, is_default INTEGER NOT NULL, building_since INTEGER,
  build_instruction TEXT, builds INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS feed_units (
  id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, kicker TEXT NOT NULL, category TEXT NOT NULL,
  body TEXT NOT NULL, reason TEXT, edition_day TEXT NOT NULL, origin TEXT NOT NULL, loved INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ideas (
  id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, summary TEXT NOT NULL, how TEXT NOT NULL,
  category TEXT NOT NULL, relevance INTEGER NOT NULL, novelty INTEGER NOT NULL, feasibility INTEGER NOT NULL,
  status TEXT NOT NULL, refreshed_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS idea_events (
  id TEXT PRIMARY KEY, idea TEXT NOT NULL, category TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL
)`;

export const DEFAULT_BRIEF = "A short daily read on what I care about: news in my field, my interests and the things I am working towards.";
export const BRIEF_MAX = 4000;
export const TITLE_MAX = 160;
export const BODY_MAX = 4000;
/** A build marker older than this is a build that died without ending; the next ask starts afresh. */
export const BUILD_STALE_MS = 30 * 60_000;
/** An idea lives fourteen days from its refresh, so a card from a refresh fourteen days older than the newest is past it too (delta 4). */
export const IDEA_LIFE_MS = 14 * 86_400_000;
/** How many of the best ideas the tab features (delta 4). */
export const FEATURED = 4;
export const MORE_IDEAS = "More ideas";

export type FeedActor = "agent" | "person";
export type FeedCode = "FEED_NOT_OWNER" | "FEED_NOT_FOUND" | "FEED_INVALID" | "FEED_PERSON_ONLY" | "HOST_IDEA_SHARE_UNAVAILABLE";
export type FeedRefusal = { ok: false; code: FeedCode; reason: string };

export interface FeedUnit { id: string; title: string; kicker: string; category: string; body: string; reason: string | null; editionDay: string; origin: string; loved: boolean; createdAt: number }
export interface Idea { id: string; title: string; summary: string; how: string; category: string; ratings: [number, number, number]; score: number; status: string; refreshedAt: number; expiresAt: number }
export interface IdeasTab { featured: Idea[]; sections: Array<{ category: string; ideas: Idea[] }> }
/** What a call did to the build: started one, found one running, left the feed as it was, found the editions loop switched off (delta 10), or found its daily budget spent. */
export type BuildWord = "started" | "running" | "none" | "off" | "spent";

export type FeedCall =
  | { op: "brief" }
  | { op: "brief-set"; text: string }
  | { op: "generate"; instruction?: string }
  | { op: "units" }
  | { op: "unit"; id: string }
  | { op: "unit-update"; id: string; title?: string; kicker?: string; category?: string; body?: string }
  | { op: "unit-delete"; id: string }
  | { op: "love"; id: string }
  | { op: "ideas" }
  | { op: "idea"; id: string }
  | { op: "idea-pick"; id: string }
  | { op: "idea-dismiss"; id: string }
  | { op: "idea-share"; id: string };

export type FeedResult =
  | { ok: true; brief: string; isDefault: boolean; building: boolean; changed?: boolean; build?: BuildWord }
  | { ok: true; build: BuildWord }
  | { ok: true; units: FeedUnit[] }
  | { ok: true; unit: FeedUnit; changed?: boolean }
  | { ok: true; deleted: string }
  | { ok: true; tab: IdeasTab }
  | { ok: true; idea: Idea; changed?: boolean }
  | FeedRefusal;

/** What the chat and the app reach on the owner's Person object, over RPC in production. */
export interface FeedApi {
  call(c: FeedCall, requester: string, by: FeedActor): Promise<FeedResult>;
}

/** A unit the editions loop proposed, before the store checks it. */
export interface UnitDraft { title?: unknown; kicker?: unknown; category?: unknown; body?: unknown; reason?: unknown }
/** An idea the ideas loop proposed, before the store checks it. */
export interface IdeaDraft { title?: unknown; summary?: unknown; how_it_works?: unknown; category?: unknown; relevance?: unknown; novelty?: unknown; feasibility?: unknown }
export type Dropped = { code: string; title: string };

type URow = { id: string; title: string; kicker: string; category: string; body: string; reason: string | null; edition_day: string; origin: string; loved: number; created_at: number };
type IRow = { id: string; title: string; summary: string; how: string; category: string; relevance: number; novelty: number; feasibility: number; status: string; refreshed_at: number; expires_at: number };

const refuse = (code: FeedCode, reason: string): FeedRefusal => ({ ok: false, code, reason });
/** Case and spacing ignored, so two wordings of one title are one idea. */
export const sameTitle = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();
/** A link in a unit's text: fletch's editions do no research, so a link would be invented (delta 3). */
export const LINK = /\bhttps?:\/\/|\bwww\.[a-z0-9-]+\.[a-z]/i;
const str = (v: unknown, max: number) => {
  const s = typeof v === "string" ? v.trim() : "";
  return s && s.length <= max ? s : null;
};
const rating = (v: unknown) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5 ? (v as number) : null);

export class PersonFeed implements FeedApi {
  private readonly sql: SqlStorage;
  readonly owner: string;
  private readonly now: () => number;
  /** Whether the editions loop may run: its flag in Settings (delta 10). */
  private readonly canBuild: () => boolean;

  constructor(sql: SqlStorage, owner: string, now: () => number, canBuild: () => boolean = () => true) {
    this.sql = sql;
    this.owner = owner;
    this.now = now;
    this.canBuild = canBuild;
  }

  private state(): { brief: string; is_default: number; building_since: number | null; build_instruction: string | null; builds: number } {
    const row = this.sql.exec<{ brief: string; is_default: number; building_since: number | null; build_instruction: string | null; builds: number }>("SELECT * FROM feed_state WHERE id = 1").toArray()[0];
    if (row) return row;
    this.sql.exec("INSERT INTO feed_state (id, brief, is_default, building_since, build_instruction, builds, updated_at) VALUES (1, ?, 1, NULL, NULL, 0, ?)", DEFAULT_BRIEF, this.now());
    return { brief: DEFAULT_BRIEF, is_default: 1, building_since: null, build_instruction: null, builds: 0 };
  }

  /** A build in flight that has not gone stale. */
  building(): boolean {
    const s = this.state().building_since;
    return s !== null && this.now() - s < BUILD_STALE_MS;
  }

  /**
   * Marks one build started, unless the loop is off, one runs (B-P20-02) or the loop's budget for the day is spent (the
   * run would stop before its call, LOOP_BUDGET_EXHAUSTED); the Person runs the editions loop on `started`.
   */
  private startBuild(instruction: string | null, spent: boolean): BuildWord {
    if (!this.canBuild()) return "off";
    if (this.building()) return "running";
    if (spent) return "spent";
    this.sql.exec("UPDATE feed_state SET building_since = ?, build_instruction = ?, builds = builds + 1 WHERE id = 1", this.now(), instruction);
    return "started";
  }

  /** The build the editions loop is to run: its marker and instruction, or none for a whole edition. */
  pendingBuild(): { since: number; instruction: string | null } | null {
    const s = this.state();
    return s.building_since === null ? null : { since: s.building_since, instruction: s.build_instruction };
  }

  /** Marks a cron edition in flight, so an ask during it answers `running` (B-P20-02); not counted as a build started. */
  markCronBuild(): number {
    this.state();
    const since = this.now();
    this.sql.exec("UPDATE feed_state SET building_since = ?, build_instruction = NULL WHERE id = 1", since);
    return since;
  }

  /** Ends the marker this run set, whatever its outcome, so the next ask can start one; a later ask's marker stays. */
  endBuild(since: number): void {
    this.sql.exec("UPDATE feed_state SET building_since = NULL, build_instruction = NULL WHERE id = 1 AND building_since = ?", since);
  }

  /** How many builds the brief, Generate and the agent have started, ever: the count a test reads. */
  buildsStarted(): number {
    return Number(this.state().builds);
  }

  private unit(r: URow): FeedUnit {
    return { id: r.id, title: r.title, kicker: r.kicker, category: r.category, body: r.body, reason: r.reason, editionDay: r.edition_day, origin: r.origin, loved: r.loved === 1, createdAt: r.created_at };
  }

  private unitRow(id: string): URow | undefined {
    return this.sql.exec<URow>("SELECT * FROM feed_units WHERE id = ?", String(id ?? "")).toArray()[0];
  }

  /** The units newest first, the order the Feed draws them. */
  units(): FeedUnit[] {
    return this.sql.exec<URow>("SELECT * FROM feed_units ORDER BY created_at DESC, rowid DESC").toArray().map((r) => this.unit(r));
  }

  private idea(r: IRow, weights: Map<string, number>): Idea {
    const mean = (r.relevance + r.novelty + r.feasibility) / 3;
    return { id: r.id, title: r.title, summary: r.summary, how: r.how, category: r.category, ratings: [r.relevance, r.novelty, r.feasibility], score: Math.round(mean * (weights.get(r.category) ?? 1) * 1000) / 1000, status: r.status, refreshedAt: r.refreshed_at, expiresAt: r.expires_at };
  }

  /** Each category's weight from the person's picks and dismissals: 1, plus a quarter per pick, less a quarter per dismissal, within 0.25 and 2 (delta 4). */
  weights(): Map<string, number> {
    const rows = this.sql.exec<{ category: string; kind: string; n: number }>("SELECT category, kind, COUNT(*) AS n FROM idea_events GROUP BY category, kind").toArray();
    const w = new Map<string, number>();
    for (const r of rows) w.set(r.category, (w.get(r.category) ?? 1) + (r.kind === "pick" ? 0.25 : -0.25) * Number(r.n));
    for (const [k, v] of w) w.set(k, Math.min(2, Math.max(0.25, v)));
    return w;
  }

  /** The current ideas, best first. */
  currentIdeas(): Idea[] {
    const w = this.weights();
    // Past its expiry a card is never drawn, even before a run retires it (delta 4); equal scores keep the order written.
    return this.sql.exec<IRow>("SELECT * FROM ideas WHERE status = 'current' AND expires_at > ? ORDER BY created_at, rowid", this.now()).toArray().map((r) => this.idea(r, w)).sort((a, b) => b.score - a.score);
  }

  /** The tab: the best four featured, then each category by its best card, a category of one card joining More ideas last (B-P20-09). */
  tab(): IdeasTab {
    const all = this.currentIdeas();
    const featured = all.slice(0, FEATURED);
    const by = new Map<string, Idea[]>();
    for (const i of all.slice(FEATURED)) by.set(i.category, [...(by.get(i.category) ?? []), i]);
    const sections: IdeasTab["sections"] = [];
    const more: Idea[] = [];
    for (const [category, ideas] of by) {
      if (ideas.length > 1 && category !== MORE_IDEAS) sections.push({ category, ideas });
      else more.push(...ideas);
    }
    if (more.length) sections.push({ category: MORE_IDEAS, ideas: more.sort((a, b) => b.score - a.score) });
    return { featured, sections };
  }

  private ideaRow(id: string): IRow | undefined {
    return this.sql.exec<IRow>("SELECT * FROM ideas WHERE id = ?", String(id ?? "")).toArray()[0];
  }

  /** `spent`: the editions loop's daily budget is used up, as the caller read it from the Ledger (`wiring.ts`). */
  async call(c: FeedCall, requester: string, by: FeedActor, o: { spent?: boolean } = {}): Promise<FeedResult> {
    if (requester !== this.owner) return refuse("FEED_NOT_OWNER", "a feed and its ideas are their own person's");
    switch (c?.op) {
      case "brief": {
        const s = this.state();
        return { ok: true, brief: s.brief, isDefault: s.is_default === 1, building: this.building() };
      }
      case "brief-set": {
        const text = str(c.text, BRIEF_MAX);
        if (!text) return refuse("FEED_INVALID", `a brief is 1 to ${BRIEF_MAX} characters of plain text`);
        const s = this.state();
        if (text === s.brief) return { ok: true, brief: s.brief, isDefault: s.is_default === 1, building: this.building(), changed: false, build: "none" };
        this.sql.exec("UPDATE feed_state SET brief = ?, is_default = 0, updated_at = ? WHERE id = 1", text, this.now());
        const build = this.startBuild(null, !!o.spent);
        return { ok: true, brief: text, isDefault: false, building: build === "started" || build === "running", changed: true, build };
      }
      case "generate": {
        const instruction = c.instruction === undefined ? null : str(c.instruction, BODY_MAX);
        if (c.instruction !== undefined && !instruction) return refuse("FEED_INVALID", `an instruction is 1 to ${BODY_MAX} characters`);
        this.state();
        return { ok: true, build: this.startBuild(instruction, !!o.spent) };
      }
      case "units":
        return { ok: true, units: this.units() };
      case "unit": {
        const r = this.unitRow(c.id);
        return r ? { ok: true, unit: this.unit(r) } : refuse("FEED_NOT_FOUND", `no unit of the person's feed has the id ${String(c.id).slice(0, 80)}`);
      }
      case "unit-update": {
        const r = this.unitRow(c.id);
        if (!r) return refuse("FEED_NOT_FOUND", `no unit of the person's feed has the id ${String(c.id).slice(0, 80)}`);
        const next: Record<string, string> = {};
        for (const [k, max] of [["title", TITLE_MAX], ["kicker", TITLE_MAX], ["category", TITLE_MAX], ["body", BODY_MAX]] as const) {
          if (c[k] === undefined) continue;
          const v = str(c[k], max);
          if (!v) return refuse("FEED_INVALID", `a unit's ${k} is 1 to ${max} characters`);
          if (k === "body" && LINK.test(v)) return refuse("FEED_INVALID", "a unit carries no link: this feed does no research to source one");
          next[k] = v;
        }
        if (!Object.keys(next).length) return refuse("FEED_INVALID", "an update names a title, kicker, category or body");
        for (const [k, v] of Object.entries(next)) this.sql.exec(`UPDATE feed_units SET ${k} = ?, updated_at = ? WHERE id = ?`, v, this.now(), r.id);
        return { ok: true, unit: this.unit(this.unitRow(r.id) as URow), changed: true };
      }
      case "unit-delete": {
        const r = this.unitRow(c.id);
        if (!r) return refuse("FEED_NOT_FOUND", `no unit of the person's feed has the id ${String(c.id).slice(0, 80)}`);
        this.sql.exec("DELETE FROM feed_units WHERE id = ?", r.id);
        return { ok: true, deleted: r.id };
      }
      case "love": {
        if (by !== "person") return refuse("FEED_PERSON_ONLY", "Love is the person's own");
        const r = this.unitRow(c.id);
        if (!r) return refuse("FEED_NOT_FOUND", `no unit of the person's feed has the id ${String(c.id).slice(0, 80)}`);
        this.sql.exec("UPDATE feed_units SET loved = ?, updated_at = ? WHERE id = ?", r.loved === 1 ? 0 : 1, this.now(), r.id);
        return { ok: true, unit: this.unit(this.unitRow(r.id) as URow), changed: true };
      }
      case "ideas":
        return { ok: true, tab: this.tab() };
      case "idea": {
        const r = this.ideaRow(c.id);
        return r ? { ok: true, idea: this.idea(r, this.weights()) } : refuse("FEED_NOT_FOUND", `no idea of the person's has the id ${String(c.id).slice(0, 80)}`);
      }
      case "idea-pick":
      case "idea-dismiss": {
        if (by !== "person") return refuse("FEED_PERSON_ONLY", c.op === "idea-pick" ? "picking an idea is the person's own" : "only the person dismisses an idea, from its card's options");
        const r = this.ideaRow(c.id);
        if (!r) return refuse("FEED_NOT_FOUND", `no idea of the person's has the id ${String(c.id).slice(0, 80)}`);
        if (r.status !== "current") return { ok: true, idea: this.idea(r, this.weights()), changed: false };
        const status = c.op === "idea-pick" ? "picked" : "dismissed";
        this.sql.exec("UPDATE ideas SET status = ?, updated_at = ? WHERE id = ?", status, this.now(), r.id);
        this.sql.exec("INSERT INTO idea_events (id, idea, category, kind, at) VALUES (?, ?, ?, ?, ?)", `ev_${crypto.randomUUID()}`, r.id, r.category, c.op === "idea-pick" ? "pick" : "dismiss", this.now());
        return { ok: true, idea: this.idea(this.ideaRow(r.id) as IRow, this.weights()), changed: true };
      }
      case "idea-share":
        return refuse("HOST_IDEA_SHARE_UNAVAILABLE", "sharing an idea would publish it to people outside this deploy, which it does not do; nothing was shared and there is no link");
      default:
        return refuse("FEED_INVALID", "no such feed call");
    }
  }

  // The loops' side ------------------------------------------------------------------------------

  /** What an edition reads from the feed: the brief, the last titles (to avoid repeats) and the loved ones (taste, B-P20-05). */
  editionContext(): { brief: string; recent: string[]; loved: string[] } {
    const units = this.units();
    return { brief: this.state().brief, recent: units.slice(0, 30).map((u) => u.title), loved: units.filter((u) => u.loved).map((u) => u.title) };
  }

  /** Writes the units that check, newest last in the edition; a unit with a link or a missing field is dropped by code. */
  writeUnits(drafts: UnitDraft[], origin: "edition" | "agent", max: number): { written: FeedUnit[]; dropped: Dropped[] } {
    const written: FeedUnit[] = [];
    const dropped: Dropped[] = [];
    const day = new Date(this.now()).toISOString().slice(0, 10);
    for (const d of drafts) {
      const title = str(d.title, TITLE_MAX);
      const kicker = str(d.kicker, TITLE_MAX);
      const category = str(d.category, TITLE_MAX);
      const body = str(d.body, BODY_MAX);
      const reason = d.reason === undefined || d.reason === null || d.reason === "" ? null : str(d.reason, BODY_MAX);
      const label = typeof d.title === "string" ? d.title.slice(0, 80) : "";
      if (written.length >= max) dropped.push({ code: "FEED_UNIT_OVER", title: label });
      else if (!title || !kicker || !category || !body || (d.reason && !reason)) dropped.push({ code: "FEED_UNIT_INVALID", title: label });
      else if (LINK.test(`${title} ${kicker} ${body} ${reason ?? ""}`)) dropped.push({ code: "FEED_LINK_UNSOURCED", title: label });
      else {
        const id = `unit_${crypto.randomUUID()}`;
        const at = this.now() + written.length;
        this.sql.exec("INSERT INTO feed_units (id, owner, title, kicker, category, body, reason, edition_day, origin, loved, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)", id, this.owner, title, kicker, category, body, reason, day, origin, at, at);
        written.push(this.unit(this.unitRow(id) as URow));
      }
    }
    return { written, dropped };
  }

  /** Retires what has run its course: every idea past its expiry (B-P20-13). */
  retireIdeas(): string[] {
    const now = this.now();
    const gone = this.sql.exec<{ id: string }>("SELECT id FROM ideas WHERE status = 'current' AND expires_at <= ?", now).toArray().map((r) => r.id);
    for (const id of gone) this.sql.exec("UPDATE ideas SET status = 'retired', updated_at = ? WHERE id = ?", now, id);
    return gone;
  }

  /** The titles of the ideas the person picked or dismissed, newest first: never proposed again. */
  decidedTitles(limit = Number.MAX_SAFE_INTEGER): string[] {
    return this.sql.exec<{ title: string }>("SELECT title FROM ideas WHERE status IN ('picked', 'dismissed') ORDER BY updated_at DESC, rowid DESC LIMIT ?", limit).toArray().map((r) => r.title);
  }

  /** What the ideas loop reads: the current titles and the last ones the person picked or dismissed (to avoid repeats), and their picks and dismissals by category. */
  ideaContext(): { current: string[]; decided: string[]; engagement: Array<{ category: string; picks: number; dismissals: number }> } {
    const rows = this.sql.exec<{ category: string; kind: string; n: number }>("SELECT category, kind, COUNT(*) AS n FROM idea_events GROUP BY category, kind").toArray();
    const by = new Map<string, { category: string; picks: number; dismissals: number }>();
    for (const r of rows) {
      const e = by.get(r.category) ?? { category: r.category, picks: 0, dismissals: 0 };
      if (r.kind === "pick") e.picks += Number(r.n);
      else e.dismissals += Number(r.n);
      by.set(r.category, e);
    }
    return { current: this.currentIdeas().map((i) => i.title), decided: this.decidedTitles(30), engagement: [...by.values()] };
  }

  /**
   * Writes the ideas that check (B-P20-10): each needs three ratings from 1 to 5 and a mean of at least 2; a title a
   * current idea already holds is merged into it (its refresh renewed), never written twice; a title the person already
   * picked or dismissed is dropped (IDEA_ALREADY_DECIDED). Every written idea gets a fourteen-day expiry.
   */
  writeIdeas(drafts: IdeaDraft[], max: number): { written: Idea[]; merged: string[]; dropped: Dropped[] } {
    const now = this.now();
    const written: Idea[] = [];
    const merged: string[] = [];
    const dropped: Dropped[] = [];
    const decided = new Set(this.decidedTitles().map(sameTitle));
    for (const d of drafts) {
      const title = str(d.title, TITLE_MAX);
      const summary = str(d.summary, BODY_MAX);
      const how = str(d.how_it_works, BODY_MAX);
      const category = str(d.category, 60);
      const r = [rating(d.relevance), rating(d.novelty), rating(d.feasibility)];
      const label = typeof d.title === "string" ? d.title.slice(0, 80) : "";
      if (!title || !summary || !how || !category) {
        dropped.push({ code: "IDEA_INVALID", title: label });
        continue;
      }
      if (r.some((x) => x === null)) {
        dropped.push({ code: "IDEA_UNRATED", title: label });
        continue;
      }
      if ((r as number[]).reduce((a, b) => a + b, 0) / 3 < 2) {
        dropped.push({ code: "IDEA_LOW_RATED", title: label });
        continue;
      }
      const same = this.sql.exec<IRow>("SELECT * FROM ideas WHERE status = 'current'").toArray().find((x) => sameTitle(x.title) === sameTitle(title));
      if (same) {
        this.sql.exec("UPDATE ideas SET refreshed_at = ?, expires_at = ?, updated_at = ? WHERE id = ?", now, now + IDEA_LIFE_MS, now, same.id);
        merged.push(same.id);
        continue;
      }
      if (decided.has(sameTitle(title))) {
        dropped.push({ code: "IDEA_ALREADY_DECIDED", title: label });
        continue;
      }
      if (written.length >= max) {
        dropped.push({ code: "IDEA_OVER", title: label });
        continue;
      }
      const id = `idea_${crypto.randomUUID()}`;
      this.sql.exec("INSERT INTO ideas (id, owner, title, summary, how, category, relevance, novelty, feasibility, status, refreshed_at, expires_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'current', ?, ?, ?, ?)", id, this.owner, title, summary, how, category, r[0], r[1], r[2], now, now + IDEA_LIFE_MS, now, now);
      written.push(this.idea(this.ideaRow(id) as IRow, this.weights()));
    }
    return { written, merged, dropped };
  }

  /** Offboarding's purge: the brief, every unit, idea and event. How many units and ideas went. */
  async purgeAll(): Promise<number> {
    const n = Number(this.sql.exec<{ n: number }>("SELECT (SELECT COUNT(*) FROM feed_units) + (SELECT COUNT(*) FROM ideas) AS n").one().n);
    for (const t of ["feed_units", "ideas", "idea_events", "feed_state"]) this.sql.exec(`DELETE FROM ${t}`);
    return n;
  }
}
