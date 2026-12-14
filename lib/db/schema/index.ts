/**
 * Schema do PostgreSQL — inventário completo em docs/DATABASE.md.
 * 42 tabelas (seção 51 do prompt mestre) + correções e slides de stories.
 * As relations() habilitam db.query.* com joins tipados.
 */

export * from "@/lib/db/schema/taxonomy";
export * from "@/lib/db/schema/editorial";
export * from "@/lib/db/schema/media";
export * from "@/lib/db/schema/community";
export * from "@/lib/db/schema/business";
export * from "@/lib/db/schema/relations";
export * from "@/lib/db/schema/distribution";
export * from "@/lib/db/schema/network";
export * from "@/lib/db/schema/journalistic";
export * from "@/lib/db/schema/assets";
export * from "@/lib/db/schema/monetization";
export * from "@/lib/db/schema/franchising";
export * from "./indexnow";
export * from "./comercial";
