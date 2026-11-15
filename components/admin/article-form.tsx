import { CsrfInput } from "@/components/admin/csrf-input";
import { Field, SelectInput, TextArea, TextInput } from "@/components/admin/field";
import { SlugField } from "@/components/admin/slug-field";
import { SERVICE_FIELD_LIST } from "@/lib/services/article-form";
import { EDITORIAL_NATURES, NATURE_LABELS } from "@/lib/editorial/classify-nature";

export interface ArticleFormOption {
  id: string;
  label: string;
}

export interface ArticleFormData {
  title?: string | null;
  slug?: string | null;
  chapeu?: string | null;
  subtitle?: string | null;
  content?: string | null;
  summaryPoints?: string[] | null;
  serviceInfo?: Record<string, string> | null;
  fonte?: string | null;
  originalUrl?: string | null;
  imageHero?: string | null;
  imageOg?: string | null;
  imageCard?: string | null;
  imageAlt?: string | null;
  imageCredit?: string | null;
  seoMetaTitle?: string | null;
  seoMetaDescription?: string | null;
  destaque?: string | null;
  generateWebStory?: boolean | null;
  categoryId?: string | null;
  cityId?: string | null;
  authorId?: string | null;
  topicId?: string | null;
  latitude?: string | null;
  longitude?: string | null;
  /** MÓDULO B — natureza editorial (correção manual da classificação). */
  nature?: string | null;
  natureReason?: string | null;
  tagNames?: string[];
  galleryImages?: { url: string; alt?: string | null; credit?: string | null }[] | null;
}

export interface ArticleFormProps {
  action: string;
  data?: ArticleFormData;
  categories: ArticleFormOption[];
  cities: ArticleFormOption[];
  authors: ArticleFormOption[];
  topics: ArticleFormOption[];
  submitLabel: string;
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="border-b border-line pb-2 font-editorial text-base font-bold text-ink">
      {children}
    </h2>
  );
}

