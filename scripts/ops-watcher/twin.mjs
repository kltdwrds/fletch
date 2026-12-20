// The UAT twin: a Worker that holds the code staging runs and a tenant of its own, with no public address, so the
// watcher can sign in to it (uat.mjs). It is made and refreshed over the Cloudflare API: read staging's uploaded
// module and the version it serves, then upload the same module under the twin's name with the twin's own bucket,
// index, objects and secrets. `syncTwin` takes the API as one function, so a connector, a script or a test drives
// it. It reads no secret of staging's and returns none: the twin's are minted here on its first upload, and the
// two the watcher needs go straight into the watcher's own secrets. Every refusal comes before the first write. The
// twin says which commit it holds only after a read-back proves it serves staging's code and has no workers.dev
// address. A run by hand also proves it has no custom domain; the watcher's own refresh (`refreshOnly`) cannot read
// that list on its token and does not look. A zone route is a way in that no run looks for.
export const TWIN = 'fletch-uat';
export const TWIN_BUCKET = 'fletch-uat-agent';
export const TWIN_INDEX = 'fletch-uat-memory';
/** What the twin answers for its commit until its code is proven to be staging's; no check takes it for a commit. */
export const UNPROVEN = 'unproven';
const TEXT_MODULE = /^(application\/javascript(\+module)?|text\/(javascript|plain))\b/i;

/** The parts of a `content/v2` answer (multipart text): each module's name, content type and source. */
export function modulesOf(text) {
  const boundary = text.slice(0, text.indexOf('\r\n'));
  if (!boundary.startsWith('--')) throw new Error('twin: the script content is not multipart');
  return text
    .split(boundary)
    .slice(1, -1)
    .map((part) => {
      const cut = part.indexOf('\r\n\r\n');
      const head = part.slice(0, cut);
      const name = /filename="([^"]+)"/.exec(head)?.[1];
      const type = /content-type:\s*([^\r\n]+)/i.exec(head)?.[1]?.trim();
      if (!name || !type) throw new Error('twin: a module part has no name or type');
      // The content arrives as text, so only a text module survives the copy byte for byte.
      if (!TEXT_MODULE.test(type)) throw new Error(`twin: a module it cannot copy as text: ${name} (${type})`);
      return { name, type, source: part.slice(cut + 4, -2) };
    });
}

/**
 * The object classes the twin gives a namespace of its own: the ones staging binds. Staging's exports say how each
 * stores its data, and the twin can only make sqlite ones. An exported class with no binding gets no namespace on
 * either side, so the same list is read from staging and from the twin and a refresh migrates only what is new.
 */
export function classesOf(resources) {
  const exported = resources.script_runtime?.exports ?? {};
  const bound = [...new Set(resources.bindings.filter((b) => b.type === 'durable_object_namespace').map((b) => b.class_name))].sort();
  for (const name of bound) {
    const e = exported[name];
    if (e?.type !== 'durable-object') throw new Error(`twin: staging binds an object class its version does not export: ${name}`);
    if (e.storage !== 'sqlite') throw new Error(`twin: ${name} is not a sqlite object`);
  }
  return bound;
}

/**
 * Upload metadata for the twin from staging's version `resources`. `existing` is the twin as it stands (`null` on
 * its first upload, else `{ tag, classes, secrets }`); `minted` holds the secrets of a first upload. A binding or a change
 * this cannot carry over throws, so a refresh never half-copies staging.
 */
export function twinMetadata(resources, mainModule, existing, minted = {}) {
  const bindings = [];
  for (const b of resources.bindings) {
    if (b.type === 'plain_text') bindings.push({ type: b.type, name: b.name, text: b.name === 'TENANT_ID' ? TWIN : b.text });
    else if (b.type === 'durable_object_namespace') bindings.push({ type: b.type, name: b.name, class_name: b.class_name });
    else if (b.type === 'r2_bucket') bindings.push({ type: b.type, name: b.name, bucket_name: TWIN_BUCKET });
    else if (b.type === 'vectorize') bindings.push({ type: b.type, name: b.name, index_name: TWIN_INDEX });
    // Account bindings that name no resource of staging's own: the twin gets its own of the same (staging's `--paid`).
    else if (b.type === 'ai' || b.type === 'worker_loader' || b.type === 'images') bindings.push({ type: b.type, name: b.name });
    else if (b.type === 'secret_text') {
      if (!existing && !minted[b.name]) throw new Error(`twin: no value minted for the secret ${b.name}`);
      if (!existing) bindings.push({ type: b.type, name: b.name, text: minted[b.name] });
      else if (!existing.secrets.includes(b.name)) throw new Error(`twin: staging has a secret the twin lacks: ${b.name}`);
    } else throw new Error(`twin: a binding of a kind it cannot copy: ${b.type} ${b.name}`);
  }
  const classes = classesOf(resources);
  const added = existing ? classes.filter((c) => !existing.classes.includes(c)) : classes;
  const gone = existing ? existing.classes.filter((c) => !classes.includes(c)) : [];
  if (gone.length) throw new Error(`twin: staging dropped an object class the twin still has: ${gone.join(', ')}`);
  if (existing && !/^v\d+$/.test(String(existing.tag))) throw new Error('twin: the twin has no migration tag this can count from');
  const tag = existing ? Number(existing.tag.slice(1)) : 0;
  return {
    main_module: mainModule,
    compatibility_date: resources.script_runtime.compatibility_date,
    compatibility_flags: resources.script_runtime.compatibility_flags ?? [],
    bindings,
    observability: { enabled: true, head_sampling_rate: 1, logs: { enabled: true, invocation_logs: true } },
    ...(existing ? { keep_bindings: ['secret_text'] } : {}),
    ...(added.length ? { migrations: { ...(existing ? { old_tag: existing.tag } : {}), new_tag: `v${tag + 1}`, new_sqlite_classes: added } } : {}),
  };
}

