import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "@/lib/db/schema";

/**
 * Cliente do banco — criado apenas quando DATABASE_URL está configurada.
 * Páginas públicas nunca quebram por falta de banco: a camada de dados
 * verifica `getDb()` e retorna estados vazios (seções 63/64).
 */
let client: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getDb() {
  if (!process.env.DATABASE_URL) return null;
  if (!client) {
    const queryClient = postgres(process.env.DATABASE_URL, {
      max: 10,
      idle_timeout: 20,
    });
    client = drizzle(queryClient, { schema });
  }
  return client;
}

export type Db = NonNullable<ReturnType<typeof getDb>>;
