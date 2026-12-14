# Dependency advisories

`pnpm audit` on main listed 50 advisories on 2026-12-10 (1 critical, 18 high, 24 moderate, 7 low), all in
transitive packages. None reaches a code path the staging Worker runs. The `overrides` in `pnpm-workspace.yaml`
raise every one to a fixed version, so `pnpm audit` reports none. This page says what the Worker ships, why each
floor is safe, and when to remove it.

## When

- `pnpm audit` or a Dependabot alert reports an advisory.
- A dependency upgrade (`agents`, `@earendil-works/pi-ai`, `@cloudflare/computer`, `wrangler`, `vitest`) lands:
  an override may no longer be needed.

## What the Worker ships

The staging Worker is one bundle from `wrangler deploy --dry-run` (`scripts/lib/bundle.ts`, the same conditions as
`scripts/preview-plan.mjs`). Its esbuild metafile lists every input file, so a package either ships or it does not.
Of the flagged packages, only two ship, and neither path runs:

| Package | Pulled in by | In the Worker bundle | Advisories |
| --- | --- | --- | --- |
| @modelcontextprotocol/client 2.0.0 | `agents` (peer, pinned) | Yes, the client, its Workers validator and `@modelcontextprotocol/core`, which the client pins to its own version. Nothing in `packages/agent/src` adds an MCP server, so the OAuth and transport code never runs. | 2: GHSA-6qxp-vccf-f47h (high), GHSA-6prh-2h8m-c8cw |
| @modelcontextprotocol/sdk 1.30.0 | `agents` (peer, pinned), `@google/genai` | Only `types.js` (schemas). The flagged transports, OAuth client, tasks and bearer auth are not bundled. | 6: GHSA-f897-62hf-6gxq, -6qxp-vccf-f47h, -22jm-h49p-29qw, -46jr-4wx8-v453 (high); -6prh-2h8m-c8cw, -rvq5-wwqv-78pq |
| @modelcontextprotocol/server 2.0.0 | `agents` | No | 4: GHSA-f897-62hf-6gxq, -46jr-4wx8-v453, -jm63-cq47-j5jp (high); -rvq5-wwqv-78pq |
| body-parser 2.3.0 | the MCP SDK's express server | No | 1 high: GHSA-27r3-jxmh-p828 |
| hono 4.13.13, @hono/node-server 2.1.5 | the MCP SDK's server | No | hono: 5 (1 low, 4 moderate); node-server: 2 moderate |
| fast-uri 3.1.8 | ajv, under the MCP SDK | No | 4 (2 low, 2 moderate) |
| undici 7.29.x | `openai` (pi-ai), miniflare (wrangler), guarded-fetch (just-bash) | No | 18 (6 high, 9 moderate, 3 low) |
| ws 8.21/8.22 | `@google/genai`, `openai`, miniflare | No | 1 high: GHSA-37g9-w4hg-h9qr |
| fast-xml-parser 5.11.2 | just-bash (`agents`, `@cloudflare/computer`) | No | 2 (low, moderate) |
| cross-spawn 7.0.6 | the MCP client and SDK (stdio transport) | No; Windows only besides | 3: GHSA-ghv9-86vm-4v8m (critical), -w3gc-668g-rf8f, -m6qr-m48x-3xhh (high) |
| @vitest/mocker 4.1.11 | `vitest` | No; the test runner | 2 moderate: GHSA-qxg6-89mg-rqv8, -xp26-3454-mjgp |

The packages that do not ship run on a laptop, an orb or a CI runner: wrangler's local runtime, the test runner, and
the provider SDKs' Node paths. There the risk is a hostile server answering a request (undici, ws), which the
hermetic test lane's deny-all network already rules out for the tests.

## The floors

Each override in `pnpm-workspace.yaml` names the versions below the fix (`pkg@<fixed`). pnpm applies it to every
dependent whose range allows one of those versions, even a broad range such as `^4.0.0`, and replaces that range
with the override's target. The targets are caret ranges from the fixed version (`^fixed`), so a replaced range stays
in its major and newer minors still resolve; a tilde target would hold those dependents at one minor. `vitest` is a
direct bump to 4.1.12. When to remove each:

- `@modelcontextprotocol/sdk`, `/client`, `/server`: `agents` 0.28.0 pins them as peers (1.30.0, 2.0.0, 2.0.0).
  `agents` 0.29.0 pins sdk 1.32.1 and client and server 2.3.1, all at or past the fixes (1.32.0 and 2.3.0), so the
  floors go with that upgrade. The sdk floor chooses 1.32.2 today; without it the sdk resolves to agents' 1.32.1.
- `body-parser`, `hono`, `@hono/node-server`, `fast-uri`, `cross-spawn`, `fast-xml-parser`: the ranges their parents
  declare already accept the fix (just-bash 3.6.0 declares fast-xml-parser ^5.10.1, for example), so the floors go
  once the lockfile holds the fixed versions without them.
- `undici`: guarded-fetch 0.1.3 (through just-bash 3.6.0) pins 7.29.0 and miniflare in `wrangler` 4.149.0 pins
  7.29.1. guarded-fetch 0.2.0 (through just-bash 3.6.4) pins 7.30.1 and miniflare in `wrangler` 4.172.1 pins 7.30.2.
- `ws`: miniflare in `wrangler` 4.149.0 pins 8.21.0; miniflare in `wrangler` 4.172.1 pins 8.23.1.

Five floors go past an exact pin: the three MCP packages, and undici and ws inside miniflare. Miniflare is the local
runtime behind `pnpm dev`, `pnpm smoke` and `getPlatformProxy` in `scripts/preview-pool.mjs`, and CI never starts it,
so a floor that moves it is proven only by a `pnpm smoke` pass.

## Steps

1. On a clean checkout of main, run `pnpm install --frozen-lockfile`, then `pnpm audit` to list what is open.
2. For each flagged package, `pnpm why -r <package>` names what pulls it in.
3. Bundle the Worker with a metafile, from `packages/agent`, with no credential in the environment:

   ```sh
   WRANGLER_BUILD_CONDITIONS=development,workerd,worker,browser pnpm exec wrangler deploy --dry-run --config wrangler.jsonc --outdir /tmp/fletch-bundle --metafile /tmp/fletch-meta.json
   jq -r '.inputs | keys[]' /tmp/fletch-meta.json | sed -nE 's#.*node_modules/\.pnpm/[^/]+/node_modules/((@[^/]+/)?[^/]+)/.*#\1#p' | sort -u
   ```

   A package missing from that list does not ship. A package on it ships, and the advisory needs its code path
   checked against `packages/agent/src`.
4. Add the floor to `overrides` in `pnpm-workspace.yaml` as `'<package>@<fixed': ^<fixed>` inside the parent's
   major, with a comment saying who pulls it in, then `pnpm install` and `pnpm audit` again.
5. Prove it: `pnpm check`, `pnpm bundle`, `pnpm test` under `env -i` (the hermetic lane refuses a credential), and
   `pnpm smoke`, which boots the bundle in the local runtime and walks the signed-in app.
6. When the parent upgrade lands, delete the floor, `pnpm install`, and check that `pnpm audit` still reports none.
