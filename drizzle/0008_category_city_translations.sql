-- GLOBAL-100: traduções de rótulos de categorias e cidades (ADITIVA)
-- O texto original (categories.name / cities.name) NUNCA é sobrescrito.
CREATE TABLE IF NOT EXISTS "category_translations" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "category_id" uuid NOT NULL REFERENCES "categories"("id") ON DELETE CASCADE,
    "language" text NOT NULL CHECK ("language" IN ('en','es')),
    "label" text NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "category_translations_unique" UNIQUE ("category_id", "language")
);
CREATE INDEX IF NOT EXISTS "category_translations_lang_idx" ON "category_translations"("language");
CREATE TABLE IF NOT EXISTS "city_translations" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "city_id" uuid NOT NULL REFERENCES "cities"("id") ON DELETE CASCADE,
    "language" text NOT NULL CHECK ("language" IN ('en','es')),
    "label" text NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "city_translations_unique" UNIQUE ("city_id", "language")
);
CREATE INDEX IF NOT EXISTS "city_translations_lang_idx" ON "city_translations"("language");
