// The P20 tier-2 tasks' world on a preview slot (`docs/plan-v2/contracts/P20-feed-ideas.md`, work item 3): what
// ./test-host.mjs's `p20` op does to the person's feed record before and after a trial, through the store over their own
// `Person`'s SQLite (`feed/store.ts`). `reset` empties the brief, every unit, idea and idea event; `seed` sets the brief
// and writes units and ideas as the loops write them, starting no build (a seed is not the person's ask, and a build
// would call the model before the trial); `read` answers the builds started so far, the count the routes do not show.
// A refusal answers with its code rather than an error status, so the slot client names it instead of reading it as a
// lapsed lease. The op reaches nothing but the named person's feed record.
import { PersonFeed } from '../../packages/agent/src/feed/store.ts';

/** The `p20` op's answer for `call` (`reset`, `seed` with `input`, or `read`) over a person's SQLite: `{ status, body }`. */
export async function p20Op(sql, owner, call, input) {
  const feed = new PersonFeed(sql, owner, () => Date.now(), () => false);
  if (call === 'reset') return { status: 200, body: { removed: await feed.purgeAll() } };
  if (call === 'read') return { status: 200, body: { builds: feed.buildsStarted(), building: feed.building() } };
  if (call !== 'seed') return { status: 400, body: { error: { code: 'invalid', message: 'p20 is reset, seed or read' } } };
  const seed = input && typeof input === 'object' ? input : {};
  if (seed.brief !== undefined) {
    // With the loop read as off, a real change is saved and starts nothing.
    const r = await feed.call({ op: 'brief-set', text: seed.brief }, owner, 'person');
    if (!r.ok) return { status: 200, body: { refused: r.code, reason: r.reason } };
  }
  const units = Array.isArray(seed.units) ? seed.units : [];
  const ideas = Array.isArray(seed.ideas) ? seed.ideas : [];
  const u = feed.writeUnits(units, 'edition', units.length);
  if (u.dropped.length) return { status: 200, body: { refused: u.dropped[0].code, reason: `unit "${u.dropped[0].title}" did not check` } };
  const i = feed.writeIdeas(ideas, ideas.length);
  if (i.dropped.length || i.merged.length) return { status: 200, body: { refused: i.dropped[0]?.code ?? 'IDEA_MERGED', reason: 'an idea did not check, or repeated another' } };
  return { status: 200, body: { units: u.written.map((x) => x.id), ideas: i.written.map((x) => x.id) } };
}
