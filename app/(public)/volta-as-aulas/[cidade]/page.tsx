import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { cities } from "@/lib/db/schema/taxonomy";
import { buildMetadata } from "@/lib/seo";

export const revalidate = 300;

export const metadata: Metadata = buildMetadata({
  title: "Volta às Aulas Cotia 2027 — guia, materiais e serviços",
  description:
    "Guia da Volta às Aulas em Cotia: organização de materiais, etiquetas e identificação personalizadas, transporte escolar e serviços educacionais.",
  path: "/volta-as-aulas/cotia",
});

/**
 * PRT 012 — PROJETO-PILOTO VOLTA ÀS AULAS COTIA 2027 (FASE 25).
 * Página pública com conteúdo real e verificável. NENHUM preço definitivo,
 * parceiro inventado, transportador "autorizado" sem comprovação, data
 * oficial presumida ou estoque confirmado. Seções comerciais com CTA de
 * orçamento/parceria (leads com consentimento LGPD).
 */
export default async function VoltaAsAulasPage({
  params,
}: {
  params: Promise<{ cidade: string }>;
}) {
  const { cidade } = await params;
  const db = getDb();
  const city = db
    ? await db.query.cities.findFirst({ where: eq(cities.slug, cidade) })
    : null;
  if (!city) notFound();

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-8">
      <header>
        <p className="text-xs font-bold uppercase tracking-wide text-primary">Guia · Volta às Aulas 2027</p>
        <h1 className="mt-1 font-editorial text-3xl font-bold text-ink md:text-4xl">
          Volta às Aulas em {city.name}
        </h1>
        <p className="mt-2 text-sm text-ink-soft">
          Organização de materiais, identificação personalizada, transporte
          escolar e serviços educacionais para famílias de {city.name} e região.
        </p>
      </header>

      <Section title="Lista de materiais e organização">
        <p>
          Antes de comprar, confira a lista oficial da escola. Dica prática:
          reaproveite itens do ano anterior em bom estado e identifique tudo
          com nome — cadernos, livros, estojo, lancheira e mochila.
        </p>
      </Section>

      <Section title="Etiquetas e identificação personalizadas">
        <p>
          Etiquetas escolares e adesivos personalizados com o nome: resistentes,
          prontos para aplicar em cadernos, livros, lancheiras e materiais.
          Peça um orçamento informando a quantidade e o nome a imprimir.
        </p>
        <p className="text-xs text-ink-faint">
          Personalização com pré-visualização antes da produção — a aprovação do
          cliente é obrigatória. Dados de crianças protegidos (LGPD).
        </p>
      </Section>

      <Section title="Produtos personalizados (Conexão Maker)">
        <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft">
          <li>Identificadores de mochila, estojo e lancheira (3D).</li>
          <li>Chaveiros personalizados e chaveiros NFC.</li>
          <li>Réguas, marcadores e organizadores personalizados.</li>
          <li>Kits de etiquetas impressas (plotter) — modelos Essencial, Identificação e Premium.</li>
          <li>Modalidade DIY para kits elegíveis, com instruções e nível de dificuldade.</li>
        </ul>
        <p className="text-xs text-ink-faint">
          Preços parametrizáveis — nenhum valor definitivo publicado. Gravação a
          laser: catálogo futuro, ainda não disponível (equipamento não homologado).
        </p>
      </Section>

      <Section title="Transporte escolar">
        <p>
          Cadastro de transportadores em preparação: município, bairros e
          escolas atendidas, turno e contato comercial — com status de
          verificação documental. Nenhum transportador é apresentado como
          autorizado sem comprovação.
        </p>
        <p className="text-xs text-ink-faint">
          Não publicamos rotas individualizadas nem dados de estudantes.
        </p>
      </Section>

      <Section title="Calendário escolar">
        <p className="text-sm text-ink-soft">
          As datas oficiais do ano letivo de {city.name} serão publicadas aqui
          assim que confirmadas pelos canais oficiais — não antecipamos datas.
        </p>
      </Section>

      <Section title="Perguntas frequentes (AEO)">
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="font-bold text-ink">Quando começa o ano letivo 2027 em Cotia?</dt>
            <dd className="text-ink-soft">As datas oficiais serão divulgadas pela Secretaria de Educação — esta página será atualizada quando publicadas.</dd>
          </div>
          <div>
            <dt className="font-bold text-ink">Como economizar na lista de materiais?</dt>
            <dd className="text-ink-soft">Reaproveite itens em bom estado, compare preços entre papelarias da região e priorize a lista oficial da escola.</dd>
          </div>
          <div>
            <dt className="font-bold text-ink">As etiquetas personalizadas resistem à água?</dt>
            <dd className="text-ink-soft">Nossas etiquetas são produzidas em vinil compatível para uso escolar; a durabilidade depende do uso — detalhes no orçamento.</dd>
          </div>
        </dl>
      </Section>

      <Section title="Solicitar orçamento">
        <form method="post" action="/api/v1/leads" className="space-y-3 rounded-xl border border-line bg-surface p-5">
          <input type="hidden" name="origin" value="volta-as-aulas-cotia" />
          {/* honeypot anti-spam — campos vazios exigidos; bots que preenchem são rejeitados */}
          <div className="hidden" aria-hidden="true">
            <input type="text" name="website" tabIndex={-1} autoComplete="off" />
          </div>
          <input type="hidden" name="kind" value="orcamento" />
          <label className="block text-xs font-bold uppercase tracking-wide text-ink-soft" htmlFor="vaa-nome">
            Nome
            <input id="vaa-nome" name="name" required className="mt-1 block w-full rounded-lg border border-line bg-background px-3 py-2 text-sm text-ink" />
          </label>
          <label className="block text-xs font-bold uppercase tracking-wide text-ink-soft" htmlFor="vaa-contato">
            E-mail ou WhatsApp (contato comercial)
            <input id="vaa-contato" name="contact" required className="mt-1 block w-full rounded-lg border border-line bg-background px-3 py-2 text-sm text-ink" />
          </label>
          <label className="block text-xs font-bold uppercase tracking-wide text-ink-soft" htmlFor="vaa-msg">
            O que você precisa? (produto, quantidade, nome a imprimir…)
            <textarea id="vaa-msg" name="message" rows={4} className="mt-1 block w-full rounded-lg border border-line bg-background px-3 py-2 text-sm text-ink" />
          </label>
          <label className="flex items-start gap-2 text-xs text-ink-soft">
            <input type="checkbox" name="consent" value="on" required className="mt-0.5 size-4 accent-[#f97316]" />
            Autorizo o contato para responder a este orçamento e o tratamento dos dados
            informados para essa finalidade (LGPD).
          </label>
          <button type="submit" className="rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-dark">
            Enviar solicitação
          </button>
        </form>
      </Section>

      <Section title="Seja parceiro">
        <p className="text-sm text-ink-soft">
          Papelarias, transportadores escolares verificados e serviços
          educacionais de {city.name}: cadastro em preparação. Envie um
          orçamento acima com o assunto "parceria" ou aguarde o formulário
          dedicado.
        </p>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="font-editorial text-xl font-bold text-ink">{title}</h2>
      <div className="mt-2 text-sm text-ink-soft">{children}</div>
    </section>
  );
}
