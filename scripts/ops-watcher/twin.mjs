// The UAT twin: a Worker that holds the code staging runs and a tenant of its own, with no public address, so the
// watcher can sign in to it (uat.mjs). It is made and refreshed over the Cloudflare API: read staging's uploaded
// module and its latest version, then upload the same module under the twin's name with the twin's own bucket,
// index, objects and secrets. `syncTwin` takes the API as one function, so a connector, a script or a test drives
// it. It reads no secret of staging's and returns none: the twin's are minted here on its first upload, and the
// two the watcher needs go straight into the watcher's own secrets. Every refusal comes before the first write, and
// the run ends by proving the twin holds staging's code and has no public address.
export const TWIN = 'fletch-uat';
export const TWIN_BUCKET = 'fletch-uat-agent';
export const TWIN_INDEX = 'fletch-uat-memory';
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
    else if (b.type === 'ai') bindings.push({ type: b.type, name: b.name });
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

/**
 * Make the twin, or bring it level with staging. `api({ method, path, body, raw })` calls the Cloudflare API under
 * `/accounts/{id}` and returns `result` (the whole answer with `raw`, which the script content needs, as text); a
 * `body` is JSON or a `FormData`; an HTTP error throws with its `status`. `staging` and `watcher` are Worker
 * names; `mainModule` names the entry module when staging has several. Returns names and commits only.
 */
export async function syncTwin(api, { staging, watcher, mainModule }) {
  if (new Set([staging, watcher, TWIN]).size !== 3) throw new Error('twin: staging, the watcher and the twin must be three Workers');
  // Code and bindings come from the one version that serves all of staging's traffic.
  const { deployments } = await api({ method: 'GET', path: `/workers/scripts/${staging}/deployments` });
  const serving = deployments?.[0]?.versions ?? [];
  if (serving.length !== 1) throw new Error('twin: staging is not serving exactly one version');
  const { resources } = await api({ method: 'GET', path: `/workers/scripts/${staging}/versions/${serving[0].version_id}` });
  const modules = modulesOf(await api({ method: 'GET', path: `/workers/scripts/${staging}/content/v2`, raw: true }));
  const main = mainModule ?? (modules.length === 1 ? modules[0].name : null);
  if (!modules.some((m) => m.name === main)) throw new Error('twin: staging has several modules; name the main one');

  // Only a plain "no such Worker" means a first make: anything else must not mint new keys over a twin that stands.
  const settings = await api({ method: 'GET', path: `/workers/scripts/${TWIN}/settings` }).catch((e) => {
    if (e?.status === NOT_FOUND) return null;
    throw e;
  });
  let existing = null;
  if (settings) {
    const listed = (await api({ method: 'GET', path: '/workers/scripts' })).find((s) => s.id === TWIN);
    existing = { tag: listed?.migration_tag, classes: settings.bindings.filter((b) => b.type === 'durable_object_namespace').map((b) => b.class_name), secrets: settings.bindings.filter((b) => b.type === 'secret_text').map((b) => b.name) };
  }
  const minted = {};
  if (!existing) for (const b of resources.bindings) if (b.type === 'secret_text') minted[b.name] = mint();
  if (!existing && !minted.SETUP_TOKEN) throw new Error('twin: staging has no setup token secret, so the watcher could not register');
  // Every refusal comes before the first write.
  const metadata = twinMetadata(resources, main, existing, minted);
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
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  for (const m of modules) form.append(m.name, new Blob([m.source], { type: m.type }), m.name);
  await api({ method: 'PUT', path: `/workers/scripts/${TWIN}`, body: form });
  await api({ method: 'POST', path: `/workers/scripts/${TWIN}/subdomain`, body: { enabled: false, previews_enabled: false } });

  // Proof, read back: no public address, and the same code as the version staging serves.
  const address = await api({ method: 'GET', path: `/workers/scripts/${TWIN}/subdomain` });
  if (address.enabled !== false || address.previews_enabled !== false) throw new Error('twin: the twin still has a workers.dev address');
  const domains = await api({ method: 'GET', path: `/workers/domains?service=${TWIN}` });
  if (domains.length > 0) throw new Error('twin: the twin has a custom domain');
  const uploaded = await api({ method: 'GET', path: `/workers/scripts/${TWIN}/versions` });
  const made = await api({ method: 'GET', path: `/workers/scripts/${TWIN}/versions/${uploaded.items[0].id}` });
  if (!resources.script?.etag || made.resources.script?.etag !== resources.script.etag) throw new Error("twin: the twin's code is not the code staging serves");
  return { twin: TWIN, first: !existing, commit: resources.bindings.find((b) => b.name === 'DEPLOY_COMMIT')?.text ?? null, modules: modules.map((m) => m.name), migration: metadata.migrations?.new_tag ?? null, sameCode: true };
}
