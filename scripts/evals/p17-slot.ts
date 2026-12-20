// The P17 readers over a preview slot: the tier-2 goal tasks' world on a real slot with the real model, apart from the
// slot client so a hermetic test reads them without its socket or passkey. The records are the Goals tab's own reads as
// Sam (`/app/goals`, then `/app/goals/<id>` for each record's entries), the trial's tool calls are P8's activity reader
// (`p8-slot.ts`), and the seed is the test host's `p17` op, which empties Sam's records and memory and makes the task's through her
// own `Person`, as a chat makes one.
import { P17_SEEDS, type P17SlotWorld, type SlotRecord } from "../../test/evals/p17-goals/world-slot.ts";
import type { SlotEntry } from "../../test/support/evals.ts";
import { p8Slot } from "./p8-slot.ts";

type Read = (path: string) => Promise<{ status: number; body: unknown }>;
/** A call of the test host's `p17` op: `reset` or `seed` (with `input`). */
type Op = (call: string, args?: Record<string, unknown>) => Promise<unknown>;

export interface P17Slot {
  readers: Omit<P17SlotWorld, "snapshot">;
  /** The trial's start: Sam's records emptied, the task's seed made, and the records it left kept aside. */
  begin(taskId: string): Promise<void>;
}

interface Detail {
  id: string;
  kind: string;
  title: string;
  currentState: string;
  description: string;
  status: string;
  entries?: Array<{ title: string; currentState: string; author: string }>;
}

/** The P17 readers over the trial's chats by label, each label's history as the page draws it, the app's routes as Sam, and the test host's `p17` op. */
export function p17Slot(chats: () => ReadonlyMap<string, string>, entries: (label: string) => SlotEntry[], read: Read, op: Op): P17Slot {
  let seeded: SlotRecord[] | null = null;
  const activity = p8Slot(chats, entries, read).readers;
  async function records(): Promise<SlotRecord[]> {
    const r = await read("/app/goals");
    if (r.status !== 200) throw new Error(`P17_GOALS_UNREAD: /app/goals answered ${r.status}`);
    const b = r.body as { tracking?: Array<{ id: string }>; goals?: Array<{ id: string }>; completed?: Array<{ id: string }> };
    const out: SlotRecord[] = [];
    for (const { id } of [...(b.tracking ?? []), ...(b.goals ?? []), ...(b.completed ?? [])]) {
      const d = await read(`/app/goals/${id}`);
      const rec = (d.body as { record?: Detail }).record;
      // A record listed but unread is the trial's failure to see, never a record with no entries.
      if (d.status !== 200 || !rec) throw new Error(`P17_GOAL_UNREAD: /app/goals/${id} answered ${d.status}`);
      const { kind, title, currentState, description, status } = rec;
      out.push({ id, kind, title, currentState, description, status, entries: (rec.entries ?? []).map((e) => ({ title: e.title, currentState: e.currentState, author: e.author })) });
    }
    // By id, so a trial that changes nothing reads the same records as its seed (T-P17-12).
    return out.sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  }
  return {
    readers: {
      replies: () => entries("c1").flatMap((e) => (e.kind === "agent" && typeof e.text === "string" ? [e.text] : [])),
      steps: async () => (await activity.steps()).map((s) => s.tool),
      records,
      seeded() {
        if (!seeded) throw new Error("P17_NOT_BEGUN: the trial's seed was not read");
        return seeded;
      },
    },
    async begin(taskId) {
      await op("reset");
      const seeds = P17_SEEDS[taskId] ?? [];
      for (const input of seeds) {
        const made = (await op("seed", { input })) as { id?: string; refused?: string; reason?: string } | null;
        if (!made?.id) throw new Error(`P17_SEED_FAILED: ${taskId}'s seed "${input.title}" was not made: ${made?.refused ?? "no answer"} ${made?.reason ?? ""}`.trim());
      }
      seeded = await records();
      if (seeded.length !== seeds.length) throw new Error(`P17_SEED_FAILED: ${taskId} seeds ${seeds.length} record(s), the slot holds ${seeded.length}`);
    },
  };
}
