"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/utils";

export interface ShareButtonProps {
  title: string;
  url: string;
  className?: string;
}

/**
 * Compartilhar — usa Web Share API quando disponível (celular);
 * em desktop copia o link para a área de transferência.
 */
export function ShareButton({ title, url, className }: ShareButtonProps) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // Usuário cancelou — não faz nada.
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard indisponível (HTTP sem permissão) — sem ação.
    }
  };

  return (
    <IconButton
      aria-label={copied ? "Link copiado" : "Compartilhar"}
      onClick={share}
      className={className}
    >
      {copied ? (
        <Check className={cn("size-4.5 text-success")} aria-hidden />
      ) : (
        <Share2 className="size-4.5" aria-hidden />
      )}
    </IconButton>
  );
}
