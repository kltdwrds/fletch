// `pnpm preview tier2 secrets` (Kyle's Mac, on his gh login): the one command that gives the tier-2 workflow
// (.github/workflows/tier2.yml, D-0015) its credentials. It reads the pool's slot token, `fletch-preview-slots`, from
// qyvr's git-ignored .env where `pnpm preview token` wrote it, tries it (it must read every branch slot's Worker, and
// neither production's Workers nor the account's R2, Vectorize or D1), makes the GitHub environment `tier2` deployable
// from `main` alone, sets the environment's three secrets, and dispatches the workflow's smoke. No value is ever
// printed, written to disk or passed as an argument: a value reaches `gh` on stdin alone, and the Cloudflare API in the
// one Authorization header that needs it. What it prints is names, ids and refusal codes.
//
// Every outside call goes through `io`: `io.exec(file, args, { input })` for `gh`, `io.fetch` for the Cloudflare API,
// and `io.read` for the .env, so the tests (scripts/preview-tier2-secrets.test.mjs) plant each failure.
import { readFileSync } from 'node:fs';
import { refusal } from './preview-plan.mjs';
import { realIo as baseIo } from './preview-staging-secrets.mjs';
import { liveCheck, parseEnv, slotWorkers, VALUE_ENV } from './preview-token.mjs';

export const REPO = 'kltdwrds/fletch';
export const ENVIRONMENT = 'tier2';
export const WORKFLOW = 'tier2.yml';
/** The environment secrets tier2.yml reads. */
export const SECRET_NAMES = ['FLETCH_PREVIEW_CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'FLETCH_PREVIEW_SUBDOMAIN'];

export const realIo = { ...baseIo, read: (file) => readFileSync(file, 'utf8') };

function must(io, args, opts, code, what) {
  const r = io.exec('gh', args, opts);
  if (r.status !== 0) throw refusal(code, `${what} failed (\`gh ${args.slice(0, 2).join(' ')}\` exited ${r.status})`);
  return r.stdout;
}

/**
 * Makes `tier2` deployable from main alone: custom branch policies on, exactly one policy, `main`. A policy for any other
 * branch is refused, never deleted: someone widened it, and that is Kyle's to see.
 */
function ensureEnvironment(io) {
  const base = `repos/${REPO}/environments/${ENVIRONMENT}`;
  must(io, ['api', '-X', 'PUT', base, '--input', '-'], { input: JSON.stringify({ deployment_branch_policy: { protected_branches: false, custom_branch_policies: true } }) }, 'PREVIEW_TIER2_GH_ENVIRONMENT', `making the ${ENVIRONMENT} environment`);
  const listed = JSON.parse(must(io, ['api', `${base}/deployment-branch-policies`], {}, 'PREVIEW_TIER2_GH_ENVIRONMENT', 'reading its branch policies') || '{}');
  const names = (listed.branch_policies ?? []).map((p) => `${p.type ?? 'branch'}:${p.name}`);
  const others = names.filter((n) => n !== 'branch:main');
  if (others.length > 0) throw refusal('PREVIEW_TIER2_ENVIRONMENT_WIDE', `the ${ENVIRONMENT} environment also deploys from ${others.join(', ')}; it may deploy from main alone, so remove those in the repository's settings and run this again`);
  if (names.length === 0) must(io, ['api', '-X', 'POST', `${base}/deployment-branch-policies`, '--input', '-'], { input: JSON.stringify({ name: 'main', type: 'branch' }) }, 'PREVIEW_TIER2_GH_ENVIRONMENT', 'limiting it to main');
}

/**
 * Runs the whole sequence. `inv` is the inventory, `subdomain` the account's workers.dev subdomain, `envFile` qyvr's
 * .env. Returns `{ environment, secrets, run }`; every line it logs is names and ids.
 */
export async function tier2Secrets({ inv, subdomain, envFile, io = realIo, log }) {
  must(io, ['auth', 'status'], {}, 'PREVIEW_TIER2_GH_LOGIN', 'gh is not logged in: run `gh auth login`; checking it');
  if (!subdomain) throw refusal('PREVIEW_TIER2_SUBDOMAIN', 'the workers.dev subdomain is not known here; set FLETCH_PREVIEW_SUBDOMAIN or run on the Mac that provisioned the pool');
  let text;
  try {
    text = io.read(envFile);
  } catch {
    throw refusal('PREVIEW_TIER2_NO_TOKEN', `cannot read ${envFile}; \`pnpm preview token\` writes ${VALUE_ENV} there`);
  }
  const value = parseEnv(text)[VALUE_ENV];
  if (!value) throw refusal('PREVIEW_TIER2_NO_TOKEN', `${envFile} holds no ${VALUE_ENV}; run \`pnpm preview token\` first`);
  const branchSlots = slotWorkers({ slots: inv.slots.filter((s) => s.staging !== true) }).map((w) => w.name);
  const check = await liveCheck(io.fetch, inv.accountId, value, branchSlots, { sleep: io.sleep });
  if (check.problems.length > 0) throw refusal('PREVIEW_TIER2_TOKEN_WRONG', `${VALUE_ENV} ${check.problems.join('; ')}; run \`pnpm preview token\` to bring it back into line`);
  log(`preview: ${VALUE_ENV} reads ${branchSlots.join(', ')}; refused on ${Object.keys(check.denied).join(', ')}`);

  ensureEnvironment(io);
  log(`preview: the ${ENVIRONMENT} environment on ${REPO} deploys from main alone`);
  const values = { FLETCH_PREVIEW_CLOUDFLARE_API_TOKEN: value, CLOUDFLARE_ACCOUNT_ID: inv.accountId, FLETCH_PREVIEW_SUBDOMAIN: subdomain };
  for (const name of SECRET_NAMES) must(io, ['secret', 'set', name, '--repo', REPO, '--env', ENVIRONMENT], { input: values[name] }, 'PREVIEW_TIER2_GH_WRITE', `setting ${name}`);
  log(`preview: set ${SECRET_NAMES.join(', ')} on the ${ENVIRONMENT} environment`);
  must(io, ['workflow', 'run', WORKFLOW, '--ref', 'main', '--repo', REPO, '-f', 'mode=smoke'], {}, 'PREVIEW_TIER2_GH_DISPATCH', `dispatching ${WORKFLOW}`);
  const listed = io.exec('gh', ['run', 'list', '--workflow', WORKFLOW, '--repo', REPO, '--event', 'workflow_dispatch', '--limit', '1', '--json', 'databaseId,url']);
  const run = listed.status === 0 ? (JSON.parse(listed.stdout || '[]')[0] ?? null) : null;
  log(`preview: dispatched ${WORKFLOW}'s smoke on main${run ? `: run ${run.databaseId} ${run.url}` : ` (its run is not listed yet: \`gh run list --workflow ${WORKFLOW}\`)`}`);
  return { environment: ENVIRONMENT, secrets: SECRET_NAMES, run };
}
