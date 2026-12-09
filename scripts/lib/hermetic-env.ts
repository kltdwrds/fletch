// The hermetic lane's whole environment: no credential and no account. The hermetic suite refuses to run beside a
// credential (test/support/env-guard.ts); a script that runs it, or the agent's bundle, as a child passes this.

/** No credential and no account: the hermetic lane's whole environment. */
export function hermeticEnv(): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    TMPDIR: process.env.TMPDIR,
    LANG: process.env.LANG ?? "C.UTF-8",
    CI: "1",
    NO_COLOR: "1",
    QYVR_HERMETIC: "1",
    WRANGLER_SEND_METRICS: "false",
  };
}
