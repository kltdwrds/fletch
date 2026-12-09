// The agent script through `wrangler deploy --dry-run`: it bundles, and nothing is uploaded. `pnpm bundle`
// (scripts/bundle.ts) runs it, and CI runs that on a code diff.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hermeticEnv } from "./hermetic-env.ts";
import { root } from "./repo-root.ts";

/** The agent: the one Worker package, its config read by `wrangler types` and the dry-run bundle. */
export const AGENT_PACKAGE = "packages/agent";

export interface BundleResult {
  ok: boolean;
  /** The bundled script's file names, empty when wrangler failed. */
  scripts: string[];
  /** wrangler's whole output. */
  out: string;
}

/** Bundles the agent with `wrangler deploy --dry-run` into a scratch directory, removed after. Uploads nothing. */
export function bundleAgent(base = root): BundleResult {
  const outdir = mkdtempSync(join(tmpdir(), "fletch-bundle-"));
  try {
    // The workspace's @qyvr/* packages export their sources under the `development` condition (dist is built only
    // for publishing), so the bundle asks for it besides wrangler's own conditions. The environment is the hermetic
    // lane's, so no credential reaches wrangler.
    const env = { ...hermeticEnv(), WRANGLER_BUILD_CONDITIONS: "development,workerd,worker,browser" };
    const res = spawnSync("pnpm", ["exec", "wrangler", "deploy", "--dry-run", "--config", "wrangler.jsonc", "--outdir", outdir], {
      cwd: join(base, AGENT_PACKAGE),
      env,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    const scripts = res.status === 0 ? readdirSync(outdir).filter((f) => f.endsWith(".js")) : [];
    return { ok: scripts.length > 0, scripts, out: `${res.stdout ?? ""}${res.stderr ?? ""}` };
  } finally {
    rmSync(outdir, { recursive: true, force: true });
  }
}
