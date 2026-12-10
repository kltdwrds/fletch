// fletch-ops: watches fletch's staging deploy from Cloudflare's side. Every five minutes it compares the commit
// staging serves with main's head, reads the signed-out front door, and counts the failures staging's own tail
// reports. `/status` publishes the verdict as counts, commits and times only: no hostnames and no log text.
// The failures themselves stay in the D1 database, which only the account can read.
import { check, checkIfStale, recordTail, status } from './watch.mjs';

/** How long an answer is served from the cache, so a crowd of readers costs one read of the database. */
const CACHE_SECONDS = 30;

export default {
  async scheduled(_controller, env) {
    await check(env, 'cron');
  },

  async tail(items, env) {
    await recordTail(env, items);
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method !== 'GET') return Response.json({ code: 'METHOD_NOT_ALLOWED' }, { status: 405 });
    if (url.pathname !== '/' && url.pathname !== '/status') return Response.json({ code: 'NOT_FOUND' }, { status: 404 });
    const key = new Request(`${url.origin}/status`);
    const ran = url.searchParams.get('fresh') === '1' && (await checkIfStale(env));
    if (!ran) {
      const hit = await caches.default.match(key);
      if (hit) return hit;
    }
    const answer = Response.json(await status(env), { headers: { 'cache-control': `public, max-age=${CACHE_SECONDS}` } });
    ctx.waitUntil(caches.default.put(key, answer.clone()));
    return answer;
  },
};
