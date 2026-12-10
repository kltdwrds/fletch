// The builds running for this chat (P4, B-P4-04): an artifact's build runs on the owner's Person object, off the turn,
// and the chat holds one line per build while it runs, so the page and the Activity row say it is running and in which
// phase, in the builder's words, never the model's. The chat's own artifact tools hold a line when a build starts and
// take it off when the agent stops it; the builder's phase comes from the Person (`buildPhase`); the build's end notice
// (`notify`, id `build:<id>`) takes it off. A phase for a line not held changes nothing, so a phase that arrives late
// never brings an ended build back, and a start that arrives after the end notice holds nothing.
import type { Message } from "@earendil-works/pi-ai";
import type { ArtifactsApi } from "../artifacts/calls.ts";
import type { LinkCard } from "../workspace/surfaces.ts";
import type { CardStore } from "./cards.ts";
import type { ChatFrame } from "./frames.ts";
import type { ChatStore } from "./store.ts";

export interface BuildLine {
  id: string;
  name: string;
  slug: string;
  phase: string;
}
/** A line to hold or move, or one to take off (`phase: null`). */
export type BuildChange = BuildLine | { id: string; phase: null };

/** The phase a build is in from its start until the builder says another. */
export const BUILD_STARTING = "starting";
const KEY = "build:";
/** The turn whose artifact tool held a build's line, so a Stop of its task finds a build its result has not named yet. */
const TURN = "buildturn:";
const PHASE_MAX = 80;

/** The lines this chat holds, oldest first. */
export function buildLines(store: ChatStore): BuildLine[] {
  return [...store.metaPrefixed(KEY)].flatMap(([id, v]) => (v ? [{ id, ...(JSON.parse(v) as Omit<BuildLine, "id">) }] : []));
}

/** One held line, or undefined once its build ended or when it never started here. */
export function buildLine(store: ChatStore, id: string): BuildLine | undefined {
  const v = store.meta(KEY + id);
  return v ? { id, ...(JSON.parse(v) as Omit<BuildLine, "id">) } : undefined;
}

/**
 * Applies a change: `start` holds a line not held yet, otherwise only a held one moves. A line that ended (taken off, or
 * its end notice kept) is never held again, and the tool's `starting` never moves a line the builder already moved,
 * whichever of the two reached the chat first. The change as applied, or null for none.
 */
export function changeBuild(store: ChatStore, c: BuildChange, start: boolean): BuildChange | null {
  const held = buildLine(store, c.id);
  if (c.phase === null) {
    // Taken off: remembered even before it was held, so a start that arrives later holds nothing.
    store.setMeta(KEY + c.id, "");
    return held ? c : null;
  }
  if (held ? c.phase === BUILD_STARTING : !start || store.meta(KEY + c.id) === "" || store.hasNotice(KEY + c.id)) return null;
  const line = { name: c.name, slug: c.slug, phase: c.phase.trim().slice(0, PHASE_MAX) || BUILD_STARTING };
  store.setMeta(KEY + c.id, JSON.stringify(line));
  return { id: c.id, ...line };
}

/** The tools whose result starts a build, its id in the result's details. */
const STARTS = new Set(["artifact_create", "artifact_revise"]);

/** The ids of the builds a task's own transcript rows started, held or not, in order. */
export function buildsStarted(rows: ReadonlyArray<{ message: Message }>): string[] {
  return rows.flatMap(({ message: m }) => (m.role === "toolResult" && STARTS.has(m.toolName) && typeof (m.details as { build?: unknown } | undefined)?.build === "string" ? [(m.details as { build: string }).build] : []));
}

/** What a purged artifact's card and notice say of it: nothing of its name. */
export const PURGED_WORDS = "An artifact since deleted";

/** What a held line says, on the page and on its Activity row. */
export const BUILD_LINE = "Building “{name}”: {phase}";
export const buildWords = (l: Pick<BuildLine, "name" | "phase">) => BUILD_LINE.replace("{name}", l.name).replace("{phase}", l.phase);

export interface ChatBuildsDeps {
  store: () => ChatStore;
  broadcast: (f: ChatFrame) => void;
  owner: () => string | null;
  /** Shows a card in the chat, once per id. */
  show: (id: string, card: LinkCard) => void;
  artifacts: (person: string) => ArtifactsApi | undefined;
  /** The chat's approval cards: a purged artifact's share cards are cleared to its id. */
  cards?: () => CardStore;
}

/** The chat's side of its builds: the lines it holds, said to its sockets as they change. */
export class ChatBuilds {
  private readonly d: ChatBuildsDeps;
  /** The turns whose task a Stop is stopping: a build their tools start from now on is stopped as it starts. */
  private readonly stopping = new Set<string>();

  constructor(deps: ChatBuildsDeps) {
    this.d = deps;
  }

