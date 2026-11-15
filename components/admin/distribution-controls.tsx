"use client";

/**
 * CONTROLES DO PAINEL DE DISTRIBUIÇÃO — modos de canal e ações por job.
 */
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { RefreshCw } from "lucide-react";



export function ChannelModeSelect({
  channel,
  mode,
  csrf,
}: {
  channel: string;
  mode: string;
  csrf: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  async function changeMode(nextMode: string) {
    const form = new FormData();
    form.set("action", "set_channel_mode");
    form.set("channel", channel);
    form.set("mode", nextMode);
    form.set("_csrf", csrf);
    const res = await fetch("/api/v1/admin/distribution", { method: "POST", body: form });
    const data = await res.json();
    if (!data.ok) return;
    startTransition(() => router.refresh());
  }

  return (
    <select
      value={mode}
      disabled={pending}
      onChange={(e) => changeMode(e.target.value)}
      aria-label={`Modo do canal ${channel}`}
      className="rounded-md border border-line bg-background px-2 py-1 text-xs font-semibold text-ink"
    >
      <option value="off">OFF</option>
      <option value="manual">MANUAL</option>
      <option value="auto">AUTOMÁTICO</option>
    </select>
  );
}

export function JobActions({
  jobId,
  articleId,
  channel,
  status,
  csrf,
}: {
  jobId: string;
  articleId: string | null;
  channel: string;
  status: string;
  csrf: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  async function postAction(action: string) {
    if (!articleId) return;
    const form = new FormData();
    form.set("action", action);
    if (action === "retry_job") form.set("job_id", jobId);
    else {
      form.set("article_id", articleId);
      form.set("channel", channel);
    }
    form.set("_csrf", csrf);
    const res = await fetch("/api/v1/admin/distribution", { method: "POST", body: form });
    const data = await res.json();
    if (!data.ok) return;
    startTransition(() => router.refresh());
  }

  if (status === "erro" || status === "nao_configurado" || status === "pendente") {
    return (
      <button
        type="button"
        disabled={pending}
        onClick={() => postAction("retry_job")}
        className="flex items-center gap-1 rounded-md border border-line bg-background px-2 py-1 text-xs font-bold text-ink hover:border-primary"
      >
        <RefreshCw className="size-3" aria-hidden /> Reenviar
      </button>
    );
  }

  if (channel === "webstory" || channel.startsWith("translate")) {
    return (
      <button
        type="button"
        disabled={pending}
        onClick={() => postAction("regenerate")}
        className="flex items-center gap-1 rounded-md border border-line bg-background px-2 py-1 text-xs font-bold text-ink hover:border-primary"
      >
        <RefreshCw className="size-3" aria-hidden /> Regenerar
      </button>
    );
  }

  return null;
}
