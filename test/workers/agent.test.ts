// Runs the agent script's production fetch handler and object classes under Node, with the
// `cloudflare:workers` shim from vitest.config.ts. Type-checked by packages/agent/tsconfig.json.
import { describe, expect, it } from "vitest";
import worker, * as agent from "../../packages/agent/src/index.ts";
import { ObjectHarness } from "../support/object-harness.ts";
import { EMBEDDING_MODEL, MUSE_EMBER, ROUTES, SPEAK_MODEL, TRANSCRIBE_MODEL } from "../../packages/agent/src/model/routes.ts";

/** AD-1's seven classes, written out here so the test does not trust the code's own list. */
const AD1_OBJECTS = ["Person", "Company", "Chat", "Job", "Ingress", "Ledger", "Vault"] as const;

const env = { TENANT_ID: "solo-sam", QYVR_ENV: "test" } as unknown as Env;
const call = (path: string, init?: RequestInit, props: Record<string, unknown> = { tenant: "solo-sam" }) =>
  worker.fetch(new Request(`https://solo-sam.qyvr-staging.dev${path}`, init) as Request<unknown, IncomingRequestCfProperties>, env, {
    props,
  } as unknown as ExecutionContext);

describe("[M0.1] agent script", () => {
  it("/health names the seven object classes from AD-1, and no deploy commit where none was set", async () => {
    const res = await call("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, tenant: "solo-sam", objects: [...AD1_OBJECTS], deploy: null, render: false, chat: "@cf/deepseek-ai/deepseek-v4.1-flash-1214", models: expect.any(Object) });
  });

  it("/health names the commit the deploy was made from (DEPLOY_COMMIT), so a live check ties to a tree", async () => {
    const commit = "0123456789abcdef0123456789abcdef01234567";
    const res = await worker.fetch(new Request("https://solo-sam.example/health") as Request<unknown, IncomingRequestCfProperties>, { ...env, DEPLOY_COMMIT: commit } as Env, {} as ExecutionContext);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, tenant: "solo-sam", objects: [...AD1_OBJECTS], deploy: commit, render: false, chat: "@cf/deepseek-ai/deepseek-v4.1-flash-1214", models: expect.any(Object) });
  });

  it("/health names the chat model the deploy's vars choose (D-0044), and none when they are invalid", async () => {
    const health = async (vars: Record<string, string>) => (await (await worker.fetch(new Request("https://solo-sam.example/health") as Request<unknown, IncomingRequestCfProperties>, { ...env, ...vars } as Env, {} as ExecutionContext)).json()) as { chat: string | null };
    expect((await health({ AI_GATEWAY_ID: "qyvr", CHAT_PROVIDER: "meta" })).chat).toBe("muse-ember-1.1");
    expect((await health({ AI_GATEWAY_ID: "qyvr", CHAT_PROVIDER: "workers-ai" })).chat).toBe("@cf/deepseek-ai/deepseek-v4.1-flash-1214");
    expect((await health({ CHAT_PROVIDER: "meta" })).chat).toBeNull();
  });

  it("/health names the model every route calls under the deploy's vars, so the ops watcher can check each is served", async () => {
    const health = async (vars: Record<string, string>) => (await (await worker.fetch(new Request("https://solo-sam.example/health") as Request<unknown, IncomingRequestCfProperties>, { ...env, ...vars } as Env, {} as ExecutionContext)).json()) as { models: Record<string, string> | null };
    // Every route written out here, so a route the code stops reporting fails this test; the models come from the code.
    const own = { ...ROUTES, embedding: EMBEDDING_MODEL, transcribe: TRANSCRIBE_MODEL, speak: SPEAK_MODEL };
    const named = ["chat", "compaction", "job", "subagent", "verifier", "caption", "embedding", "transcribe", "speak"];
    const meta = (await health({ AI_GATEWAY_ID: "qyvr", CHAT_PROVIDER: "meta" })).models;
    expect(Object.keys(meta ?? {}).sort()).toEqual([...named].sort());
    expect(meta).toEqual({ ...own, chat: MUSE_EMBER });
    expect((await health({ AI_GATEWAY_ID: "qyvr", CHAT_PROVIDER: "workers-ai" })).models).toEqual(own);
    expect((await health({ CHAT_PROVIDER: "meta" })).models).toBeNull();
  });

  it("exports each object class; those no part has built yet answer NOT_IMPLEMENTED with their name", async () => {
    for (const name of AD1_OBJECTS) expect(typeof agent[name]).toBe("function");
    for (const name of ["Company", "Job", "Ingress", "Ledger"] as const) {
      const instance = new ObjectHarness(name, (ctx, e) => new agent[name](ctx as DurableObjectState, e as Env), env as unknown as Record<string, unknown>).instance;
      const res = await instance.fetch();
      expect([res.status, await res.json()]).toEqual([501, { code: "NOT_IMPLEMENTED", object: name }]);
    }
  });

  it("answers every route but /health only to a verified session; a person in props names nobody", async () => {
    // The person comes from the host's identity alone (F1); the test host verifies nobody, so it refuses in words.
    const ada = { tenant: "solo-sam", person: "sam@solo-sam.example" };
    const res = await call("/nope", undefined, ada);
    expect([res.status, ((await res.json()) as { code: string }).code]).toEqual([503, "IDENTITY_UNAVAILABLE"]);
    const post = await call("/health", { method: "POST" }, ada);
    expect([post.status, ((await post.json()) as { code: string }).code]).toEqual([503, "IDENTITY_UNAVAILABLE"]);
  });

  it("with no props, the script serves its own tenant: /health answers and every other route asks the host's identity", async () => {
    const health = await worker.fetch(new Request("https://solo-sam.example/health") as Request<unknown, IncomingRequestCfProperties>, env, {} as ExecutionContext);
    expect(health.status).toBe(200);
    const res = await worker.fetch(new Request("https://solo-sam.example/") as Request<unknown, IncomingRequestCfProperties>, env, {} as ExecutionContext);
    expect([res.status, ((await res.json()) as { code: string }).code]).toEqual([503, "IDENTITY_UNAVAILABLE"]);
  });
});
