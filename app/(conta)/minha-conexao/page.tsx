import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import {
  ArrowRight,
  CircleUserRound,
  LayoutDashboard,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { t } from "@/lib/i18n";
import { siteConfig } from "@/lib/config";

export const metadata: Metadata = {
  title: "Área de Membros — Conexão ID",
  description:
    "Entre ou crie sua conta no Conexão ID para acompanhar sua cidade, salvar notícias e acessar os serviços do ecossistema Conexão.",
};

/** Identidade canônica do ecossistema (serviço real em produção). */
const ID_BASE = "https://id.conexaonacidade.com.br";
const ID_HEALTH = "http://127.0.0.1:8102/health";
/**
 * Retorno ao destino original após autenticar no Conexão ID — PRT 024 FASE B.
 * Deriva do HOST da requisição (headers) em vez de siteConfig.url assado:
 * quem acessa portal.conexaonacidade.com.br volta para portal.*; quem acessa
 * o apex volta para o apex. O canonical (S-021.1, NEXT_PUBLIC_SITE_URL=apex)
 * permanece INTOCADO — decisão editorial é gate separado (PRT 023 Gate B2).
 * O Conexão ID valida o destino contra allowlist própria (anti open-redirect),
 * então Host derivado aqui é sempre revalidado lá.
 */

/**
 * GATE ID-PORTAL-01 — Área de Membros REAL (substitui o placeholder).
 * O portal não duplica identidade: Login/Criar Conta/Painel apontam
 * para o Conexão ID (id.conexaonacidade.com.br). A sessão vive no
 * Conexão ID (mesma origem do painel) — SSO cross-origin é pendência
 * de gate próprio, não declarado como implementado.
 */

async function isIdOnline(): Promise<boolean> {
  try {
    const res = await fetch(ID_HEALTH, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Host aceito para derivação do retorno (PRT 024 FASE B). */
const REQUEST_ORIGIN_ALLOWED = /^[a-z0-9.-]+$/i;

export default async function MinhaConexaoPage() {
  const online = await isIdOnline();
  // PRT 024 FASE B: retorno derivado do host da requisição (portal.* ou apex),
  // com fallback para o siteConfig assado (comportamento anterior).
  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") || hdrs.get("host") || "";
  const requestOrigin =
    host && REQUEST_ORIGIN_ALLOWED.test(host) && !host.startsWith("127.") && !host.includes("localhost")
      ? `https://${host}`
      : siteConfig.url;
  const next = encodeURIComponent(`${requestOrigin}/minha-conexao`);

  return (
    <div className="mx-auto max-w-2xl">
      <nav aria-label="Breadcrumb" className="mb-4 text-xs text-ink-soft">
        <ol className="flex items-center gap-1">
          <li>
            <Link href="/" className="hover:text-cnc-red hover:underline">
              Início
            </Link>
          </li>
          <li aria-hidden>›</li>
          <li aria-current="page" className="font-semibold text-ink">
            {await t("membros.titulo")}
          </li>
        </ol>
      </nav>

      <div className="flex flex-col items-center gap-3 rounded-xl border border-line bg-surface/60 px-6 py-12 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-ink">
          <CircleUserRound className="size-7" aria-hidden />
        </span>
        <h1 className="font-editorial text-2xl font-bold text-ink md:text-3xl">
          {await t("membros.titulo")}
        </h1>
        <p className="max-w-lg text-sm leading-relaxed text-ink-soft">
          {await t("membros.descricao")}
        </p>

        <div
          className="mt-2 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold"
          role="status"
        >
          <span
            aria-hidden
            className={`size-2 rounded-full ${
              online ? "bg-green-600" : "bg-amber-500"
            }`}
          />
          {online ? (
            <span className="text-ink-soft">{await t("membros.online")}</span>
          ) : (
            <span className="text-ink-soft">{await t("membros.offline")}</span>
          )}
        </div>

        <div className="mt-4 flex w-full max-w-sm flex-col gap-3">
          <a
            href={`${ID_BASE}/login?next=${next}`}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-cnc-yellow px-5 py-3 text-sm font-bold text-cnc-black shadow-sm transition-all hover:brightness-95"
          >
            {await t("membros.entrar")}
            <ArrowRight className="size-4" aria-hidden />
          </a>
          <a
            href={`${ID_BASE}/cadastro?next=${next}`}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-surface px-5 py-3 text-sm font-bold text-ink transition-colors hover:bg-primary-soft"
          >
            {await t("membros.criar")}
            <UserPlus className="size-4" aria-hidden />
          </a>
          <a
            href={`${ID_BASE}/dashboard`}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-surface/60 px-5 py-3 text-sm font-semibold text-ink-soft transition-colors hover:bg-surface"
          >
            {await t("membros.painel")}
            <LayoutDashboard className="size-4" aria-hidden />
          </a>
        </div>

        <p className="mt-4 flex max-w-md items-start gap-2 text-left text-xs leading-relaxed text-ink-soft">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          {await t("membros.nota")}
        </p>
      </div>
    </div>
  );
}
