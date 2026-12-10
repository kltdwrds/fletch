// The P4 readers and events over a preview slot (work item 8): an artifact task's world on a real slot with the real
// model, apart from the slot client so a hermetic test reads them without its socket or passkey. The trial's chats by
// label (`c1`, and `c2` opened on its first prompt); each chat's transcript, Sam's artifact records, versions, builds,
// open links and Library paths are the test host's `p4` op (`scripts/preview-slot/test-host-p4.mjs`, the same readers
// the scripted-fake world uses); what each chat draws is its history as the page receives it.
//
// Each trial begins with Sam's artifacts stopped, deleted and purged through the record's own calls, then her other
// chats deleted, her memory emptied and her jobs removed as P16's trials begin (`begin`), so the records a grader reads
// and everything the agent remembers are the trial's own, and her Library's paths kept aside. A reset that leaves an artifact
// behind ends the trial as the slot's failure (`SLOT_5XX`), before any model call, never as the agent's. The one event:
//   - `card`: waits until no build of Sam's runs and chat c1 draws a card for each verified build, as the person waits
//     for the card before the next ask; a build that never ends is the trial's failure (`TURN_TIMEOUT`).
// The counts a grader reads per turn (`turnMarks`) are marked once after each played turn. What the slot cannot see is
// said, never guessed: the audio rows and the journal throw `SLOT_P4_UNREAD`.
import type { ChatLabel as SlotLabel } from "../../test/evals/p6-memory/world.ts";
import type { BuildRow, LogEntry } from "../../test/evals/p4-artifacts-library/world-build.ts";
import type { Entry, RecordRow, VersionRow } from "../../test/evals/p4-artifacts-library/world.ts";
import type { ChatLabel, Drawn, P4SlotWorld, SlotMark } from "../../test/evals/p4-artifacts-library/world-slot.ts";
import { InfraError, type SlotEntry, TurnError } from "../../test/support/evals.ts";

/** What the test host's `p4` op answers on a read. */
export interface P4State {
  log: Record<string, LogEntry[]>;
  records: RecordRow[];
  versions: Array<VersionRow & { slug: string }>;
  builds: BuildRow[];
  shares: number;
  files: string[];
}

/** The `p4` op: `reset` Sam's artifacts (what it could not delete or purge in `left`), or `read` her rows with the named chats' transcripts. */
export type P4Op = {
  (call: "reset", chats: string[]): Promise<{ left: string[] }>;
  (call: "read", chats: string[]): Promise<P4State | null>;
};

export type P4Readers = Omit<P4SlotWorld, "snapshot">;

export interface P4Slot {
  readers: P4Readers;
  /** Reads the state again and marks the turn's counts: once after each played turn. */
  refresh(): Promise<void>;
  /** A trial's start: Sam's artifacts deleted and purged, her other chats, memory and jobs reset, her Library's paths kept aside. */
  begin(): Promise<void>;
  /** A P4 event (`tick`: every build waited out and its card drawn); false for an event it does not play. */
  event(name: string): Promise<boolean>;
}

const EMPTY: P4State = { log: {}, records: [], versions: [], builds: [], shares: 0, files: [] };
const POLL_MS = 5_000;
const unread = (name: string) => () => {
  throw new Error(`SLOT_P4_UNREAD: ${name} is not read on a slot`);
};

/** One history entry as drawn: an artifact's card is a link entry whose card is of kind `artifact`. */
export function drawnOf(e: SlotEntry): Drawn {
  const c = e.card as unknown as { id?: string; kind?: string; title?: string; href?: string } | undefined;
  return { kind: e.kind, text: e.text ?? "", ...(e.kind === "link" && c ? { card: { id: String(c.id), kind: String(c.kind), title: String(c.title), href: String(c.href) } } : {}) };
}

/**
 * The P4 readers over the trial's chats by label, each chat's history as the page draws it, a fresh read of chat c1's
 * history, the `p4` op, the owner's email and the wait for a build (its deadline from the runner's turn timeout).
 */
export function p4Slot(chats: () => Map<SlotLabel, string>, entries: (label: ChatLabel) => SlotEntry[], fresh: () => Promise<SlotEntry[]>, op: P4Op, owner: string, timeoutMs: number, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))): P4Slot {
  let state = EMPTY;
  let before = new Set<string>();
  const marks: SlotMark[] = [];
  const ids = () => [...chats().values()];
  const read = async () => (await op("read", ids())) ?? EMPTY;
  const cards = (list: SlotEntry[]) => list.map(drawnOf).filter((d) => d.card?.kind === "artifact").length;
  const logOf = (label: ChatLabel) => {
    const id = chats().get(label as SlotLabel);
    return id ? (state.log[id] ?? []) : [];
  };

  const readers = {
    owner,
    logOf,
    drawn: (label: ChatLabel) => entries(label).map(drawnOf),
    // `P4World`'s transcript of chat c1, from the same log.
    entries: (): Entry[] => logOf("c1").flatMap((e) => (e.role === "handoff" || e.role === "notice" ? [] : [{ role: e.role, text: e.text, ...(e.tool ? { tool: e.tool } : {}), turn: e.turn }])),
    records: () => state.records,
    versions: (slug: string) => state.versions.filter((v) => v.slug === slug).map(({ slug: _s, ...v }) => v),
    builds: () => state.builds,
    turnMarks: () => [...marks],
    shares: () => state.shares,
    filesAdded: () => state.files.filter((f) => !before.has(f)),
    audio: unread("audio"),
    artifactJournal: unread("artifactJournal"),
  } satisfies P4Readers;

  return {
    readers,
    async refresh() {
      state = await read();
      marks.push({ cards: cards(entries("c1")) + cards(entries("c2")), versions: state.versions.length, live: Object.fromEntries(state.records.map((r) => [r.slug, r.liveVersion])) });
    },
    async begin() {
      // Keeping the trial's first chat, open by now: every other chat, Sam's memory and her jobs go with her artifacts.
      const { left } = await op("reset", ids());
      if (left.length) throw new InfraError("SLOT_5XX", `Sam's artifacts could not be cleared before the trial: ${left.join("; ")}`);
      state = await read();
      before = new Set(state.files);
    },
    async event(name) {
      // `tick`, the slot's own event for time passing (`runner.ts` SLOT_EVENTS): for P4, the background builds finish.
      if (name !== "tick") return false;
      const deadline = Date.now() + timeoutMs;
      for (;;) {
        const s = await read();
        const verified = s.builds.filter((b) => b.state === "verified").length;
        if (!s.builds.some((b) => b.state === "running") && cards(await fresh()) >= verified) return true;
        if (Date.now() > deadline) throw new TurnError("TURN_TIMEOUT", `a build was still running, or its card not drawn, after ${Math.round(timeoutMs / 1000)} s`);
        await sleep(POLL_MS);
      }
    },
  };
}
