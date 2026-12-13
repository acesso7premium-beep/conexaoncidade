"use client";

/**
 * COMPARTILHAMENTO (seções 22-24) — WhatsApp, Facebook, Instagram, X,
 * LinkedIn, Telegram, Conexão (rede interna do ecossistema), copiar link
 * e Web Share API no mobile. Feedback visível ("Link copiado") sem alert().
 *
 * Instagram: a plataforma NÃO tem endpoint web de compartilhamento — no
 * mobile usa o compartilhamento nativo do dispositivo; em navegadores sem
 * share nativo, copia o link com instrução honesta ("cole no Instagram").
 *
 * Conexão: usa a integração EXISTENTE (POST /api/social-conexao/shares do
 * Conexão ID, restrita a perfis editoriais autenticados). O portal não
 * guarda a sessão do ID — sem token, a resposta 401/403 é traduzida em
 * mensagem honesta com acesso à conta, sem nunca fingir sucesso.
 */
import { useState } from "react";
import { Check, Link2, Share2 } from "lucide-react";
import { siFacebook, siInstagram, siTelegram, siWhatsapp, siX } from "simple-icons";
import { BrandIcon } from "@/components/ui/brand-icon";
import { BookmarkButton } from "@/components/ui/bookmark-button";
import { trackArticleEvent } from "@/lib/analytics/article-events";
import { cn } from "@/lib/utils";

export interface ArticleShareProps {
  articleId: string;
  articleSlug: string;
  title: string;
  url: string;
  className?: string;
}

const buttonBase =
  "flex size-10 items-center justify-center rounded-full border border-line bg-background text-ink-soft transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cnc-red";

/** Site do Conexão ID (rede interna do ecossistema). */
const CONEXAO_ID_SITE_URL =
  process.env.NEXT_PUBLIC_CONEXAO_ID_SITE_URL ?? "https://id.conexaonacidade.com.br";

/** LinkedIn — a marca foi removida das bibliotecas de ícones; SVG próprio. */
function LinkedInIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

/** Símbolo da rede Conexão (marca própria — não existe em bibliotecas de ícones). */
function ConexaoIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      aria-hidden
      className={className}
    >
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="2.8" fill="currentColor" stroke="none" />
      <circle cx="12" cy="3.5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="4.6" cy="16.2" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="19.4" cy="16.2" r="1.4" fill="currentColor" stroke="none" />
      <path d="M12 4.9v4.3M7.2 7.2l3.3 2.9M16.8 7.2l-3.3 2.9" />
    </svg>
  );
}

type ConexaoFeedback =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "shared"; message: string }
  | { kind: "info"; message: string; action?: { label: string; href: string } };

