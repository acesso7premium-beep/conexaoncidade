"use client";

import { useRouter } from "next/navigation";
import { BellPlus } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface FollowButtonProps {
  /** Ex.: "Acompanhar chuvas em Cotia" */
  label?: string;
}

/**
 * Acompanhar assunto — requer usuário autenticado (seção 20).
 * Sem Conexão ID ativo, direciona para a área de entrada.
 * Tipo e id do alvo (cidade/bairro/categoria/tema/autor/evento)
 * serão recebidos na Fase 10.
 */
export function FollowButton({ label = "Acompanhar assunto" }: FollowButtonProps) {
  const router = useRouter();

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => router.push("/minha-conexao?origem=seguir")}
    >
      <BellPlus className="size-4" aria-hidden />
      {label}
    </Button>
  );
}
