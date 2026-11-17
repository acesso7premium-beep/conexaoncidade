"use client";

import { useState } from "react";
import { Field, TextInput } from "@/components/admin/field";

export interface SlugFieldProps {
  defaultValue?: string;
}

/**
 * Campo de slug com sugestão automática a partir do título
 * (somente enquanto o slug estiver vazio). O pai deve usar `key`
 * para reiniciar o estado quando o artigo muda.
 */
export function SlugField({ defaultValue = "" }: SlugFieldProps) {
  const [slug, setSlug] = useState(defaultValue);

  const onTitleChange = (value: string) => {
    setSlug((current) =>
      current === ""
        ? value
            .normalize("NFD")
            .replace(/[̀-ͯ]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 120)
        : current
    );
  };

  return (
    <>
      <Field
        label="Título"
        htmlFor="title"
        hint="Título jornalístico completo da matéria."
      >
        <TextInput
          id="title"
          name="title"
          required
          maxLength={300}
          placeholder="Ex.: Chuva fecha avenida na altura do km 30"
          onChange={(e) => onTitleChange(e.target.value)}
        />
      </Field>
      <Field
        label="Slug (URL)"
        htmlFor="slug"
        hint="Aparece no endereço: /noticia/seu-slug. Apenas minúsculas, números e hífens."
      >
        <TextInput
          id="slug"
          name="slug"
          required
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          placeholder="chuva-fecha-avenida-cotia"
          pattern="[a-z0-9\\-]+"
        />
      </Field>
    </>
  );
}
