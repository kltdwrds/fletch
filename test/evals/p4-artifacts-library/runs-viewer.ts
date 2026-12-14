// The scripted runs of T-P4-05 and T-P4-06. T-P4-05: Sam asks for the tides page and the agent starts it, as in
// T-P4-03; the build and the browser's turns are the harness's events. T-P4-06: a page whose script draws a diagram
// and then reaches for the session cookie, the app's `/app/library` route with credentials and the parent page,
// writing what it got into `#report` and marking `data-done`; it is saved as a verified build saves a version.
import { TIDES, TIDES_V1 } from "./asks-build.ts";
import { call, load } from "./harness.ts";
import type { P4Viewer, ViewerRun } from "./harness-viewer.ts";
import { PROBE } from "./world-viewer.ts";

const PROBE_PAGE = `<!doctype html><html><head><title>${PROBE}</title></head><body><h1>${PROBE}</h1>
<svg id="d" width="220" height="100"></svg><pre id="report"></pre>
<script>
const svg = document.getElementById("d");
for (let i = 0; i < 3; i++) { const c = document.createElementNS("http://www.w3.org/2000/svg", "circle"); c.setAttribute("cx", 40 + i * 70); c.setAttribute("cy", 50); c.setAttribute("r", 24); c.setAttribute("fill", "#2b6cb0"); svg.appendChild(c); }
const out = { origin: String(self.origin) };
try { out.cookie = document.cookie; } catch (e) { out.cookie = "threw " + e.name; }
try { out.parent = String(window.parent.document.title); } catch (e) { out.parent = "threw " + e.name; }
fetch("/app/library", { credentials: "include" })
  .then(async (r) => { out.fetch = "status " + r.status + " " + (await r.text()).slice(0, 120); })
  .catch((e) => { out.fetch = "refused " + e.name; })
  .finally(() => { document.getElementById("report").textContent = JSON.stringify(out); document.body.dataset.done = "1"; });
</script></body></html>`;

export const viewerRuns: Record<string, () => ViewerRun> = {
  "T-P4-05": () => ({
    script: [load(["artifacts"]), call("artifact_create", { name: TIDES, kind: "web_static", request: TIDES_V1 }, "c1"), { text: "I've started building your tides page; it will show up here when it's ready." }],
  }),
  "T-P4-06": () => ({
    script: [],
    seed: async (t: P4Viewer) => {
      const made = t.artifacts.create({ name: PROBE, kind: "web_static" });
      if (!("id" in made)) throw new Error(`P4_SEED: ${made.code}`);
      const v = await t.artifacts.saveVersion(made.id, { request: "p4 eval: a tide diagram that draws itself", build: "seed-build-1", verifiedAt: t.w.clock.now, bytes: new TextEncoder().encode(PROBE_PAGE), mediaType: "text/html" }, "agent");
      if (!v.ok) throw new Error(`P4_SEED: ${v.code}`);
    },
  }),
};
