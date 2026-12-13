"use client";

import { useRef, useState } from "react";
import { CsrfInput } from "@/components/admin/csrf-input";

const FORMATS = [
  { key: "mobile-large", label: "Mobile grande — 320×100 (MOBILE-ANCHOR)" },
  { key: "superbanner", label: "Superbanner — 970×90" },
  { key: "leaderboard", label: "Leaderboard — 728×90" },
] as const;

interface PlanInfo {
  plan: {
    fit: string;
    scale: number;
    offset: { x: number; y: number } | null;
  };
  manifest: { idempotencyKey: string; generatedAt: string };
  originalUrl: string;
  originalHash: string;
}

function sampleCorner(img: HTMLImageElement): string {
  const c = document.createElement("canvas");
  c.width = 1;
  c.height = 1;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1);
  const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data);
  return `rgb(${r},${g},${b})`;
}

/** Renderiza a adaptação contain-pad/exact por canvas (determinístico, local). */
function renderAdaptation(img: HTMLImageElement, w: number, h: number): HTMLCanvasElement {
  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;
  const scale = Math.min(w / srcW, h / srcH);
  const dw = Math.round(srcW * scale);
  const dh = Math.round(srcH * scale);
  const ox = Math.round((w - dw) / 2);
  const oy = Math.round((h - dh) / 2);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = sampleCorner(img);
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, ox, oy, dw, dh);
  return c;
}

export function CentralAdaptacao() {
  const [file, setFile] = useState<File | null>(null);
  const [srcUrl, setSrcUrl] = useState<string | null>(null);
  const [info, setInfo] = useState<Record<string, PlanInfo> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [processando, setProcessando] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  async function processar() {
    setErro(null);
    setProcessando(true);
    setInfo(null);
    try {
      if (!file) throw new Error("Selecione o arquivo original.");
      setSrcUrl(URL.createObjectURL(file));
      const next: Record<string, PlanInfo> = {};
      for (const f of FORMATS) {
        const fd = new FormData();
        fd.set("_csrf", (document.querySelector<HTMLInputElement>("[name=_csrf]")?.value ?? ""));
        fd.set("format_key", f.key);
        fd.set("file", file);
        const res = await fetch("/api/v1/admin/ads/adaptacao", { method: "POST", body: fd });
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          throw new Error((data?.error as string) ?? `Falha ${res.status} no formato ${f.label}.`);
        }
        next[f.key] = (await res.json()) as PlanInfo;
      }
      setInfo(next);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao processar.");
    } finally {
      setProcessando(false);
    }
  }

  function baixar(formatKey: string) {
    const img = imgRef.current;
    if (!img) return;
    const f = FORMATS.find((x) => x.key === formatKey)!;
    const [w, h] = f.label.match(/(\d+)×(\d+)/)!.slice(1).map(Number);
    const canvas = renderAdaptation(img, w, h);
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `adaptacao-${w}x${h}.png`;
    a.click();
  }

  return (
    <div className="mt-6 space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <label className="text-sm text-ink-soft">
          Peça original (PNG, JPEG, WebP ou GIF até 8 MB)
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="mt-1 block text-sm text-ink"
          />
        </label>
        <CsrfInput />
        <button
          type="button"
          onClick={processar}
          disabled={!file || processando}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-black disabled:opacity-50"
        >
          {processando ? "Processando…" : "Gerar adaptações"}
        </button>
      </div>

      {erro && (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {erro}
        </p>
      )}

      {srcUrl && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={srcUrl}
            alt="Peça original enviada"
            className="hidden"
            onLoad={() => {
              /* mantém imagem pronta para os previews/renders */
            }}
          />
          <div className="grid gap-6 lg:grid-cols-3">
            {FORMATS.map((f) => (
              <div key={f.key} className="rounded-xl border border-line bg-surface p-4">
                <h2 className="text-sm font-bold text-ink">{f.label}</h2>
                {info?.[f.key] ? (
                  <>
                    <p className="mt-1 text-xs text-ink-soft">
                      fit: {info[f.key].plan.fit} · escala: {info[f.key].plan.scale} · hash origem:{" "}
                      {info[f.key].originalHash.slice(0, 12)}…
                    </p>
                    <p className="text-xs text-ink-soft">
                      idempotência: {info[f.key].manifest.idempotencyKey.slice(0, 16)}…
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-xs text-ink-soft">Aguardando processamento…</p>
                )}
                <button
                  type="button"
                  onClick={() => baixar(f.key)}
                  disabled={!info?.[f.key]}
                  className="mt-3 w-full rounded-lg border border-line px-3 py-2 text-xs font-bold text-ink disabled:opacity-40"
                >
                  Baixar PNG adaptado
                </button>
              </div>
            ))}
          </div>
          <p className="text-xs text-ink-soft">
            Validação visual humana obrigatória antes de publicar. Para publicar, use o fluxo
            normal: <a className="underline" href="/redacao/ads/criativos">Cadastrar criativo</a>{" "}
            vinculado à campanha.
          </p>
        </>
      )}
    </div>
  );
}
