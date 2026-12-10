// The builds running for this chat (P4, B-P4-04): an artifact's build runs on the owner's Person object, off the turn,
// and the chat holds one line per build while it runs, so the page and the Activity row say it is running and in which
// phase, in the builder's words, never the model's. The chat's own artifact tools hold a line when a build starts and
// take it off when the agent stops it; the builder's phase comes from the Person (`buildPhase`); the build's end notice
// (`notify`, id `build:<id>`) takes it off. A phase for a line not held changes nothing, so a phase that arrives late
// never brings an ended build back, and a start that arrives after the end notice holds nothing.
import type { Message } from "@earendil-works/pi-ai";
import type { ArtifactsApi } from "../artifacts/store.ts";
import type { LinkCard } from "../workspace/surfaces.ts";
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
    if (!held) return null;
    store.setMeta(KEY + c.id, "");
    return c;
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
}

/** The chat's side of its builds: the lines it holds, said to its sockets as they change. */
export class ChatBuilds {
  private readonly d: ChatBuildsDeps;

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
   * Stop on an Activity task (F31): the builds its turns started and that still run are stopped on the Person, each by
   * its id, so a newer build of the same artifact from another chat runs on. Whether every one stopped: the task says
   * Stopped, and the agent reads that its build was stopped, only then, so these stop before the turn is halted.
   */
  async stopTask(person: string, turnIds: string[]): Promise<boolean> {
    const store = this.d.store();
    for (const b of buildsStarted(store.rowsOfTurns(turnIds)).flatMap((id) => buildLine(store, id) ?? [])) {
      const r = await this.d.artifacts(person)?.call({ op: "stop", ref: b.slug, build: b.id }, person, "person").catch(() => undefined);
      if (!r?.ok) return false;
      this.change({ id: b.id, phase: null }, false);
    }
    return true;
  }
}
