import { organizationJsonLd } from "@/lib/seo";

/** Renderiza bloco JSON-LD com segurança (conteúdo controlado internamente). */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

/** Schema da organização — inserido no layout público. */
export function OrganizationJsonLd() {
  return <JsonLd data={organizationJsonLd()} />;
}
