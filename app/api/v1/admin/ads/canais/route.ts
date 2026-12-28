import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { channels, channelSnapshots } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";

/**
 * PRT 020 ADENDO 003 — CANAIS DE DIVULGAÇÃO E SNAPSHOTS.
 * action=cadastrar_canal ou action=snapshot (por campanha/período).
 * Snapshots APROVADOS (frozen) nunca são sobrescritos; público
 * potencial (contatos/grupos) NUNCA é tratado como alcance.
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para gerenciar canais.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  const redirect = (q: string) => adminRedirect(`/redacao/visibility/campanhas-relatorios?${q}`);
  const action = String(form.get("action") ?? "").trim();

  if (action === "cadastrar_canal") {
    const name = String(form.get("name") ?? "").trim();
    const kind = String(form.get("kind") ?? "").trim();
    if (!name || !kind) return redirect(`erro=${encodeURIComponent("Nome e tipo do canal são obrigatórios.")}`);
    await db.insert(channels).values({
      name,
      kind,
      link: String(form.get("link") ?? "").trim() || null,
      metricName: String(form.get("metric_name") ?? "").trim() || null,
      metricUnit: String(form.get("metric_unit") ?? "").trim() || null,
      source: String(form.get("source") ?? "").trim() || null,
      refDate: String(form.get("ref_date") ?? "").trim() || null,
      observations: String(form.get("observations") ?? "").trim() || null,
    });
    await writeAuditEvent({ actorUserId: session.userId, actorRole: session.role, resource: "canal", action: `cadastrar:${name}`, origin: "web" });
    return redirect(`ok=${encodeURIComponent(`Canal "${name}" cadastrado.`)}`);
  }

  if (action === "snapshot") {
    const channelId = String(form.get("channel_id") ?? "").trim();
    const campaignId = String(form.get("campaign_id") ?? "").trim() || null;
    const metricValue = String(form.get("metric_value") ?? "").trim();
    if (!channelId || !metricValue) return redirect(`erro=${encodeURIComponent("Canal e valor da métrica são obrigatórios.")}`);
    // congelado nunca sobrescrito (regra de snapshot)
    const frozenExisting = await db.query.channelSnapshots.findFirst({
      where: (t, { and, eq: e }) =>
        and(e(t.channelId, channelId), campaignId ? e(t.campaignId, campaignId) : undefined, e(t.frozen, true)),
    });
    if (frozenExisting) {
      return redirect(`erro=${encodeURIComponent("Snapshot aprovado (congelado) não pode ser sobrescrito.")}`);
    }
    await db.insert(channelSnapshots).values({
      channelId,
      campaignId,
      metricValue,
      metricUnit: String(form.get("metric_unit") ?? "").trim() || null,
      source: String(form.get("source") ?? "").trim() || null,
      refDate: String(form.get("ref_date") ?? "").trim() || null,
      frozen: String(form.get("frozen") ?? "false") === "true",
    });
    await writeAuditEvent({ actorUserId: session.userId, actorRole: session.role, resource: "snapshot_canal", action: `registrar:${channelId}`, origin: "web" });
    return redirect(`ok=${encodeURIComponent("Snapshot registrado.")}`);
  }

  return redirect(`erro=${encodeURIComponent("Ação desconhecida.")}`);
}