  lines(): BuildLine[] {
    return buildLines(this.d.store());
  }

  /** Holds, moves or takes off a line, and says the change to the chat's sockets. */
  change(c: BuildChange, start: boolean): void {
    const store = this.d.store();
    const f = store.transaction(() => changeBuild(store, c, start));
    if (f) this.d.broadcast({ type: "build", ...f });
  }

  /**
   * The artifact tools' hold or take-off of a line, in the running turn. A hold records its turn, so a Stop of the task
   * finds the build before the tool's result names it; a hold while that task is being stopped holds nothing and answers
   * false, and the tool stops the build it just started.
   */
  held(c: BuildChange): boolean {
    const store = this.d.store();
    const turn = store.runningTurn()?.id;
    if (c.phase !== null && turn && this.stopping.has(turn)) return false;
    this.change(c, true);
    if (c.phase !== null && turn) store.transaction(() => store.setMeta(TURN + c.id, turn));
    return true;
  }

  /** A phase, or a stop made from another chat, from the owner's Person: holds the line if the tool's hold has not come yet. */
  phase(person: string, c: BuildChange): { ok: boolean } {
    if (this.d.owner() !== person) return { ok: false };
    this.change(c, true);
    return { ok: true };
  }

  /** A build's end notice (`build:<id>`): its card when the notice is new and brought one, then its line taken off. */
  ended(n: { id: string; card?: LinkCard }, added: boolean): void {
    if (added && n.card) this.d.show(`notice:${n.id}`, n.card);
    this.change({ id: n.id.slice(KEY.length), phase: null }, false);
  }

  /**
   * A purged artifact's builds and share cards (B-P4-18): each card keeps only the artifact's id, a build's notice says an artifact
   * since deleted, and a line still held goes. Only the owner's: a chat of someone else's holds none of them.
   */
  forget(person: string, artifact: string, builds: string[], slug?: string): { ok: boolean } {
    if (this.d.owner() !== person) return { ok: true };
    const store = this.d.store();
    for (const c of slug ? (this.d.cards?.().forgetArtifact(slug, artifact) ?? []) : []) store.rewriteQueued(c.id, (e) => ({ ...e, args: c.args, descriptor: c.descriptor, decision: c.decision, detail: c.detail }));
    store.transaction(() => {
      for (const id of builds) {
        store.setLink({ id: `artifact:${id}`, kind: "artifact", title: PURGED_WORDS, text: PURGED_WORDS, href: `/library/artifacts/${artifact}` });
        store.setNotice(KEY + id, `${KEY}${artifact}`, `${PURGED_WORDS} was built here.`);
      }
    });
    for (const id of builds) this.change({ id, phase: null }, false);
    return { ok: true };
  }

  /**
   * Stop on an Activity task (F31): the builds its turns started and that still run are stopped on the Person, each by
   * its id, so a newer build of the same artifact from another chat runs on. These stop before the turn is halted, so
   * the task says Stopped, and the agent reads that its build was stopped, only once they did: null then, or why not.
   * A build that already ended keeps its line until its own end notice lands, and the Person offers that notice again;
   * a task held running by such a build alone is not running (`turn`: a task whose turn still runs stops that turn).
   */
  async stopTask(person: string, turnIds: string[], turn: boolean): Promise<"TASK_STOP_FAILED" | "TASK_NOT_RUNNING" | null> {
    const store = this.d.store();
    // Marked before the first wait: a build the task's tools start from here on is stopped as it starts (`held`).
    for (const t of turnIds) this.stopping.add(t);
    // Its builds named by its tool results, and those its tools held a line for whose result is not recorded yet.
    const ids = new Set([...buildsStarted(store.rowsOfTurns(turnIds)), ...buildLines(store).filter((l) => turnIds.includes(store.meta(TURN + l.id) ?? "")).map((l) => l.id)]);
    let stopped = 0;
    let ended = 0;
    for (const b of [...ids].flatMap((id) => buildLine(store, id) ?? [])) {
      const r = await this.d.artifacts(person)?.call({ op: "stop", ref: b.slug, build: b.id }, person, "person").catch(() => undefined);
      // A build already ending cannot be stopped, but its result is on its way: it has ended, and the turn still stops.
      if (r && !r.ok && r.code === "ARTIFACT_NOT_BUILDING") {
        ended++;
        continue;
      }
      if (!r?.ok) {
        for (const t of turnIds) this.stopping.delete(t);
        return "TASK_STOP_FAILED";
      }
      if (!("build" in r) || !r.build || r.build.state !== "stopped") {
        ended++;
        continue;
      }
      stopped++;
      this.change({ id: b.id, phase: null }, false);
    }
    return !turn && ended > 0 && stopped === 0 ? "TASK_NOT_RUNNING" : null;
  }
}