export function ArticleShare({ articleId, articleSlug, title, url, className }: ArticleShareProps) {
  const [copied, setCopied] = useState(false);
  const [copiedLabel, setCopiedLabel] = useState("Link copiado");
  const [conexao, setConexao] = useState<ConexaoFeedback>({ kind: "idle" });

  const copyLink = async (where?: string) => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Fallback para navegadores sem Clipboard API
      const textarea = document.createElement("textarea");
      textarea.value = url;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      textarea.remove();
    }
    setCopiedLabel(where ? `Link copiado — cole no ${where}.` : "Link copiado");
    setCopied(true);
    trackArticleEvent("article_copy_link");
    setTimeout(() => setCopied(false), 2500);
  };

  const nativeShare = async () => {
    if (!navigator.share) return;
    try {
      await navigator.share({ title, url });
      trackArticleEvent("article_share");
    } catch {
      /* usuário cancelou — sem ação */
    }
  };

  /**
   * Instagram — a plataforma não possui endpoint web de compartilhamento.
   * Capacidade real: share nativo do dispositivo (mobile); caso contrário,
   * cópia do link com instrução honesta. Nunca promete postagem automática.
   */
  const shareInstagram = async () => {
    trackArticleEvent("article_share", { network: "instagram" });
    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        /* usuário cancelou — sem ação */
      }
    }
    await copyLink("Instagram");
  };

  /**
   * Conexão — compartilhamento interno na rede do ecossistema, via
   * integração EXISTENTE (POST /api/social-conexao/shares). Sem sessão
   * Conexão no portal, o 401/403 vira mensagem honesta + acesso à conta.
   */
  const shareToConexao = async () => {
    trackArticleEvent("article_share", { network: "conexao" });
    if (conexao.kind === "loading") return;
    setConexao({ kind: "loading" });
    try {
      const res = await fetch("/api/v1/social/shares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          article_slug: articleSlug,
          article_title: title,
          article_link: url,
        }),
      });
      if (res.ok) {
        setConexao({ kind: "shared", message: "Compartilhado na rede Conexão." });
        setTimeout(() => setConexao({ kind: "idle" }), 4000);
        return;
      }
      switch (res.status) {
        case 401:
          setConexao({
            kind: "info",
            message: "Para compartilhar na rede Conexão, entre na sua conta.",
            action: { label: "Entrar no Conexão", href: `${CONEXAO_ID_SITE_URL}/login` },
          });
          break;
        case 403:
          setConexao({
            kind: "info",
            message: "O compartilhamento interno na rede Conexão é restrito a perfis editoriais.",
            action: { label: "Entrar no Conexão", href: `${CONEXAO_ID_SITE_URL}/login` },
          });
          break;
        case 409:
          setConexao({
            kind: "info",
            message: "Você já compartilhou esta notícia na rede Conexão.",
          });
          break;
        case 422:
          setConexao({
            kind: "info",
            message: "Esta notícia ainda não está elegível para o compartilhamento interno.",
          });
          break;
        default:
          setConexao({
            kind: "info",
            message: "Rede Conexão indisponível no momento. Tente novamente mais tarde.",
            action: { label: "Abrir Conexão", href: `${CONEXAO_ID_SITE_URL}/social` },
          });
      }
    } catch {
      setConexao({
        kind: "info",
        message: "Rede Conexão indisponível no momento. Tente novamente mais tarde.",
        action: { label: "Abrir Conexão", href: `${CONEXAO_ID_SITE_URL}/social` },
      });
    }
  };

  const shareTo = (network: string) => () => trackArticleEvent("article_share", { network });

  const waText = encodeURIComponent(`${title} ${url}`);
  const encodedUrl = encodeURIComponent(url);
  const encodedTitle = encodeURIComponent(title);

  return (
    <div className={cn("article-share flex flex-wrap items-center gap-2", className)}>
      <a
        href={`https://wa.me/?text=${waText}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Compartilhar no WhatsApp"
        title="WhatsApp"
        onClick={shareTo("whatsapp")}
        className={cn(buttonBase, "hover:text-emerald-600")}
      >
        <BrandIcon icon={siWhatsapp} />
      </a>
      <a
        href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Compartilhar no Facebook"
        title="Facebook"
        onClick={shareTo("facebook")}
        className={cn(buttonBase, "hover:text-info")}
      >
        <BrandIcon icon={siFacebook} />
      </a>
      <button
        type="button"
        onClick={shareInstagram}
        aria-label="Compartilhar no Instagram"
        title="Instagram (compartilhamento nativo ou cópia do link)"
        className={cn(buttonBase, "hover:text-pink-600")}
      >
        <BrandIcon icon={siInstagram} />
      </button>
      <a
        href={`https://x.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Compartilhar no X"
        title="X"
        onClick={shareTo("x")}
        className={cn(buttonBase, "hover:text-ink")}
      >
        <BrandIcon icon={siX} />
      </a>
      <a
        href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Compartilhar no LinkedIn"
        title="LinkedIn"
        onClick={shareTo("linkedin")}
        className={cn(buttonBase, "hover:text-info")}
      >
        <LinkedInIcon className="size-4" />
      </a>
      <a
        href={`https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Compartilhar no Telegram"
        title="Telegram"
        onClick={shareTo("telegram")}
        className={cn(buttonBase, "hover:text-sky-500")}
      >
        <BrandIcon icon={siTelegram} />
      </a>
      <button
        type="button"
        onClick={shareToConexao}
        aria-label="Compartilhar no Conexão"
        title="Conexão (rede interna do ecossistema)"
        className={cn(
          buttonBase,
          "hover:text-cnc-red",
          conexao.kind === "shared" && "border-emerald-600 text-emerald-600",
        )}
      >
        <ConexaoIcon className="size-4" />
      </button>
      <button
        type="button"
        onClick={() => copyLink()}
        aria-label="Copiar link"
        title="Copiar link"
        className={cn(buttonBase, copied && "border-emerald-600 text-emerald-600")}
      >
        {copied ? <Check className="size-4" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
      </button>
      {typeof navigator !== "undefined" && "share" in navigator && (
        <button
          type="button"
          onClick={nativeShare}
          aria-label="Compartilhar"
          title="Compartilhar"
          className={cn(buttonBase, "border-primary text-ink")}
        >
          <Share2 className="size-4" aria-hidden />
        </button>
      )}
      <BookmarkButton articleId={articleId} articleSlug={articleSlug} />
      {copied && (
        <span role="status" className="text-xs font-bold text-emerald-600">
          {copiedLabel}
        </span>
      )}
      {conexao.kind !== "idle" && (
        <span role="status" className="text-xs font-bold text-ink-soft">
          {conexao.kind === "loading"
            ? "Compartilhando…"
            : conexao.kind === "shared"
              ? conexao.message
              : conexao.message}
          {conexao.kind === "info" && conexao.action && (
            <a
              href={conexao.action.href}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-1.5 font-semibold text-cnc-red underline hover:no-underline"
            >
              {conexao.action.label}
            </a>
          )}
        </span>
      )}
    </div>
  );
}
