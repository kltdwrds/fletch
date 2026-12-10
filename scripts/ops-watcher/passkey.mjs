// A software passkey: the WebAuthn answers a browser's authenticator gives, built with WebCrypto alone, so the
// watcher can sign in to a fletch deploy with no browser. One ES256 key, attestation "none", user present and
// verified, a sign counter that stays 0. The key arrives as PKCS#8 base64 from a Worker secret and never leaves.
const enc = new TextEncoder();

export const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const sha256 = async (bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const UP = 0x01;
const UV = 0x04;
const AT = 0x40;

/** The passkey a PKCS#8 base64 P-256 key stands for; its credential id is the hash of its public point. */
export async function loadPasskey(pkcs8) {
  const privateKey = await crypto.subtle.importKey('pkcs8', fromB64(pkcs8), { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
  const jwk = await crypto.subtle.exportKey('jwk', privateKey);
  const x = fromB64(jwk.x);
  const y = fromB64(jwk.y);
  const id = await sha256(concat(x, y));
  return { privateKey, x, y, id };
}

/** The public key as a COSE EC2 map: kty 2, alg -7 (ES256), crv 1 (P-256), then x and y. */
const coseKey = (key) => concat(Uint8Array.of(0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20), key.x, Uint8Array.of(0x22, 0x58, 0x20), key.y);

async function authenticatorData(rpId, flags, attested = new Uint8Array()) {
  return concat(await sha256(enc.encode(rpId)), Uint8Array.of(flags), new Uint8Array(4), attested);
}

const clientData = (type, challenge, origin) => enc.encode(JSON.stringify({ type, challenge, origin, crossOrigin: false }));

/** ECDSA's raw r||s as the DER sequence WebAuthn carries. */
export function derSignature(raw) {
  const int = (bytes) => {
    let i = 0;
    while (i < bytes.length - 1 && bytes[i] === 0) i += 1;
    const trimmed = bytes.subarray(i);
    const body = trimmed[0] & 0x80 ? concat(Uint8Array.of(0), trimmed) : trimmed;
    return concat(Uint8Array.of(0x02, body.length), body);
  };
  const body = concat(int(raw.subarray(0, 32)), int(raw.subarray(32)));
  return concat(Uint8Array.of(0x30, body.length), body);
}

/** The RegistrationResponseJSON for a challenge, as a page hands it to `/login/register/verify`. */
export async function register(key, { rpId, origin, challenge }) {
  const attested = concat(new Uint8Array(16), Uint8Array.of(0, key.id.length), key.id, coseKey(key));
  const authData = await authenticatorData(rpId, UP | UV | AT, attested);
  // CBOR: { "fmt": "none", "attStmt": {}, "authData": bytes }.
  const attestationObject = concat(
    Uint8Array.of(0xa3, 0x63),
    enc.encode('fmt'),
    Uint8Array.of(0x64),
    enc.encode('none'),
    Uint8Array.of(0x67),
    enc.encode('attStmt'),
    Uint8Array.of(0xa0, 0x68),
    enc.encode('authData'),
    Uint8Array.of(0x58, authData.length),
    authData,
  );
  const id = b64u(key.id);
  return {
    id,
    rawId: id,
    type: 'public-key',
    authenticatorAttachment: 'platform',
    clientExtensionResults: {},
    response: { clientDataJSON: b64u(clientData('webauthn.create', challenge, origin)), attestationObject: b64u(attestationObject), transports: ['internal'] },
  };
}

/** The AuthenticationResponseJSON for a challenge, as a page hands it to `/login/verify`. */
export async function authenticate(key, { rpId, origin, challenge }) {
  const authData = await authenticatorData(rpId, UP | UV);
  const client = clientData('webauthn.get', challenge, origin);
  const signed = concat(authData, await sha256(client));
  const raw = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key.privateKey, signed));
  const id = b64u(key.id);
  return {
    id,
    rawId: id,
    type: 'public-key',
    authenticatorAttachment: 'platform',
    clientExtensionResults: {},
    response: { clientDataJSON: b64u(client), authenticatorData: b64u(authData), signature: b64u(derSignature(raw)) },
  };
}
