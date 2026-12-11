# Running the loop on Amp

The loop (`docs/loop/README.md`) with every thread in an Amp orb and nothing on a laptop. The orchestrator is one
cloud session that starts and reads Amp threads; each builder or interrogator is its own Amp thread in its own orb.
The research behind it is `docs/research/2026-12-09-amp-practices.md`.

## When

- Any run of more than one gap: orbs are separate machines, so suites no longer share one machine's load.
- A cluster to interrogate: the orb's Chrome profile holds the throwaway Muse sign-in, never a laptop's.
- Not needed for a one-line fix: any session can open that PR.

## Steps

### Once (Kyle, `docs/loop/KYLE.md`)

1. In Amp, connect GitHub for this repository, so an orb can push a branch and open a PR.
2. Make the Amp project with Ship Behavior **Push to Branch**, base branch `main`.
3. Set the spend limit the loop may use; the orchestrator stops at it.
4. Sign the throwaway Muse account in to one orb's Chrome profile, named for interrogations. That orb gets no push
   rights and no repository secrets.

### Orb readiness (once, then whenever setup changes)

1. `.agents/setup` installs the pinned Node, pnpm, the dependencies and playwright-core's Chromium, and fetches
   `origin/main`; `.agents/resume` refetches it on wake; `.amp/services.yaml` runs `pnpm dev` with a portal.
2. Prove it: start three fresh orbs with no hints, each asked only to run `pnpm check`, one Worker test file and
   `pnpm smoke`, and report exit codes and times. Readiness holds when all three pass without help; fix setup until
   they do.

### Each thread (the orchestrator)

1. Start one thread per gap with the Amp connector's start-thread tool: the title names the gap, the labels are
   `fletch` and the role, the first message is `docs/loop/BUILDER.md`'s prompt with the gap filled in.
2. Size the orb to the job: small for docs and tests, medium for a build, large only for browser-heavy proof.
3. When the PR changes `packages/`, the builder runs `pnpm smoke` in its orb after `pnpm verify` and before it opens
   the PR (`docs/runbooks/smoke.md`): the signed-in product on its own checkout, with no credential. Such a PR without
   the smoke's last line in the body is not ready; the line is taken on trust, so read the captures it attaches.
4. Read the thread when it goes idle, then the branch and PR it pushed, not its summary. Record the thread's cost
   from Amp's usage in the PR body.
5. A failed thread gets a sharper prompt in a new thread, up to three tries; then the gap is parked as a draft PR
   labelled `parked`.

### Stop

The orchestrator stops when the spend limit is reached or only Kyle's list is left, and says which in one line.
An idle orb pauses by itself.