const mint = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const NOT_FOUND = 404;

const missing = (e) => {
  if (e?.status === NOT_FOUND) return null;
  throw e;
};

// Cloudflare's own error code for a version that was just made and cannot be read yet. It need not come as a 404,
// and wrangler waits on this same code after its own uploads.
const VERSION_NOT_READY = 100146;

const notReadable = (e) => (e?.codes?.includes(VERSION_NOT_READY) ? null : missing(e));

/** The `resources` of the one version a Worker serves. */
async function served(api, name) {
  const { deployments } = await api({ method: 'GET', path: `/workers/scripts/${name}/deployments` });
  const serving = deployments?.[0]?.versions ?? [];
  if (serving.length !== 1) throw new Error(`twin: ${name} is not serving exactly one version`);
  return (await api({ method: 'GET', path: `/workers/scripts/${name}/versions/${serving[0].version_id}` })).resources;
}

// How long the proof waits for an upload to show: Cloudflare's deployment list trails an upload by a few seconds.
// Ten reads, two seconds apart.
const SHOWN_TRIES = 10;
const SHOWN_WAIT_MS = 2000;

async function assertNoDomain(api) {
  const domains = await api({ method: 'GET', path: `/workers/domains?service=${TWIN}` });
  if (domains.length > 0) throw new Error('twin: the twin has a custom domain');
}

/**
 * Make the twin, or bring it level with staging. `api({ method, path, body, raw })` calls the Cloudflare API under
 * `/accounts/{id}` and returns `result` (the whole answer with `raw`, which the script content needs, as text); a
 * `body` is JSON or a `FormData`; an HTTP error throws with its `status` and, where the caller has them, Cloudflare's
 * error `codes` as numbers. `staging` and `watcher` are Worker names; `mainModule` names the entry module when
 * staging has several; `wait(ms)` is the pause between reads of an upload that has not shown yet (a test passes its
 * own). With `refreshOnly` it refuses, before any write, a twin that is not there: the watcher's own refresh
 * (refresh.mjs) never makes one, so it never mints keys or writes the watcher's secrets. A `refreshOnly` run also
 * leaves out the custom-domain read: Cloudflare refused it to the watcher's token, which is scoped to single
 * Workers (its API reference gives the list, and attaching a domain, to account-wide Workers permissions only; the
 * refusal of the read was seen live, the attach was not tried). So a refresh-only run does not know whether the twin
 * has a custom domain. It still turns the workers.dev address off and reads that back. A run by hand keeps both
 * domain checks. Returns names and commits only.
 */
