// What a deploy's Env holds beyond `wrangler.jsonc` (worker-configuration.d.ts is generated from it):
// the master key, a Worker secret `pnpm self-host` sets and config never holds, and the two paid-plan
// bindings a deploy may add. Each is optional so a config without it still types; the agent refuses
// the feature it backs with a code (`code/egress.ts`, `attachments/wiring.ts`, `@qyvr/host-cloudflare`'s keys).
interface Env {
  /** 32 random bytes, base64url: wraps the tenant's data key (`hostOf(env).keys`). */
  MASTER_KEY?: string;
  /** The token in the `/login?setup=` link that creates the first passkey: a Worker secret, never config. */
  SETUP_TOKEN?: string;
  /** The commit the deploy was made from, echoed by `/health`; `pnpm preview` sets it, a deploy without it answers null. */
  DEPLOY_COMMIT?: string;
  /** The qyvr-net gateway's https origin (D-0051), such as https://net.qyvr.dev; unset, qyvr-net is refused by name. */
  QYVR_NET_GATEWAY?: string;
  /** Code Mode's Worker Loader (M25.5). */
  LOADER?: WorkerLoader;
  /** Cloudflare Images (M24.4): HEIC to JPEG. */
  IMAGES?: ImagesBinding;
  /** The document renderer's pandoc container (F56), reached through the host (`hostOf(env).render`). */
  RENDERER?: DurableObjectNamespace;
}
