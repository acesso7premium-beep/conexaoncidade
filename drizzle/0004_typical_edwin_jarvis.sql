CREATE TYPE "public"."ad_event_type" AS ENUM('impression', 'click', 'qr_scan', 'whatsapp_click', 'conversion');--> statement-breakpoint
CREATE TYPE "public"."campaign_status" AS ENUM('rascunho', 'aguardando', 'agendada', 'ativa', 'pausada', 'encerrada', 'cancelada', 'sem_criativo', 'erro');--> statement-breakpoint
CREATE TABLE "ad_campaign_slots" (
	"campaign_id" uuid NOT NULL,
	"slot_id" uuid NOT NULL,
	CONSTRAINT "ad_campaign_slots_campaign_id_slot_id_pk" PRIMARY KEY("campaign_id","slot_id")
);
--> statement-breakpoint
CREATE TABLE "ad_coupons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"discount" text,
	"product_id" uuid,
	"valid_until" timestamp with time zone,
	"limit" integer,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ad_creatives" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" "ad_type" DEFAULT 'banner' NOT NULL,
	"viewport" text DEFAULT 'all' NOT NULL,
	"width" integer,
	"height" integer,
	"aspect_ratio" text,
	"file_url" text,
	"alt" text,
	"cta" text,
	"html_safe" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ad_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_type" "ad_event_type" NOT NULL,
	"campaign_id" uuid,
	"creative_id" uuid,
	"slot_code" text,
	"city" text,
	"device" text,
	"page" text,
	"session_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ad_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"advertiser_id" uuid,
	"product_id" uuid,
	"status" text DEFAULT 'proposta' NOT NULL,
	"city" text,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ad_product_prices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"city" text,
	"period_days" integer DEFAULT 30 NOT NULL,
	"price_cents" integer,
	"promotion" text,
	"valid_until" timestamp with time zone,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ad_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"included_slots" jsonb,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ad_qr_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"label" text DEFAULT 'portal' NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ad_slots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"page_type" text DEFAULT 'home' NOT NULL,
	"description" text,
	"allowed_formats" jsonb DEFAULT '["responsive"]'::jsonb NOT NULL,
	"desktop_sizes" jsonb,
	"tablet_sizes" jsonb,
	"mobile_sizes" jsonb,
	"collapse_when_empty" boolean DEFAULT true NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "advertisers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"legal_name" text,
	"document" text,
	"contact" text,
	"email" text,
	"phone" text,
	"whatsapp" text,
	"website" text,
	"city" text,
	"logo_url" text,
	"notes" text,
	"status" text DEFAULT 'ativo' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ad_campaigns" ADD COLUMN "advertiser_id" uuid;--> statement-breakpoint
