// The deploy's qyvr-net key (D-0051), held by the `Vault` as its VAPID key is (`vault/vapid.ts`): an Ed25519 pair made
// inside the deploy on the owner's first join, its private half sealed with AES-GCM under the tenant data key (its own
// AAD, so it opens as nothing else), and used only to sign the three kinds of JWS qyvr-net takes from a member. Nothing
// returns the private key: callers get the public key, its fingerprint and signatures.
import { b64u, encodeText, signingInput, thumbprint } from "./jws.ts";

type DataKey = { ok: true; key: CryptoKey } | { ok: false; code: string; reason: string };
export type NetKeyRefusal = { ok: false; code: "VAULT_LOCKED"; reason: string };
export type PublicKey = { x: string; kid: string };

/** The JWS types the key signs: the join request, an agent assertion and an envelope. Nothing else. */
export const SIGNED_TYPES = ["qyvr-join+jwt", "qyvr-agent-assertion+jwt", "qyvr-envelope+jwt"] as const;
export type SignedType = (typeof SIGNED_TYPES)[number];

export interface NetKeyDeps {
  sql: (query: string, ...bindings: unknown[]) => Array<Record<string, unknown>>;
  dataKey: () => Promise<DataKey>;
  tenant: string;
  now: () => number;
}

type Signer = { ok: true; key: CryptoKey; pub: PublicKey } | NetKeyRefusal;

export class NetKey {
  private readonly deps: NetKeyDeps;
  private signer?: Promise<Signer>;

  constructor(deps: NetKeyDeps) {
    this.deps = deps;
  }

  private aad() {
    return encodeText(`qyvr-net-key:v1:${this.deps.tenant}`);
  }

  /** The public key and fingerprint, or null when no key was made yet. Never makes one. */
  async existing(): Promise<PublicKey | null> {
    const row = this.deps.sql("SELECT public FROM qyvr_net_key WHERE id = 1")[0];
    return row ? { x: String(row.public), kid: await thumbprint(String(row.public)) } : null;
  }

  /** The key, made on first use. */
  async publicKey(): Promise<{ ok: true; key: PublicKey } | NetKeyRefusal> {
    const s = await this.load();
    return s.ok ? { ok: true, key: s.pub } : s;
  }

  /** A compact JWS of one of `SIGNED_TYPES`, with `kid` (or, for a join request, the public `jwk`) in its header. */
  async sign(typ: SignedType, claims: Record<string, unknown>): Promise<{ ok: true; jws: string } | NetKeyRefusal> {
    if (!SIGNED_TYPES.includes(typ)) throw new Error(`the qyvr-net key does not sign ${typ}`);
    const s = await this.load();
    if (!s.ok) return s;
    const header = typ === "qyvr-join+jwt" ? { alg: "EdDSA", typ, jwk: { kty: "OKP", crv: "Ed25519", x: s.pub.x } } : { alg: "EdDSA", typ, kid: s.pub.kid };
    const input = signingInput(header, claims);
    const sig = await crypto.subtle.sign({ name: "Ed25519" }, s.key, encodeText(input));
    return { ok: true, jws: `${input}.${b64u(sig)}` };
  }

  private load() {
    this.signer ??= this.open().then((s) => {
      if (!s.ok) this.signer = undefined;
      return s;
    });
    return this.signer;
  }

  private async open(): Promise<Signer> {
    const k = await this.deps.dataKey();
    if (!k.ok) return { ok: false, code: "VAULT_LOCKED", reason: `${k.code}: ${k.reason}` };
    let row = this.deps.sql("SELECT public, iv, ct FROM qyvr_net_key WHERE id = 1")[0];
    if (!row) {
      const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
      const pkcs8 = new Uint8Array((await crypto.subtle.exportKey("pkcs8", pair.privateKey)) as ArrayBuffer);
      const x = b64u((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: this.aad() }, k.key, pkcs8));
      pkcs8.fill(0);
      // A second first use racing this one keeps whichever row landed first; both then read it back.
      this.deps.sql("INSERT INTO qyvr_net_key (id, public, iv, ct, created_at) VALUES (1, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING", x, iv, ct, this.deps.now());
      row = this.deps.sql("SELECT public, iv, ct FROM qyvr_net_key WHERE id = 1")[0] as Record<string, unknown>;
    }
    let pkcs8: Uint8Array;
    try {
      pkcs8 = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: row.iv as Uint8Array, additionalData: this.aad() }, k.key, row.ct as Uint8Array));
    } catch {
      return { ok: false, code: "VAULT_LOCKED", reason: "the qyvr-net key does not open under this tenant's key" };
    }
    try {
      const key = await crypto.subtle.importKey("pkcs8", pkcs8, { name: "Ed25519" }, false, ["sign"]);
      const x = String(row.public);
      return { ok: true, key, pub: { x, kid: await thumbprint(x) } };
    } finally {
      pkcs8.fill(0);
    }
  }
}
