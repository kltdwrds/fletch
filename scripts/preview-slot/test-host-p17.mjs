// The P17 tier-2 tasks' world on a preview slot (`docs/plan-v2/contracts/P17-goals.md`, work item 3): what
// ./test-host.mjs's `p17` op does to the person's goals and tracked items before a trial, through their own `Person`
// (`goalCall`, as the app's routes and a chat reach the store). `reset` deletes every goal and tracked item, active and
// completed, with their entries, and empties the person's memory as P6's reset does (`testHostP6`), so a line an
// earlier task wrote (T-P17-06's library copy) never answers this trial's ask; `seed` makes one goal as the agent
// would, and a refusal answers with its code rather than an error status, so the slot client names it instead of
// reading it as a lapsed lease. The op reaches nothing but the named person's goal record and memory. Pure but for the
// `Person` it is handed, so a hermetic test runs it over a real one.

/** The `p17` op's answer for `call` (`reset` or `seed`, with `input`): `{ status, body }`. */
export async function p17Op(person, owner, call, input) {
  if (call === 'reset') {
    let removed = 0;
    for (const kind of ['goal', 'tracked']) {
      const listed = await person.goalCall(owner, { op: 'list', kind, status: 'all' }, 'person');
      if (!listed.ok) return { status: 200, body: { refused: listed.code, reason: listed.reason } };
      for (const r of listed.records) if ((await person.goalCall(owner, { op: 'delete', id: r.id }, 'person')).ok) removed++;
    }
    // The slot's Person has the P6 seam; the hermetic harness's in-process Person starts every world empty and has none.
    if (person.testHostP6) await person.testHostP6({ do: 'reset' });
    return { status: 200, body: { removed } };
  }
  if (call === 'seed') {
    const made = await person.goalCall(owner, { op: 'create', kind: 'goal', input: input ?? {} }, 'agent');
    return { status: 200, body: made.ok ? { id: made.record.id } : { refused: made.code, reason: made.reason } };
  }
  return { status: 400, body: { error: { code: 'invalid', message: 'p17 is reset or seed' } } };
}
