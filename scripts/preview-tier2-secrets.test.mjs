import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ENVIRONMENT, REPO, SECRET_NAMES, tier2Secrets, WORKFLOW } from './preview-tier2-secrets.mjs';

// `pnpm preview tier2 secrets` against fakes of `gh`, the .env and Cloudflare's API. The slot token is planted and
// obvious; each test greps what the fakes recorded (argv, logs, every URL and body) for it and for the subdomain, so a
// value printed or passed as an argument fails it.
const ACCT = 'a'.repeat(32);
const SUB = 'planted-sub-7q';
const VALUE = 'FAKE-SLOT-TOKEN-VALUE-0123';
const ENV_FILE = '/home/kyle/Development/qyvr/.env';
const TAG = (n) => String(n).repeat(32).slice(0, 32);
const INV = { accountId: ACCT, slots: [1, 2, 3].map((n) => ({ n, name: `fletch-pv-${n}`, ...(n === 1 ? { staging: true } : {}), resources: [{ kind: 'worker', name: `fletch-pv-${n}`, tag: TAG(n) }] })) };

/** `reaches` is what the token's bearer may read; `policies` the environment's branch policies before the run. */
function fakes({ fail = [], env = `OTHER=1\nFLETCH_PREVIEW_CLOUDFLARE_API_TOKEN=${VALUE}\n`, reaches = ['fletch-pv-1', 'fletch-pv-2', 'fletch-pv-3'], policies = [] } = {}) {
  const s = { exec: [], fetch: [], logs: [], secrets: {}, policies: [...policies], environment: null };
  const res = (status) => ({ status, json: async () => ({}) });
  s.io = {
    sleep: async () => {},
    read: (file) => {
      if (env === null || file !== ENV_FILE) throw new Error('ENOENT');
      return env;
    },
    exec: (file, args, { input } = {}) => {
      s.exec.push({ argv: [file, ...args], input });
      const key = `${file} ${args.slice(0, 2).join(' ')}`;
      if (fail.some((f) => key.startsWith(f))) return { status: 1, stdout: '', stderr: 'planted failure' };
      const path = args.find((a) => a.startsWith('repos/')) ?? '';
      if (args[0] === 'api' && args.includes('PUT')) s.environment = JSON.parse(input);
      else if (args[0] === 'api' && args.includes('POST')) s.policies.push(JSON.parse(input));
      else if (args[0] === 'api' && path.endsWith('/deployment-branch-policies')) return { status: 0, stdout: JSON.stringify({ branch_policies: s.policies }), stderr: '' };
      if (args[0] === 'secret') s.secrets[`${args[2]}@${args[args.indexOf('--env') + 1]}`] = input;
      if (args[0] === 'run') return { status: 0, stdout: JSON.stringify([{ databaseId: 7, url: `https://github.com/${REPO}/actions/runs/7` }]), stderr: '' };
      return { status: 0, stdout: '', stderr: '' };
    },
    fetch: async (url, { headers = {} } = {}) => {
      s.fetch.push({ url, headers });
      const m = url.match(/workers\/scripts\/([^/]+)\/settings$/);
      return res(headers.authorization === `Bearer ${VALUE}` && m && reaches.includes(m[1]) ? 200 : 403);
    },
  };
  s.run = () => tier2Secrets({ inv: INV, subdomain: SUB, envFile: ENV_FILE, io: s.io, log: (l) => s.logs.push(l) });
  return s;
}

/** No planted value in any argv, any log, or any URL. */
function noLeak(s) {
  const said = [...s.exec.map((e) => e.argv.join(' ')), ...s.logs, ...s.fetch.map((f) => f.url)].join('\n');
  for (const v of [VALUE, SUB]) assert.ok(!said.includes(v), `a value was printed or passed as an argument: ${v}`);
}
const refused = (code) => (e) => e.code === code || assert.fail(`expected ${code}, got ${e.code}: ${e.message}`);

describe('tier 2: pnpm preview tier2 secrets', () => {
  it('limits the environment to main, sets its three secrets on stdin, and dispatches the smoke', async () => {
    const s = fakes();
    const out = await s.run();
    assert.deepEqual(s.environment, { deployment_branch_policy: { protected_branches: false, custom_branch_policies: true } });
    assert.deepEqual(s.policies, [{ name: 'main', type: 'branch' }]);
    assert.deepEqual(s.secrets, { [`FLETCH_PREVIEW_CLOUDFLARE_API_TOKEN@${ENVIRONMENT}`]: VALUE, [`CLOUDFLARE_ACCOUNT_ID@${ENVIRONMENT}`]: ACCT, [`FLETCH_PREVIEW_SUBDOMAIN@${ENVIRONMENT}`]: SUB });
    assert.ok(!s.exec.some((e) => e.argv[1] === 'secret' && !e.argv.includes('--env')), 'no repository-wide secret');
    assert.ok(s.exec.some((e) => e.argv.join(' ') === `gh workflow run ${WORKFLOW} --ref main --repo ${REPO} -f mode=smoke`));
    assert.deepEqual(out.secrets, SECRET_NAMES);
    assert.equal(out.run.databaseId, 7);
    // The token is tried on the branch slots, never needed on staging's.
    assert.ok(s.fetch.some((f) => f.url.endsWith('fletch-pv-2/settings')) && !s.fetch.some((f) => f.url.endsWith('fletch-pv-1/settings')));
    noLeak(s);
  });

  it('a second run keeps the one main policy and adds none', async () => {
    const s = fakes({ policies: [{ name: 'main', type: 'branch' }] });
    await s.run();
    assert.deepEqual(s.policies, [{ name: 'main', type: 'branch' }]);
    assert.ok(!s.exec.some((e) => e.argv.includes('POST')));
  });

  it('refuses an environment that also deploys from another branch, setting no secret', async () => {
    const s = fakes({ policies: [{ name: 'main', type: 'branch' }, { name: 'claude/*', type: 'branch' }] });
    await assert.rejects(s.run(), refused('PREVIEW_TIER2_ENVIRONMENT_WIDE'));
    assert.deepEqual(s.secrets, {});
    noLeak(s);
  });

  it('refuses a token that misses a branch slot or reaches production, before touching GitHub', async () => {
    for (const reaches of [['fletch-pv-2'], ['fletch-pv-2', 'fletch-pv-3', 'qyvr-dev']]) {
      const s = fakes({ reaches });
      await assert.rejects(s.run(), refused('PREVIEW_TIER2_TOKEN_WRONG'));
      assert.equal(s.environment, null);
      assert.deepEqual(s.secrets, {});
      noLeak(s);
    }
  });

  it('refuses by code with no gh login, no .env or no token in it, and never dispatches after a failed write', async () => {
    for (const [opts, code] of [
      [{ fail: ['gh auth'] }, 'PREVIEW_TIER2_GH_LOGIN'],
      [{ env: null }, 'PREVIEW_TIER2_NO_TOKEN'],
      [{ env: 'OTHER=1\n' }, 'PREVIEW_TIER2_NO_TOKEN'],
      [{ fail: ['gh api'] }, 'PREVIEW_TIER2_GH_ENVIRONMENT'],
      [{ fail: ['gh secret'] }, 'PREVIEW_TIER2_GH_WRITE'],
      [{ fail: ['gh workflow'] }, 'PREVIEW_TIER2_GH_DISPATCH'],
    ]) {
      const s = fakes(opts);
      await assert.rejects(s.run(), refused(code), code);
      if (code !== 'PREVIEW_TIER2_GH_DISPATCH') assert.ok(!s.exec.some((e) => e.argv[1] === 'workflow'), code);
      noLeak(s);
    }
  });
});
