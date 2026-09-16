"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";
import { siFacebook, siWhatsapp, siX } from "simple-icons";
import { BrandIcon } from "@/components/ui/brand-icon";
import { BookmarkButton } from "@/components/ui/bookmark-button";
import { ShareButton } from "@/components/ui/share-button";
import { cn } from "@/lib/utils";

export interface ArticleShareProps {
  articleId: string;
  articleSlug: string;
  title: string;
  url: string;
  className?: string;
}

const buttonBase =
  "flex size-10 items-center justify-center rounded-full border border-line bg-background text-ink-soft transition-colors hover:border-primary hover:text-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/**
 * Compartilhamento da notícia (seção 14): WhatsApp, Facebook, X,
 * copiar link, compartilhar nativo e salvar.
 */
export function ArticleShare({ articleId, articleSlug, title, url, className }: ArticleShareProps) {
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard indisponível (HTTP sem permissão) — sem ação.
    }
  };

  const waText = encodeURIComponent(`${title} ${url}`);

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <a
        href={`https://wa.me/?text=${waText}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Compartilhar no WhatsApp"
        title="WhatsApp"
        className={cn(buttonBase, "hover:border-emerald-600 hover:text-emerald-600")}
      >
        <BrandIcon icon={siWhatsapp} />
      </a>
      <a
        href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Compartilhar no Facebook"
        title="Facebook"
        className={cn(buttonBase, "hover:border-info hover:text-info")}
      >
        <BrandIcon icon={siFacebook} />
      </a>
      <a
        href={`https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Compartilhar no X"
        title="X"
        className={buttonBase}
      >
        <BrandIcon icon={siX} />
      </a>
      <button
        type="button"
        onClick={copyLink}
        aria-label={copied ? "Link copiado" : "Copiar link"}
        title="Copiar link"
        className={buttonBase}
      >
        {copied ? (
          <Check className="size-4 text-success" aria-hidden />
        ) : (
          <Link2 className="size-4" aria-hidden />
        )}
      </button>
      <ShareButton title={title} url={url} className={buttonBase} />
      <BookmarkButton articleId={articleId} articleSlug={articleSlug} className={buttonBase} />
    </div>
  );
}
