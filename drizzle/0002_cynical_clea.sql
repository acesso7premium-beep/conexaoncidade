ALTER TABLE "articles" ADD COLUMN "original_published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "articles" ADD COLUMN "gallery_images" jsonb;--> statement-breakpoint
CREATE INDEX "articles_author_idx" ON "articles" USING btree ("author_id");
-- Coordenadas geográficas das cidades de cobertura (dados factuais dos
-- municípios — usadas pelo WeatherProvider Open-Meteo).
UPDATE "cities" SET latitude = '-23.6105', longitude = '-46.9192' WHERE slug = 'cotia' AND latitude IS NULL;
UPDATE "cities" SET latitude = '-23.5325', longitude = '-46.9345' WHERE slug = 'itapevi' AND latitude IS NULL;
UPDATE "cities" SET latitude = '-23.6194', longitude = '-46.9967' WHERE slug = 'vargem-grande-paulista' AND latitude IS NULL;
UPDATE "cities" SET latitude = '-23.5292', longitude = '-47.1351' WHERE slug = 'sao-roque' AND latitude IS NULL;
UPDATE "cities" SET latitude = '-23.6567', longitude = '-47.2225' WHERE slug = 'ibiuna' AND latitude IS NULL;
UPDATE "cities" SET latitude = '-23.6494', longitude = '-46.8531' WHERE slug = 'embu-das-artes' AND latitude IS NULL;
UPDATE "cities" SET latitude = '-23.7178', longitude = '-46.8500' WHERE slug = 'itapecerica-da-serra' AND latitude IS NULL;
UPDATE "cities" SET latitude = '-23.5327', longitude = '-46.7925' WHERE slug = 'osasco' AND latitude IS NULL;
UPDATE "cities" SET latitude = '-23.5111', longitude = '-46.8761' WHERE slug = 'barueri' AND latitude IS NULL;
UPDATE "cities" SET latitude = '-23.5228', longitude = '-46.8358' WHERE slug = 'carapicuiba' AND latitude IS NULL;
