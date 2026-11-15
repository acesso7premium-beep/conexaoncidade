"use client";

/**
 * COMPARTILHAMENTO (seções 22-24) — WhatsApp, Facebook, X, LinkedIn,
 * Telegram, copiar link e Web Share API no mobile. Feedback visível
 * ("Link copiado") sem alert().
 */
import { useState } from "react";
import { Check, Link2, Share2 } from "lucide-react";
import { siFacebook, siTelegram, siWhatsapp, siX } from "simple-icons";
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

/** LinkedIn — a marca foi removida das bibliotecas de ícones; SVG próprio. */
function LinkedInIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

export function ArticleShare({ articleId, articleSlug, title, url, className }: ArticleShareProps) {
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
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
        onClick={copyLink}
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
          Link copiado
        </span>
      )}
    </div>
  );
}
