import { ClipboardList } from "lucide-react";

export interface ServiceBoxProps {
  service: Record<string, string>;
}

const FIELD_ORDER: { key: string; label: string }[] = [
  { key: "Data", label: "Data" },
  { key: "Horário", label: "Horário" },
  { key: "Local", label: "Local" },
  { key: "Endereço", label: "Endereço" },
  { key: "Preço", label: "Preço" },
  { key: "Inscrição", label: "Inscrição" },
  { key: "Prazo", label: "Prazo" },
  { key: "Telefone", label: "Telefone" },
  { key: "WhatsApp", label: "WhatsApp" },
  { key: "Site oficial", label: "Site oficial" },
];

/** SERVIÇO da notícia (seção 17) — dados estruturados do banco. */
export function ServiceBox({ service }: ServiceBoxProps) {
  const entries = FIELD_ORDER.filter(({ key }) => Boolean(service[key]?.trim()));
  if (entries.length === 0) return null;

  const renderValue = (key: string, value: string) => {
    if (key === "Telefone" && /^[\d\s()-]+$/.test(value)) {
      return (
        <a href={`tel:${value.replace(/\D/g, "")}`} className="font-semibold text-primary-dark hover:underline">
          {value}
        </a>
      );
    }
    if (key === "WhatsApp") {
      const phone = value.replace(/\D/g, "");
      if (/^\d{10,13}$/.test(phone)) {
        return (
          <a
            href={`https://wa.me/${phone}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-primary-dark hover:underline"
          >
            {value}
          </a>
        );
      }
    }
    if (key === "Site oficial" && /^https?:\/\//i.test(value)) {
      return (
        <a
          href={value}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-primary-dark hover:underline"
        >
          {value.replace(/^https?:\/\//i, "")}
        </a>
      );
    }
    return value;
  };

  return (
    <section
      aria-labelledby="servico-titulo"
      className="rounded-xl border border-line bg-surface p-4 md:p-5"
    >
      <h2
        id="servico-titulo"
        className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary-dark"
      >
        <ClipboardList className="size-4" aria-hidden />
        Serviço
      </h2>
      <dl className="mt-3 divide-y divide-line">
        {entries.map(({ key, label }) => (
          <div key={key} className="grid grid-cols-[7rem_1fr] gap-2 py-2 text-sm">
            <dt className="font-semibold text-ink-soft">{label}</dt>
            <dd className="text-ink">{renderValue(key, service[key] ?? "")}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
