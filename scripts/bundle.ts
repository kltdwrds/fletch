// `pnpm bundle`: the agent through `wrangler deploy --dry-run` (scripts/lib/bundle.ts). It proves the Worker bundles and
// uploads nothing; the proof of a real deploy is the owner's own `pnpm self-host`. Exits 1 when it does not bundle.
import { AGENT_PACKAGE, bundleAgent } from "./lib/bundle.ts";

const result = bundleAgent();
if (!result.ok) console.error(result.out.trim().split("\n").slice(-30).join("\n"));
console.log(`bundle: ${AGENT_PACKAGE} ${result.ok ? `bundled (${result.scripts.join(", ")})` : "FAILED"}`);
if (!result.ok) process.exitCode = 1;
