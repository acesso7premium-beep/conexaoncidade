import { TopBar } from "@/components/layout/top-bar";
import { MainHeader } from "@/components/layout/main-header";
import { EditorialNav } from "@/components/layout/editorial-nav";

/** Cabeçalho completo — 4 camadas conforme seção 4 do prompt mestre. */
export function Header() {
  return (
    <header>
      <TopBar />
      <MainHeader />
      <EditorialNav />
    </header>
  );
}
