/**
 * CRIAÇÃO DO USUÁRIO ADMINISTRADOR — Redação Conexão.
 * Uso: ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run db:create-admin
 * A senha é armazenada com scrypt + salt (nunca em texto puro).
 */

import { config as loadEnv } from "dotenv";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema/community";
import { hashPassword } from "@/lib/auth/crypto";

// Tenta .env.local; em produção (sem ele) usa .env.production
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

async function main() {
  const email = (process.env.ADMIN_EMAIL ?? "admin@conexaonacidade.com.br")
    .trim()
    .toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!password || password.length < 8) {
    console.error("Defina ADMIN_PASSWORD com pelo menos 8 caracteres.");
    process.exit(1);
  }

  const db = getDb();
  if (!db) {
    console.error("DATABASE_URL não configurada.");
    process.exit(1);
  }

  const passwordHash = await hashPassword(password);
  const existing = await db.query.users.findFirst({ where: eq(users.email, email) });

  if (existing) {
    await db
      .update(users)
      .set({ passwordHash, role: "administrador", isActive: true })
      .where(eq(users.id, existing.id));
    console.log(`Usuário ${email} atualizado (perfil: administrador).`);
  } else {
    await db.insert(users).values({
      email,
      name: "Administrador",
      passwordHash,
      role: "administrador",
      provider: "email",
    });
    console.log(`Usuário ${email} criado (perfil: administrador).`);
  }
  console.log("Acesse /redacao/login para entrar.");
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
