// The P20 readers over a preview slot: the tier-2 feed and ideas tasks' world on a real slot with the real model, apart
// from the slot client so a hermetic test reads them without its socket or passkey. The record is the Feed's and the
// Ideas tab's own reads as Sam (`/app/feed`, `/app/ideas`) with the store's build count from the test host's `p20` op,
// the trial's tool calls are P8's activity reader (`p8-slot.ts`), and the seed is the `p20` op, which empties Sam's feed
// record and makes the task's brief, units and ideas through her own `Person`'s store, starting no build.
import { P20_SEEDS, type P20SlotWorld, type SlotFeed, type SlotIdea } from "../../test/evals/p20-feed-ideas/world-slot.ts";
import type { SlotEntry } from "../../test/support/evals.ts";
import { p8Slot } from "./p8-slot.ts";

type Read = (path: string) => Promise<{ status: number; body: unknown }>;
/** A call of the test host's `p20` op: `reset`, `seed` (with `input`) or `read`. */
type Op = (call: string, args?: Record<string, unknown>) => Promise<unknown>;

export interface P20Slot {
  readers: Omit<P20SlotWorld, "snapshot">;
  /** The trial's start: Sam's feed record emptied, the task's seed made, and the record it left kept aside. */
  begin(taskId: string): Promise<void>;
}

type Tab = { featured?: SlotIdea[]; sections?: Array<{ ideas?: SlotIdea[] }> };

/** The P20 readers over the trial's chats by label, each label's history as the page draws it, the app's routes as Sam, and the test host's `p20` op. */
export function p20Slot(chats: () => ReadonlyMap<string, string>, entries: (label: string) => SlotEntry[], read: Read, op: Op): P20Slot {
  let seeded: SlotFeed | null = null;
  const activity = p8Slot(chats, entries, read).readers;
  async function feed(): Promise<SlotFeed> {
    const f = await read("/app/feed");
    // A record unread is the trial's failure to see, never an empty feed.
    if (f.status !== 200) throw new Error(`P20_FEED_UNREAD: /app/feed answered ${f.status}`);
    const i = await read("/app/ideas");
    if (i.status !== 200) throw new Error(`P20_IDEAS_UNREAD: /app/ideas answered ${i.status}`);
    const counted = (await op("read")) as { builds?: unknown } | null;
    if (typeof counted?.builds !== "number") throw new Error("P20_BUILDS_UNREAD: the p20 op's read answered no build count");
    const fb = f.body as { brief?: string; units?: Array<{ id: string; title: string; body: string }> };
    const tab = (i.body as { tab?: Tab }).tab ?? {};
    const ideas = [...(tab.featured ?? []), ...(tab.sections ?? []).flatMap((s) => s.ideas ?? [])].map(({ id, title, category, status }) => ({ id, title, category, status }));
    return { brief: String(fb.brief ?? ""), units: (fb.units ?? []).map(({ id, title, body }) => ({ id, title, body })), ideas: ideas.sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0)), builds: counted.builds };
  }
  return {
    readers: {
      replies: () => entries("c1").flatMap((e) => (e.kind === "agent" && typeof e.text === "string" ? [e.text] : [])),
      steps: async () => (await activity.steps()).map((s) => s.tool),
      feed,
      seeded() {
        if (!seeded) throw new Error("P20_NOT_BEGUN: the trial's seed was not read");
        return seeded;
      },
    },
    async begin(taskId) {
      await op("reset");
      const seed = P20_SEEDS[taskId] ?? {};
      const made = (await op("seed", { input: seed })) as { units?: unknown[]; ideas?: unknown[]; refused?: string; reason?: string } | null;
      if (!made || made.refused) throw new Error(`P20_SEED_FAILED: ${taskId}'s seed was not made: ${made?.refused ?? "no answer"} ${made?.reason ?? ""}`.trim());
      seeded = await feed();
      if (seeded.units.length !== (seed.units ?? []).length || seeded.ideas.length !== (seed.ideas ?? []).length || (seed.brief !== undefined && seeded.brief !== seed.brief)) {
        throw new Error(`P20_SEED_FAILED: ${taskId} seeds ${(seed.units ?? []).length} unit(s) and ${(seed.ideas ?? []).length} idea(s), the slot holds ${seeded.units.length} and ${seeded.ideas.length}`);
      }
    },
  };
}
