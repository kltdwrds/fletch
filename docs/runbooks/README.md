# Runbooks

One procedure per file, each with a `## When` and a `## Steps` section and exact commands
(`scripts/check-agent-docs.mjs` holds the shape and that every `pnpm` script named exists). A credential is never
typed into a command line that is kept; it comes from the environment or a repository secret.

- [self-host.md](self-host.md): deploying fletch to the owner's own account with `pnpm self-host`, and undoing it.
- [release.md](release.md): publishing `@qyvr/host` and `@qyvr/host-cloudflare`.
- [preview.md](preview.md): leasing a preview slot of fletch on Cloudflare, and making the pool and its token.
- [free-plan-spike.md](free-plan-spike.md): whether the free plan accepts the Worker Loader and Images bindings.
- [evals.md](evals.md): the tier-2 runner, tasks on a preview slot with the real model, and its results files.
- [orchestrator-overnight.md](orchestrator-overnight.md): starting the parity loop for an unattended night, every open question answered by its default.
- [amp-cloud-loop.md](amp-cloud-loop.md): the parity loop in the cloud, one Amp orb per job, and the UAT packet (proposed, D-0032).
