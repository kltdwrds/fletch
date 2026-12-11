// How the `Person` object builds its artifact record (P4, D-0036): records and versions in its SQLite, bytes in R2,
// each change a journal row in the tenant's Ledger, and the seams an artifact reaches beyond its own store.
import { getAgentByName } from "agents";
import { appCodeFor } from "../code/egress.ts";
import type { PersonLinks } from "../files/links.ts";
import type { JournalRow } from "../grants/journal.ts";
import { jobName } from "../objects/job.ts";
import { codeRunner } from "./apps.ts";
import { PersonArtifacts } from "./store.ts";

export interface ArtifactSeams {
  links: PersonLinks;
  /** P13's removal of an audio piece, to the person's `trash/` (delta 12). */
  removeAudio: PersonArtifacts["removeAudio"];
}

export function personArtifacts(env: Env, ctx: DurableObjectState, person: string, seams: ArtifactSeams): PersonArtifacts {
  const ledger = () => env.LEDGER.get(env.LEDGER.idFromName(env.TENANT_ID)) as unknown as { journal(r: JournalRow): Promise<unknown>; journalRows(f: { principal: string; subjectRef: string }): Promise<JournalRow[]> };
  const artifacts = new PersonArtifacts(ctx.storage.sql, env.AGENT_BUCKET as never, person, () => Date.now(), { write: (row) => ledger().journal(row), rows: (subjectRef) => ledger().journalRows({ principal: person, subjectRef }) });
  artifacts.shares = seams.links;
  // An app's actions run as Code Mode's Dynamic Workers, an app's own egress with no credential their only network (delta 9).
  if (env.LOADER) artifacts.runner = codeRunner(appCodeFor({ env, exports: ctx.exports as never }, person));
  // An audio piece is deleted by P13's removal, to the person's `trash/` with no expiry (delta 12).
  artifacts.removeAudio = seams.removeAudio;
  // A delete turns the app's refresh jobs off and a purge removes them (delta 8): each is the `Job` object named for this person.
  const job = (id: string) => env.JOB.get(env.JOB.idFromName(jobName(person, id))) as unknown as { disable(by: string): Promise<unknown>; remove(by: string): Promise<unknown> };
  artifacts.jobs = { disable: (id) => job(id).disable(person), remove: (id) => job(id).remove(person) };
  artifacts.forget = async (chatId, artifact, builds, slug) => (await getAgentByName(env.CHAT, chatId)).forgetBuilds(person, artifact, builds, slug); // a purge clears its cards (B-P4-18)
  return artifacts;
}
