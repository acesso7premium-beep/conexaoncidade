"use client";

import { useState } from "react";

/**
 * O13 — página pública da newsletter (acessível: rótulos, erros associados,
 * consentimento explícito, foco visível). Confirmação = double opt-in.
 */
export function NewsletterForm() {
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");
  const [consent, setConsent] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function inscrever(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setSucesso(null);
    if (!consent) {
      setErro("Confirme o consentimento para receber a newsletter.");
      return;
    }
    setEnviando(true);
    try {
      const res = await fetch("/api/v1/newsletter?acao=inscrever", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, city: city || null }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        setSucesso(
          data?.confirmar
            ? `Quase lá! Confirme sua inscrição pelo link de verificação (sandbox): ${window.location.origin}${data.confirmar}`
            : "Inscrição registrada. Verifique seu e-mail para confirmar."
        );
      } else {
        setErro("Não foi possível inscrever. Verifique o e-mail informado.");
      }
    } catch {
      setErro("Falha de conexão. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={inscrever} className="mt-6 max-w-md space-y-4" noValidate>
      <div>
        <label htmlFor="news-email" className="block text-sm font-bold text-ink">
          E-mail
        </label>
        <input
          id="news-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
        />
      </div>
      <div>
        <label htmlFor="news-city" className="block text-sm font-bold text-ink">
          Cidade (opcional — para conteúdo municipal)
        </label>
        <input
          id="news-city"
          type="text"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
        />
      </div>
      <div className="flex items-start gap-2">
        <input
          id="news-consent"
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-1 size-4 accent-primary"
        />
        <label htmlFor="news-consent" className="text-xs text-ink-soft">
          Autorizo o envio de comunicações do Portal Conexão na Cidade e declaro estar de acordo com o
          tratamento dos dados conforme a política de privacidade. Posso cancelar a qualquer momento.
        </label>
      </div>
      {erro && (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {erro}
        </p>
      )}
      {sucesso && (
        <p role="status" className="rounded-lg border border-green-300 bg-green-50 p-3 text-sm text-green-800">
          {sucesso}
        </p>
      )}
      <button
        type="submit"
        disabled={enviando}
        className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-black disabled:opacity-50"
      >
        {enviando ? "Enviando…" : "Inscrever-se"}
      </button>
    </form>
  );
}
