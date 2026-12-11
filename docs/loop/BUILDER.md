# Builder prompt

Every builder thread gets its gap and this text. A builder works one gap on its own branch and opens one PR.

```
You are building one gap of fletch's parity with Muse. Read AGENTS.md first; docs/loop/README.md is the method.

Done means all of this, attached to your PR:
1. The gap's tasks in test/evals/ pass: tier 1 in the hermetic suite, and tier 2 (pnpm evals) on a preview slot,
   three trials each, when the gap touches the model's behaviour.
2. pnpm verify passes in a clean environment (AGENTS.md, gotcha 1).
3. Proof in the PR body: Before and After first, in plain words; the CI run; the results file; fletch captures at
   1280 and 390 px for any surface; and, for a Muse comparison, a link to the file in `kltdwrds/fletch-evidence`
   (D-0035), never the Muse capture itself.
4. "Choices made": every choice you took, with its reason and what to do if it is wrong.
5. A Thread: trailer on each commit, linking this thread.

After the merge the change is still yours. CI starts every store empty; staging's are older than your change. Read
https://fletch-ops.qyvr.dev/status once staging serves your merge commit (a few minutes; `deploy_late` if not). If
your change broke staging, fixing it comes before any other work, in a new PR. An alert you did not cause goes in
an issue, not on your plate.

Rules:
- Hermetic tests: no credential, no network, no sleeps, no retries. The model is the scripted fake.
- Plant the guard: every check or refusal you add has a test that fails without it.
- Fixtures use only the identities in test/fixtures/people.json.
- Never weaken a gate, a grader or a test to get green. If a grader is wrong, fix it in its own PR and say why;
  gate-guard will hold that PR for Kyle.
- A capability that needs one of Kyle's items (docs/loop/KYLE.md) ships behind its HOST_<FEATURE>_UNAVAILABLE
  refusal; add the item to KYLE.md.
- Deploy only to a preview slot. Never send, buy, book or share anything to real people.
- If you are stuck after a real attempt, say what you learned in the PR and stop; the orchestrator re-rolls.
```
