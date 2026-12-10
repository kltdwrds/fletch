// The UAT twin: a Worker that holds the code staging runs and a tenant of its own, with no public address, so the
// watcher can sign in to it (uat.mjs). It is made and refreshed over the Cloudflare API: read staging's uploaded
// module and its latest version, then upload the same module under the twin's name with the twin's own bucket,
// index, objects and secrets. `syncTwin` takes the API as one function, so a connector, a script or a test drives
// it. It reads no secret of staging's and returns none: the twin's are minted here on its first upload, and the
// two the watcher needs go straight into the watcher's own secrets.
export const TWIN = 'fletch-uat';
export const TWIN_BUCKET = 'fletch-uat-agent';
export const TWIN_INDEX = 'fletch-uat-memory';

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
      return { name, type, source: part.slice(cut + 4, -2) };
    });
}

/** The durable object classes a version exports; the twin gives each a namespace of its own. */
export function classesOf(runtime) {
  return Object.entries(runtime?.exports ?? {})
    .filter(([, e]) => e.type === 'durable-object')
    .map(([name, e]) => {
      if (e.storage !== 'sqlite') throw new Error(`twin: ${name} is not a sqlite object`);
      return name;
    })
    .sort();
}

/**
 * Upload metadata for the twin from staging's version `resources`. `existing` is the twin as it stands (`null` on
 * its first upload, else `{ tag, classes }`); `minted` holds the secrets of a first upload. A binding or a change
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
  const classes = classesOf(resources.script_runtime);
  const added = existing ? classes.filter((c) => !existing.classes.includes(c)) : classes;
  const gone = existing ? existing.classes.filter((c) => !classes.includes(c)) : [];
  if (gone.length) throw new Error(`twin: staging dropped an object class the twin still has: ${gone.join(', ')}`);
  const tag = existing ? Number(String(existing.tag ?? 'v0').slice(1)) : 0;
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

/**
 * Make the twin, or bring it level with staging. `api({ method, path, body })` calls the Cloudflare API under
 * `/accounts/{id}` and returns `result`; `staging` and `watcher` are Worker names. Returns names and commits only.
 */
export async function syncTwin(api, { staging, watcher }) {
  const scripts = await api({ method: 'GET', path: '/workers/scripts' });
  const twin = scripts.find((s) => s.id === TWIN) ?? null;
  const versions = await api({ method: 'GET', path: `/workers/scripts/${staging}/versions` });
  const { resources } = await api({ method: 'GET', path: `/workers/scripts/${staging}/versions/${versions.items[0].id}` });
  const modules = modulesOf(await api({ method: 'GET', path: `/workers/scripts/${staging}/content/v2`, raw: true }));
  let existing = null;
  if (twin) {
    const settings = await api({ method: 'GET', path: `/workers/scripts/${TWIN}/settings` });
    existing = { tag: twin.migration_tag, classes: settings.bindings.filter((b) => b.type === 'durable_object_namespace').map((b) => b.class_name), secrets: settings.bindings.filter((b) => b.type === 'secret_text').map((b) => b.name) };
  }
  const minted = {};
  if (!existing) for (const b of resources.bindings) if (b.type === 'secret_text') minted[b.name] = mint();
  // Every refusal comes before the first write.
  const metadata = twinMetadata(resources, modules[0].name, existing, minted);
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
  return { twin: TWIN, first: !existing, commit: resources.bindings.find((b) => b.name === 'DEPLOY_COMMIT')?.text ?? null, modules: modules.map((m) => m.name), migration: metadata.migrations?.new_tag ?? null };
}
