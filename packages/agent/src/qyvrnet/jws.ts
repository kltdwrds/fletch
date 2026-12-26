// The qyvr-net wire forms (https://net.qyvr.dev/spec/envelope-v1.md): compact JWS over Ed25519, the RFC 7638 thumbprint
// of an Ed25519 key, and the RFC 8785 (JCS) form a message is hashed in. Pure: no key is held and nothing is fetched here.

const enc = new TextEncoder();
const dec = new TextDecoder();

export const b64u = (bytes: Uint8Array | ArrayBuffer): string => {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

export const unb64u = (s: string): Uint8Array<ArrayBuffer> => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

export const b64uJson = (v: unknown) => b64u(enc.encode(JSON.stringify(v)));

/** RFC 8785 canonical JSON, as the gateway's `jcs` computes it: keys sorted, undefined members left out. */
export function jcs(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(jcs).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .sort()
    .filter((k) => o[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${jcs(o[k])}`)
    .join(",")}}`;
}

/** `msg_sha256`: base64url SHA-256 of the JCS form. */
export const jcsHash = async (v: unknown) => b64u(await crypto.subtle.digest("SHA-256", enc.encode(jcs(v))));

/** The RFC 7638 thumbprint of an Ed25519 public key: the key's id (`kid`) everywhere on qyvr-net. */
export const thumbprint = async (x: string) => b64u(await crypto.subtle.digest("SHA-256", enc.encode(`{"crv":"Ed25519","kty":"OKP","x":"${x}"}`)));

export type Jws = { header: Record<string, unknown>; claims: Record<string, unknown>; input: string; sig: string };

/** A compact JWS split and its two JSON parts read, or null when it is not one. Nothing is verified here. */
export function parseJws(jws: unknown): Jws | null {
  if (typeof jws !== "string" || jws.length > 256 * 1024) return null;
  const parts = jws.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(dec.decode(unb64u(parts[0] as string)));
    const claims = JSON.parse(dec.decode(unb64u(parts[1] as string)));
    if (!header || typeof header !== "object" || Array.isArray(header) || !claims || typeof claims !== "object" || Array.isArray(claims)) return null;
    return { header, claims, input: `${parts[0]}.${parts[1]}`, sig: parts[2] as string };
  } catch {
    return null;
  }
}

/** Whether `jws` is signed by the Ed25519 public key `x`; false for anything malformed. */
export async function verifiedBy(jws: Jws, x: string): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey("jwk", { kty: "OKP", crv: "Ed25519", x }, { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "Ed25519" }, key, unb64u(jws.sig), enc.encode(jws.input));
  } catch {
    return false;
  }
}

/** The signing input of a compact JWS; the caller's key signs it. */
export const signingInput = (header: Record<string, unknown>, claims: Record<string, unknown>) => `${b64uJson(header)}.${b64uJson(claims)}`;

export const encodeText = (s: string) => enc.encode(s);
