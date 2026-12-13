import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

/**
 * Helpers de resposta da API — convenções em docs/API.md.
 * Formato de erro: { error: { code, message } }.
 */

export function ok(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function apiError(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export interface PaginationParams {
  page: number;
  limit: number;
}

/** Lê e valida ?page=&limit= (limite máximo 50 por segurança). */
export function parsePagination(searchParams: URLSearchParams): PaginationParams {
  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const limitRaw = Number.parseInt(searchParams.get("limit") ?? "20", 10) || 20;
  return { page, limit: Math.min(50, Math.max(1, limitRaw)) };
}

export function paginated<T>(items: T[], total: number, { page, limit }: PaginationParams) {
  return {
    items,
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
  };
}

/** Garante banco disponível — sem banco, 503 honesto (nunca página quebrada). */
export function requireDb() {
  const db = getDb();
  if (!db) {
    return {
      db: null,
      response: apiError(
        "database_unavailable",
        "Banco de dados não configurado neste ambiente.",
        503
      ),
    } as const;
  }
  return { db, response: null } as const;
}

export function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "local"
  );
}
