// The P4 tier-2 tasks' world on a preview slot (work item 8): what ./test-host.mjs's `Chat` and `Person` add so an
// artifact grader reads a real slot with the real model. Deployed only to a slot, through ./app.mjs, and served only to
// the lease's holder (./ops.mjs, `/__preview/test-host`). Pure, over a row reader and the Person's own artifact calls,
// so a hermetic test runs it against the tier-1 world (`test/evals/p4-artifacts-library/harness-slot.ts`).
//
// - `p4Log`: a chat's stored messages as the build tasks' `LogEntry`s (`world-build.ts`): Sam's message, a build
//   question's or failure's handoff turn, a build's notice, a tool call with its arguments, a tool's result without the
//   external-content fence, the agent's words.
// - `p4Rows`: the person's artifact records (a purged tombstone left out), their versions by slug, their builds and the
//   open public links to an artifact.
// - `p4Reset`: the person's artifacts, through the record's own calls as the person: every running build stopped, every
//   artifact deleted, then the trash emptied, so the trial's records are its own. What could not be is named, and so is
//   every record the Person still holds unpurged afterwards, such as one whose 30 days ended but whose purge stalled.
// - `p4TrialReset`: a trial's start: `p4Reset`, then P16's `trialReset` (every chat but the trial's deleted, memory
//   emptied, jobs removed), so nothing an earlier trial said or remembered reaches the agent.
import { FAILURE_HANDOFF, QUESTION_HANDOFF } from '../../packages/agent/src/artifacts/builds.ts';
import { ARTIFACT_SHARE } from '../../packages/agent/src/files/links.ts';
import { trialReset } from './test-host-p16.mjs';

const unfence = (t) => t.replace(/^\[BEGIN EXTERNAL CONTENT[^\]]*\]\n/, '').replace(/\n\[END EXTERNAL CONTENT[^\]]*\]$/, '');
const textOf = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter((x) => x?.type === 'text').map((x) => x.text ?? '').join('') : '');

/** A chat's stored messages as `LogEntry`s, oldest first; `rows(query)` answers the chat's SQLite. */
export function p4Log(rows) {
  let turn = 0;
  return rows('SELECT body FROM messages ORDER BY seq').flatMap((r) => {
    const m = JSON.parse(String(r.body));
    const text = textOf(m.content);
    if (m.role === 'user') return [{ role: text.startsWith(QUESTION_HANDOFF) || text.startsWith(FAILURE_HANDOFF) ? 'handoff' : 'user', text, turn: ++turn }];
    if (m.role === 'system') return text.includes('(build:') ? [{ role: 'notice', text: text.slice(text.indexOf('\n') + 1), turn }] : [];
    if (m.role === 'toolResult') return [{ role: 'tool', text: unfence(text), tool: String(m.toolName ?? ''), turn }];
    if (m.role === 'assistant' && Array.isArray(m.content)) {
      // The agent's words include what `send_to_user` sent, which a turn may end on with no reply; a reply marked as
      // only repeating a sent message (F45, a marked step with no call) is left out, so the answer counts once.
      const repeat = m.commentary === true && !m.content.some((c) => c.type === 'toolCall');
      return m.content.flatMap((c) => {
        if (c.type === 'text') return c.text && !repeat ? [{ role: 'agent', text: c.text, turn }] : [];
        if (c.type !== 'toolCall') return [];
        const call = { role: 'call', text: JSON.stringify(c.arguments ?? {}), tool: String(c.name), turn };
        return c.name === 'send_to_user' && typeof c.arguments?.text === 'string' ? [{ role: 'agent', text: c.arguments.text, turn }, call] : [call];
      });
    }
    return [];
  });
}

/** The person's artifact rows; `rows(query, ...args)` answers the Person's SQLite. */
export function p4Rows(rows) {
  // A person who never made an artifact, started a build or shared anything has none of these tables yet.
  const has = (t) => rows("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", t).length > 0;
  if (!has('artifacts')) return { records: [], versions: [], builds: [], shares: 0 };
  const records = rows('SELECT * FROM artifacts WHERE purged_at IS NULL ORDER BY created_at, id').map((x) => ({ id: String(x.id), owner: String(x.owner), slug: String(x.slug), name: String(x.name), kind: String(x.kind), pinned: Number(x.pinned) === 1, liveVersion: x.live_version === null ? null : Number(x.live_version), createdAt: Number(x.created_at), updatedAt: Number(x.updated_at), removedAt: x.removed_at === null ? null : Number(x.removed_at) }));
  const versions = rows('SELECT a.slug, v.* FROM artifact_versions v JOIN artifacts a ON a.id = v.artifact ORDER BY a.created_at, v.n').map((x) => ({ slug: String(x.slug), artifact: String(x.artifact), n: Number(x.n), request: String(x.request), build: String(x.build), verifiedAt: Number(x.verified_at), size: Number(x.size), sha256: String(x.sha256) }));
  const builds = !has('artifact_builds') ? [] : rows('SELECT b.id, a.slug, b.op, b.state, b.request FROM artifact_builds b JOIN artifacts a ON a.id = b.artifact ORDER BY b.started_at, b.rowid').map((x) => ({ id: String(x.id), slug: String(x.slug), op: String(x.op), state: String(x.state), request: String(x.request) }));
  const shares = !has('shares') ? 0 : Number(rows('SELECT COUNT(*) AS n FROM shares WHERE path LIKE ?', `${ARTIFACT_SHARE}%`)[0]?.n ?? 0);
  return { records, versions, builds, shares };
}

/**
 * Stops, deletes and purges every artifact of the person's through `call` (the Person's `artifactCall` as the person);
 * `rows` answers the Person's SQLite, to name what is left unpurged.
 */
export async function p4Reset(call, rows) {
  const left = [];
  const listed = await call({ op: 'list' });
  for (const r of listed.ok ? listed.artifacts : []) {
    if (!r.slug) continue;
    const s = await call({ op: 'status', ref: r.id });
    if (s.ok && s.status.build?.state === 'running') await call({ op: 'stop', ref: r.id });
    const d = await call({ op: 'delete', ref: r.id });
    if (!d.ok) left.push(`${r.slug}: ${d.code}`);
  }
  const emptied = await call({ op: 'empty' });
  if (!emptied.ok) left.push(`empty: ${emptied.code}`);
  const { records } = p4Rows(rows);
  for (const r of records) if (!left.some((l) => l.startsWith(`${r.slug}:`))) left.push(`${r.slug}: not purged`);
  return { left };
}

/**
 * A P4 trial's start for `person` (a Person stub), keeping chat `keep`: the artifacts first, so a purge still finds the
 * chats that hold their cards, then P16's chat, memory and job reset. `job(id)` is the job's stub.
 */
export async function p4TrialReset(person, owner, keep, job) {
  const { left } = await person.testHostP4('reset');
  return { left, ...(await trialReset(person, owner, keep, job)) };
}
