#!/usr/bin/env node
/**
 * ASSINADOR DE ATOR — tooling LOCAL de teste da ponte administrativa
 * (PRT 024 FASE D). NÃO contém segredos: lê CONEXAO_ID_SERVICE_KEY do
 * ambiente (mesma variável usada pelo Portal).
 *
 * Uso:
 *   node scripts/fasec-sign-actor.mjs <id_user_id> <email> <role> [iso_time]
 *   role ∈ admin|superadmin|editor|redator|publicador
 *
 * Saída (duas linhas):
 *   X-Admin-Actor: <base64url>
 *   X-Admin-Signature: <hex>
 */
import { createHmac } from "node:crypto";

const [, , idUserId, email, role, isoTime] = process.argv;
if (!idUserId || !email || !role) {
  console.error("Uso: node scripts/fasec-sign-actor.mjs <id_user_id> <email> <role> [iso_time]");
  process.exit(1);
}
const secret = process.env.CONEXAO_ID_SERVICE_KEY ?? "";
if (!secret) {
  console.error("CONEXAO_ID_SERVICE_KEY não definida no ambiente.");
  process.exit(1);
}

const payload = {
  u: idUserId,
  e: email,
  r: role,
  t: isoTime ?? new Date().toISOString(),
};
const actor = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
const signature = createHmac("sha256", secret).update(actor).digest("hex");
console.log(`X-Admin-Actor: ${actor}`);
console.log(`X-Admin-Signature: ${signature}`);