/** Formulário editorial completo (criar/editar) — seções 14–18 e 32. */
export function ArticleForm({
  action,
  data,
  categories,
  cities,
  authors,
  topics,
  submitLabel,
}: ArticleFormProps) {
  const d = data ?? {};
  return (
    <form method="post" action={action} className="space-y-8">
      <CsrfInput />

      <section className="space-y-4 rounded-xl border border-line bg-background p-5 shadow-card">
        <SectionTitle>Dados básicos</SectionTitle>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-4 md:col-span-2">
            <SlugField key={d.slug ?? "novo"} defaultValue={d.slug ?? ""} />
          </div>
          <Field label="Chapéu" htmlFor="chapeu" hint="Rótulo curto acima do título (ex.: MOBILIDADE).">
            <TextInput id="chapeu" name="chapeu" defaultValue={d.chapeu ?? ""} maxLength={80} />
          </Field>
          <Field label="Subtítulo" htmlFor="subtitle">
            <TextInput id="subtitle" name="subtitle" defaultValue={d.subtitle ?? ""} maxLength={300} />
          </Field>
          <Field label="Editoria" htmlFor="category_id">
            <SelectInput id="category_id" name="category_id" defaultValue={d.categoryId ?? ""}>
              <option value="">— Sem editoria —</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label="Cidade" htmlFor="city_id">
            <SelectInput id="city_id" name="city_id" defaultValue={d.cityId ?? ""}>
              <option value="">— Sem cidade —</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label="Autor" htmlFor="author_id">
            <SelectInput id="author_id" name="author_id" defaultValue={d.authorId ?? ""}>
              <option value="">— Sem autor —</option>
              {authors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label="Tema" htmlFor="topic_id" hint="Agrupa a matéria na linha do tempo 'Entenda o assunto'.">
            <SelectInput id="topic_id" name="topic_id" defaultValue={d.topicId ?? ""}>
              <option value="">— Sem tema —</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label="Tags" htmlFor="tags" hint="Separadas por vírgula (ex.: chuva, raposo-tavares)." className="md:col-span-2">
            <TextInput id="tags" name="tags" defaultValue={d.tagNames?.join(", ") ?? ""} />
          </Field>
          <Field
            label="Natureza editorial"
            htmlFor="nature"
            hint="Definida automaticamente no gate de importação (Módulo B). Corrija aqui quando a classificação estiver errada — publicações administrativas ficam fora do feed público."
            className="md:col-span-2"
          >
            <SelectInput id="nature" name="nature" defaultValue={d.nature ?? ""}>
              <option value="">— Não classificada (histórica) —</option>
              {EDITORIAL_NATURES.map((n) => (
                <option key={n} value={n}>
                  {NATURE_LABELS[n]}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field
            label="Motivo da classificação"
            htmlFor="nature_reason"
            hint="Registro do porquê (gerado pelo classificador; mantenha ao corrigir)."
            className="md:col-span-2"
          >
            <TextInput id="nature_reason" name="nature_reason" defaultValue={d.natureReason ?? ""} maxLength={500} />
          </Field>
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-line bg-background p-5 shadow-card">
        <SectionTitle>Conteúdo</SectionTitle>
        <Field
          label="Conteúdo integral (HTML editorial)"
          htmlFor="content"
          hint="Permitido: <p>, <h2>, <blockquote>, <strong>, <ul>, <li>. O lide aceita <p><strong>…</strong></p>. Tudo é sanitizado ao salvar — nunca alterado na exibição."
        >
          <TextArea
            id="content"
            name="content"
            required
            rows={16}
            defaultValue={d.content ?? ""}
            placeholder={"<p><strong>Lide da matéria.</strong></p>\n<h2>Subtítulo</h2>\n<p>Parágrafo…</p>"}
          />
        </Field>
        <Field
          label="EM RESUMO"
          htmlFor="summary_points"
          hint="3 a 5 pontos factuais, um por linha. Complementa a matéria — nunca a substitui."
        >
          <TextArea
            id="summary_points"
            name="summary_points"
            rows={5}
            defaultValue={d.summaryPoints?.join("\n") ?? ""}
            placeholder={"Ponto um\nPonto dois\nPonto três"}
          />
        </Field>
      </section>

      <section className="space-y-4 rounded-xl border border-line bg-background p-5 shadow-card">
        <SectionTitle>Serviço (se aplicável)</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICE_FIELD_LIST.map((field) => (
            <Field key={field} label={field} htmlFor={`service_${field}`}>
              <TextInput
                id={`service_${field}`}
                name={`service_${field}`}
                defaultValue={d.serviceInfo?.[field] ?? ""}
              />
            </Field>
          ))}
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-line bg-background p-5 shadow-card">
        <SectionTitle>Localização</SectionTitle>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Latitude" htmlFor="latitude" hint="Ex.: -23.6105 (mapa aparece quando preenchida).">
            <TextInput id="latitude" name="latitude" defaultValue={d.latitude ?? ""} inputMode="decimal" />
          </Field>
          <Field label="Longitude" htmlFor="longitude" hint="Ex.: -46.9192">
            <TextInput id="longitude" name="longitude" defaultValue={d.longitude ?? ""} inputMode="decimal" />
          </Field>
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-line bg-background p-5 shadow-card">
        <SectionTitle>Multimídia</SectionTitle>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Imagem principal (hero)" htmlFor="image_hero">
            <TextInput id="image_hero" name="image_hero" defaultValue={d.imageHero ?? ""} inputMode="url" placeholder="https://…" />
          </Field>
          <Field label="Imagem OpenGraph (og)" htmlFor="image_og">
            <TextInput id="image_og" name="image_og" defaultValue={d.imageOg ?? ""} inputMode="url" placeholder="https://…" />
          </Field>
          <Field label="Imagem do card" htmlFor="image_card">
            <TextInput id="image_card" name="image_card" defaultValue={d.imageCard ?? ""} inputMode="url" placeholder="https://…" />
          </Field>
          <Field label="Texto alternativo (alt)" htmlFor="image_alt" hint="Descrição da imagem para acessibilidade (obrigatória se houver imagem).">
            <TextInput id="image_alt" name="image_alt" defaultValue={d.imageAlt ?? ""} maxLength={300} />
          </Field>
          <Field label="Crédito da imagem" htmlFor="image_credit">
            <TextInput id="image_credit" name="image_credit" defaultValue={d.imageCredit ?? ""} />
          </Field>
          <Field
            label="Galeria"
            htmlFor="gallery_images"
            hint="Uma imagem por linha: url | alt | crédito (ex.: https://…/foto.jpg | Fachada da escola | Divulgação)"
            className="md:col-span-2"
          >
            <TextArea
              id="gallery_images"
              name="gallery_images"
              rows={3}
              defaultValue={d.galleryImages?.map((g) => [g.url, g.alt, g.credit].filter(Boolean).join(" | ")).join("\n") ?? ""}
            />
          </Field>
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-line bg-background p-5 shadow-card">
        <SectionTitle>SEO e fonte</SectionTitle>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Título SEO" htmlFor="seo_meta_titulo" hint="Se vazio, usa o título da matéria.">
            <TextInput id="seo_meta_titulo" name="seo_meta_titulo" defaultValue={d.seoMetaTitle ?? ""} maxLength={120} />
          </Field>
          <Field label="Descrição SEO" htmlFor="seo_meta_descricao" hint="Se vazio, usa o subtítulo.">
            <TextInput id="seo_meta_descricao" name="seo_meta_descricao" defaultValue={d.seoMetaDescription ?? ""} maxLength={200} />
          </Field>
          <Field label="Fonte" htmlFor="fonte">
            <TextInput id="fonte" name="fonte" defaultValue={d.fonte ?? ""} />
          </Field>
          <Field label="URL original (fonte)" htmlFor="original_url">
            <TextInput id="original_url" name="original_url" defaultValue={d.originalUrl ?? ""} inputMode="url" placeholder="https://…" />
          </Field>
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-line bg-background p-5 shadow-card">
        <SectionTitle>Publicação</SectionTitle>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Destaque" htmlFor="destaque" hint="Featured: exibido no topo da home (hero).">
            <SelectInput id="destaque" name="destaque" defaultValue={d.destaque ?? "none"}>
              <option value="none">Nenhum</option>
              <option value="home">Home (secundárias)</option>
              <option value="featured">Destaque principal (hero)</option>
              <option value="urgent">Urgente</option>
            </SelectInput>
          </Field>
          <div className="flex items-end pb-2">
            <label htmlFor="generate_web_story" className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
              <input
                id="generate_web_story"
                name="generate_web_story"
                type="checkbox"
                defaultChecked={d.generateWebStory ?? false}
                className="size-4 accent-[#f97316]"
              />
              Gerar Web Story derivada desta matéria
            </label>
          </div>
        </div>
      </section>

      <div className="flex items-center justify-end gap-3">
        <button
          type="submit"
          className="rounded-lg bg-primary px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
