import { redirect } from "next/navigation";

/** Publicidade é gerida no Conexão Ads (menu unificado). */
export default function PublicidadePage() {
  redirect("/redacao/ads");
}