ALTER TABLE "ad_campaigns" ADD COLUMN "product_id" uuid;--> statement-breakpoint
ALTER TABLE "ad_campaigns" ADD COLUMN "status" "campaign_status" DEFAULT 'rascunho' NOT NULL;--> statement-breakpoint
ALTER TABLE "ad_campaigns" ADD COLUMN "model" text DEFAULT 'periodo_fixo';--> statement-breakpoint
ALTER TABLE "ad_campaigns" ADD COLUMN "budget" integer;--> statement-breakpoint
ALTER TABLE "ad_campaigns" ADD COLUMN "priority" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "ad_campaigns" ADD COLUMN "is_exclusive" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ad_campaigns" ADD COLUMN "weight" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "ad_campaigns" ADD COLUMN "frequency_cap" integer;--> statement-breakpoint
ALTER TABLE "ad_campaigns" ADD COLUMN "url_target" text;--> statement-breakpoint
ALTER TABLE "ad_campaigns" ADD COLUMN "whatsapp" text;--> statement-breakpoint
ALTER TABLE "ad_campaigns" ADD COLUMN "utm" text;--> statement-breakpoint
ALTER TABLE "ad_campaign_slots" ADD CONSTRAINT "ad_campaign_slots_campaign_id_ad_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."ad_campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_campaign_slots" ADD CONSTRAINT "ad_campaign_slots_slot_id_ad_slots_id_fk" FOREIGN KEY ("slot_id") REFERENCES "public"."ad_slots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_coupons" ADD CONSTRAINT "ad_coupons_product_id_ad_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."ad_products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_creatives" ADD CONSTRAINT "ad_creatives_campaign_id_ad_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."ad_campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_events" ADD CONSTRAINT "ad_events_campaign_id_ad_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."ad_campaigns"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_events" ADD CONSTRAINT "ad_events_creative_id_ad_creatives_id_fk" FOREIGN KEY ("creative_id") REFERENCES "public"."ad_creatives"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_orders" ADD CONSTRAINT "ad_orders_advertiser_id_advertisers_id_fk" FOREIGN KEY ("advertiser_id") REFERENCES "public"."advertisers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_orders" ADD CONSTRAINT "ad_orders_product_id_ad_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."ad_products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_product_prices" ADD CONSTRAINT "ad_product_prices_product_id_ad_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."ad_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_qr_codes" ADD CONSTRAINT "ad_qr_codes_campaign_id_ad_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."ad_campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ad_coupons_code_idx" ON "ad_coupons" USING btree ("code");--> statement-breakpoint
CREATE INDEX "creatives_campaign_idx" ON "ad_creatives" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "ad_events_campaign_idx" ON "ad_events" USING btree ("campaign_id","event_type","created_at");--> statement-breakpoint
CREATE INDEX "ad_events_slot_idx" ON "ad_events" USING btree ("slot_code","created_at");--> statement-breakpoint
CREATE INDEX "orders_status_idx" ON "ad_orders" USING btree ("status");--> statement-breakpoint
CREATE INDEX "prices_product_idx" ON "ad_product_prices" USING btree ("product_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ad_products_slug_idx" ON "ad_products" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "ad_qr_token_idx" ON "ad_qr_codes" USING btree ("token");--> statement-breakpoint
CREATE UNIQUE INDEX "ad_slots_code_idx" ON "ad_slots" USING btree ("code");--> statement-breakpoint
CREATE INDEX "advertisers_name_idx" ON "advertisers" USING btree ("name");--> statement-breakpoint
ALTER TABLE "ad_campaigns" ADD CONSTRAINT "ad_campaigns_advertiser_id_advertisers_id_fk" FOREIGN KEY ("advertiser_id") REFERENCES "public"."advertisers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_campaigns" ADD CONSTRAINT "ad_campaigns_product_id_ad_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."ad_products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaigns_status_idx" ON "ad_campaigns" USING btree ("status","starts_at","ends_at");--> statement-breakpoint
CREATE INDEX "campaigns_advertiser_idx" ON "ad_campaigns" USING btree ("advertiser_id");
-- SEED das posições publicitárias (mapa estável — seções 19/21/25/26/31)
INSERT INTO "ad_slots" ("code", "name", "page_type", "description", "allowed_formats", "desktop_sizes", "tablet_sizes", "mobile_sizes") VALUES
('AD-HOME-01', 'Impacto Premium', 'home', 'Região superior da Home', '["banner"]', '["970x250","970x90","728x90"]', '["728x90"]', '["320x100","320x50"]'),
('AD-HOME-02', 'Destaque', 'home', 'Entre grandes blocos editoriais', '["banner"]', '["970x90","728x90"]', '["728x90"]', '["320x100","320x50"]'),
('AD-HOME-03', 'Impacto Lateral', 'home', 'Sidebar da Home (desktop)', '["banner","sidebar"]', '["300x600","300x250"]', '["300x250"]', '["300x250"]'),
('AD-HOME-04', 'Conexão Destaque', 'home', 'Card nativo no feed — sempre identificado', '["native"]', NULL, NULL, NULL),
('AD-HOME-05', 'TV / Destaque', 'home', 'Próximo ao Conexão TV', '["banner"]', '["970x90","728x90"]', '["728x90"]', '["320x100"]'),
('AD-ARTICLE-01', 'In-article 1', 'article', 'Após início adequado do conteúdo', '["banner"]', '["336x280","300x250"]', '["300x250"]', '["300x250"]'),
('AD-ARTICLE-02', 'In-article 2', 'article', 'Meio da matéria', '["banner"]', '["336x280","300x250"]', '["300x250"]', '["300x250"]'),
('AD-ARTICLE-03', 'In-article 3', 'article', 'Matérias longas', '["banner"]', '["336x280","300x250"]', '["300x250"]', '["300x250"]'),
('AD-ARTICLE-04', 'In-article 4', 'article', 'Final / relacionadas', '["banner"]', '["336x280","300x250"]', '["300x250"]', '["300x250"]'),
('AD-CATEGORY-01', 'Topo de editoria', 'category', 'Topo da página de editoria', '["banner"]', '["970x90","728x90"]', '["728x90"]', '["320x100"]'),
('AD-CATEGORY-02', 'Feed de editoria', 'category', 'Entre os cards do feed', '["banner","native"]', '["336x280","300x250"]', '["300x250"]', '["300x250"]'),
('AD-CATEGORY-03', 'Sidebar de editoria', 'category', 'Sidebar', '["banner","sidebar"]', '["300x600","300x250"]', '["300x250"]', '["300x250"]'),
('AD-CITY-01', 'Topo da cidade', 'city', 'Topo da página da cidade', '["banner"]', '["970x90","728x90"]', '["728x90"]', '["320x100"]'),
('AD-CITY-02', 'Feed da cidade', 'city', 'Entre os cards da cidade', '["banner","native"]', '["336x280","300x250"]', '["300x250"]', '["300x250"]'),
('AD-CITY-03', 'Sidebar da cidade', 'city', 'Sidebar', '["banner","sidebar"]', '["300x600","300x250"]', '["300x250"]', '["300x250"]'),
('AD-NEWSLETTER-01', 'Newsletter topo', 'newsletter', 'Topo do e-mail', '["banner"]', '["728x90"]', NULL, NULL),
('AD-NEWSLETTER-02', 'Newsletter rodapé', 'newsletter', 'Rodapé do e-mail', '["banner"]', '["728x90"]', NULL, NULL)
ON CONFLICT ("code") DO NOTHING;

-- SEED dos produtos comerciais (seção 7) — preços no admin, nunca no frontend
INSERT INTO "ad_products" ("name", "slug", "description", "included_slots") VALUES
('Impacto Premium', 'impacto-premium', 'Topo da Home com exclusividade por período', '["AD-HOME-01"]'),
('Destaque', 'destaque', 'Banner entre grandes blocos editoriais', '["AD-HOME-02","AD-CATEGORY-01","AD-CITY-01"]'),
('Display', 'display', 'Banners de conteúdo e sidebar', '["AD-HOME-03","AD-ARTICLE-01","AD-CATEGORY-03","AD-CITY-03"]'),
('Impacto Lateral', 'impacto-lateral', 'Sidebar de alto impacto (desktop)', '["AD-HOME-03"]'),
('Conexão Destaque', 'conexao-destaque', 'Card nativo integrado ao feed, identificado como publicidade', '["AD-HOME-04","AD-CATEGORY-02","AD-CITY-02"]'),
('Patrocínio de Editoria', 'patrocinio-editoria', 'Oferecimento em editoria específica', NULL),
('Patrocínio de Cidade', 'patrocinio-cidade', 'Oferecimento em cidade específica', NULL),
('Conexão TV', 'conexao-tv', 'Patrocínio de programa, pré-roll e banner do player', NULL),
('Conexão Serviço', 'conexao-servico', 'Publicidade contextual em serviços', NULL),
('Conexão 360', 'conexao-360', 'Pacote completo: Home + Cidade + Categoria + Native + Newsletter + TV', '["AD-HOME-01","AD-HOME-04","AD-CATEGORY-01","AD-CITY-01","AD-NEWSLETTER-01"]')
ON CONFLICT ("slug") DO NOTHING;