export async function syncTwin(api, { staging, watcher, mainModule, refreshOnly = false, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  if (new Set([staging, watcher, TWIN]).size !== 3) throw new Error('twin: staging, the watcher and the twin must be three Workers');
  // Code and bindings come from the one version that serves all of staging's traffic.
  const resources = await served(api, staging);
  const etag = resources.script?.etag;
  if (!etag) throw new Error("twin: staging's version has no code etag to prove the copy against");
  const modules = modulesOf(await api({ method: 'GET', path: `/workers/scripts/${staging}/content/v2`, raw: true }));
  const main = mainModule ?? (modules.length === 1 ? modules[0].name : null);
  if (!modules.some((m) => m.name === main)) throw new Error('twin: staging has several modules; name the main one');

  // Only a plain "no such Worker" means a first make: anything else must not mint new keys over a twin that stands.
  const settings = await api({ method: 'GET', path: `/workers/scripts/${TWIN}/settings` }).catch(missing);
  if (!settings && refreshOnly) throw new Error('twin: there is no twin to refresh; make it by hand (runbook step 8)');
  let existing = null;
  if (settings) {
    const listed = (await api({ method: 'GET', path: '/workers/scripts' })).find((s) => s.id === TWIN);
    existing = { tag: listed?.migration_tag, classes: settings.bindings.filter((b) => b.type === 'durable_object_namespace').map((b) => b.class_name), secrets: settings.bindings.filter((b) => b.type === 'secret_text').map((b) => b.name) };
  }
  const minted = {};
  if (!existing) for (const b of resources.bindings) if (b.type === 'secret_text') minted[b.name] = mint();
  if (!existing && !minted.SETUP_TOKEN) throw new Error('twin: staging has no setup token secret, so the watcher could not register');
  // Every refusal comes before the first write, a custom domain on a twin that stands among them.
  const metadata = twinMetadata(resources, main, existing, minted);
  if (existing && !refreshOnly) await assertNoDomain(api);
  if (!existing) {
    const buckets = await api({ method: 'GET', path: '/r2/buckets' });
    if (!buckets.buckets.some((b) => b.name === TWIN_BUCKET)) await api({ method: 'POST', path: '/r2/buckets', body: { name: TWIN_BUCKET } });
    const indexes = await api({ method: 'GET', path: '/vectorize/v2/indexes' });
    if (!indexes.some((i) => i.name === TWIN_INDEX)) await api({ method: 'POST', path: '/vectorize/v2/indexes', body: { name: TWIN_INDEX, config: { dimensions: 768, metric: 'cosine' } } });
    // The watcher's half goes first, so a failed upload leaves nothing only the twin knows: the twin's setup token
    // for the first passkey, and a passkey key of the watcher's own.
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const pkcs8 = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey))));
    await api({ method: 'PUT', path: `/workers/scripts/${watcher}/secrets`, body: { name: 'UAT_SETUP', text: minted.SETUP_TOKEN, type: 'secret_text' } });
    await api({ method: 'PUT', path: `/workers/scripts/${watcher}/secrets`, body: { name: 'UAT_PASSKEY', text: pkcs8, type: 'secret_text' } });
  }
  // Each upload gives its version a tag of its own, so a proof can tell that version from any other.
  const upload = async (meta) => {
    const tag = crypto.randomUUID();
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify({ ...meta, annotations: { 'workers/tag': tag } })], { type: 'application/json' }));
    for (const m of modules) form.append(m.name, new Blob([m.source], { type: m.type }), m.name);
    await api({ method: 'PUT', path: `/workers/scripts/${TWIN}`, body: form });
    return tag;
  };
  // The list of what the twin serves can trail an upload: it may still name what it named before, or nothing for
  // a twin just made, and a version just made can read as missing. So the proof waits for the version that wears
  // its upload's tag, and holds that one against staging's: no other version is taken for the copy, or for a
  // mismatch. `which` names the upload in the message, because only the second leaves a commit.
  const sameCode = async (which, tag) => {
    const others = new Set();
    for (let tries = 0; tries < SHOWN_TRIES; tries++) {
      if (tries) await wait(SHOWN_WAIT_MS);
      const list = await api({ method: 'GET', path: `/workers/scripts/${TWIN}/deployments` }).catch(missing);
      const ids = (list?.deployments?.[0]?.versions ?? []).map((v) => v.version_id);
      let mine = null;
      for (const id of ids.filter((id) => !others.has(id))) {
        const version = await api({ method: 'GET', path: `/workers/scripts/${TWIN}/versions/${id}` }).catch(notReadable);
        if (version?.annotations?.['workers/tag'] === tag) mine = version;
        else if (version) others.add(id);
      }
      if (!mine) continue;
      if (ids.length !== 1) throw new Error(`twin: ${TWIN} is not serving exactly one version`);
      if (mine.resources.script?.etag !== etag) throw new Error(`twin: after its ${which} upload the twin's code is not the code staging serves`);
      return;
    }
    throw new Error(`twin: the twin's ${which} upload did not show as its serving version`);
  };
  // The first upload wears no commit, so a twin that fails a proof below never passes for staging's commit.
  const commit = resources.bindings.find((b) => b.type === 'plain_text' && b.name === 'DEPLOY_COMMIT')?.text ?? null;
  const unlabelled = metadata.bindings.map((b) => (b.name === 'DEPLOY_COMMIT' ? { ...b, text: UNPROVEN } : b));
  const first = await upload({ ...metadata, bindings: unlabelled });
  await api({ method: 'POST', path: `/workers/scripts/${TWIN}/subdomain`, body: { enabled: false, previews_enabled: false } });

  // Proof, read back: no public address, and the same code as the version staging serves.
  const address = await api({ method: 'GET', path: `/workers/scripts/${TWIN}/subdomain` });
  if (address.enabled !== false || address.previews_enabled !== false) throw new Error('twin: the twin still has a workers.dev address');
  if (!refreshOnly) await assertNoDomain(api);
  await sameCode('first', first);
  if (commit) {
    // Proven: the same modules again, now with the commit, the secrets kept and nothing left to migrate.
    const { migrations: _done, ...rest } = metadata;
    const second = await upload({ ...rest, bindings: metadata.bindings.filter((b) => b.type !== 'secret_text'), keep_bindings: ['secret_text'] });
    await sameCode('second', second);
  }
  return { twin: TWIN, first: !existing, commit, modules: modules.map((m) => m.name), migration: metadata.migrations?.new_tag ?? null, sameCode: true };
}
