/**
 * NETWORK — Credenciamento de jornalistas (C2 §10).
 *
 * Escopo DEFINIDO (instituição/evento/município/veículo + período +
 * finalidade). Participante comunitário NÃO é jornalista profissional;
 * criar miniportal NÃO credencia; cadastro NÃO exclui veículo por
 * linha editorial (vedado).
 */
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  journalistCredentials,
  type credentialKind,
  type credentialStatus,
} from "@/lib/db/schema/journalistic";
import { writeAuditEvent } from "@/lib/network/audit";
import { TenantForbiddenError } from "@/lib/network/guards";

export interface RequestCredentialInput {
  journalistId: string;
  kind: (typeof credentialKind.enumValues)[number];
  refId: string;
  finalidade?: string | null;
  startsAt?: Date | null;
  endsAt?: Date | null;
}

export async function requestCredential(input: RequestCredentialInput): Promise<{ id: string }> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const [row] = await db
    .insert(journalistCredentials)
    .values({
      journalistId: input.journalistId,
      kind: input.kind,
      refId: input.refId,
      finalidade: input.finalidade ?? null,
      startsAt: input.startsAt ?? null,
      endsAt: input.endsAt ?? null,
      status: "solicitado",
    })
    .onConflictDoNothing()
    .returning({ id: journalistCredentials.id });
  await writeAuditEvent({
    resource: "journalist_credential",
    resourceId: row.id,
    action: "solicitado",
    delta: { kind: input.kind, refId: input.refId },
  });
  return { id: row.id };
}

/**
 * Decide uma solicitação (aprovar/suspender/revogar).
 * A decisão exige papel autorizado — validado pelo chamador via guards.
 */
export async function decideCredential(
  credentialId: string,
  decision: (typeof credentialStatus.enumValues)[number],
  decidedByUserId: string
): Promise<void> {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível");
  const row = await db.query.journalistCredentials.findFirst({
    where: eq(journalistCredentials.id, credentialId),
  });
  if (!row) throw new TenantForbiddenError("Credencial inexistente.");
  if (decision === "solicitado") throw new TenantForbiddenError("Decisão inválida: solicitado não é decisão.");
  await db
    .update(journalistCredentials)
    .set({ status: decision, decidedAt: new Date(), decidedByUserId })
    .where(eq(journalistCredentials.id, credentialId));
  await writeAuditEvent({
    resource: "journalist_credential",
    resourceId: credentialId,
    action: decision,
    delta: { decidedByUserId },
  });
}

/** Credenciais ativas de um jornalista (para elegibilidade de distribuição). */
export async function activeCredentials(journalistId: string): Promise<unknown[]> {
  const db = getDb();
  if (!db) return [];
  const now = new Date();
  const rows = await db
    .select()
    .from(journalistCredentials)
    .where(eq(journalistCredentials.journalistId, journalistId));
  return rows
    .filter((c) => c.status === "aprovado")
    .filter((c) => !c.endsAt || c.endsAt.getTime() >= now.getTime());
}
