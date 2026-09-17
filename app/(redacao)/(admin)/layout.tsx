import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Briefcase,
  Inbox,
  Sparkles,
  CalendarDays,
  ChartColumn,
  ClipboardList,
  FolderOpen,
  Image,
  LayoutDashboard,
  MapPin,
  Megaphone,
  MonitorPlay,
  Newspaper,
  PlusCircle,
  Radar,
  Settings,
  Shapes,
  Smartphone,
  UserCog,
  Users,
} from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { getCsrfToken } from "@/lib/auth/csrf";
import { STAFF_ROLES } from "@/lib/auth/permissions";

/**
 * Layout administrativo da Redação Conexão — sidebar com os módulos
 * da seção 33 e guarda de sessão (redireciona para o login).
 */

const MAIN_NAV = [
  { label: "Dashboard", href: "/redacao", icon: LayoutDashboard },
  { label: "Notícias", href: "/redacao/noticias", icon: Newspaper },
  { label: "Nova notícia", href: "/redacao/noticias/nova", icon: PlusCircle },
  { label: "Notícias AI", href: "/redacao/noticias-ai", icon: Sparkles },
  { label: "Radar", href: "/redacao/radar", icon: Radar },
  { label: "Fila Editorial", href: "/redacao/fila", icon: Inbox },
  { label: "Autores", href: "/redacao/autores", icon: Users },
  { label: "Categorias", href: "/redacao/categorias", icon: FolderOpen },
  { label: "Cidades", href: "/redacao/cidades", icon: MapPin },
  { label: "Mídia", href: "/redacao/midia", icon: Image },
];

const UPCOMING_NAV = [
  { label: "Pautas", href: "/redacao/pautas", icon: ClipboardList, fase: "8+" },
  { label: "Agenda", href: "/redacao/agenda", icon: CalendarDays, fase: "11" },
  { label: "Serviços", href: "/redacao/servicos", icon: Shapes, fase: "11" },
  { label: "Empregos", href: "/redacao/empregos", icon: Briefcase, fase: "11" },
  { label: "Vídeos", href: "/redacao/videos", icon: MonitorPlay, fase: "12" },
  { label: "Web Stories", href: "/redacao/webstories", icon: Smartphone, fase: "12" },
  { label: "Publicidade", href: "/redacao/publicidade", icon: Megaphone, fase: "14" },
  { label: "Usuários", href: "/redacao/usuarios", icon: UserCog, fase: "10" },
  { label: "Analytics", href: "/redacao/analytics", icon: ChartColumn, fase: "15" },
  { label: "Configurações", href: "/redacao/configuracoes", icon: Settings, fase: "8+" },
];

export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await getSession();
  if (!session) redirect("/redacao/login");
  if (!STAFF_ROLES.includes(session.role)) redirect("/");

  const csrf = await getCsrfToken();

  return (
    <div className="flex min-h-screen bg-surface">
      {/* Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-background lg:flex">
        <div className="border-b border-line px-5 py-4">
          <p className="font-editorial text-sm font-bold text-ink">
            REDAÇÃO <span className="text-primary">CONEXÃO</span>
          </p>
        </div>
        <nav aria-label="Menu da Redação" className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="space-y-0.5">
            {MAIN_NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold text-ink-soft transition-colors hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <item.icon className="size-4" aria-hidden />
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-6 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-ink-faint">
            Em preparação
          </p>
          <ul className="mt-1 space-y-0.5">
            {UPCOMING_NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink-faint transition-colors hover:bg-surface hover:text-ink-soft"
                >
                  <item.icon className="size-4" aria-hidden />
                  {item.label}
                  <span className="ml-auto text-[9px] font-bold text-ink-faint">
                    F{item.fase}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="border-t border-line px-5 py-4">
          <p className="truncate text-xs font-bold text-ink">{session.name}</p>
          <p className="text-[10px] uppercase tracking-wide text-ink-faint">{session.role}</p>
          <form method="post" action="/api/v1/admin/auth/logout" className="mt-2">
            {csrf && <input type="hidden" name="_csrf" value={csrf} />}
            <button
              type="submit"
              className="text-xs font-semibold text-danger hover:underline"
            >
              Sair da Redação
            </button>
          </form>
          <Link
            href="/"
            className="mt-2 block text-xs font-semibold text-primary-dark hover:underline"
          >
            ← Ver o portal
          </Link>
        </div>
      </aside>

      {/* Mobile top nav */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 overflow-x-auto border-b border-line bg-background px-4 py-2 lg:hidden">
          <Link href="/redacao" className="shrink-0 font-editorial text-xs font-bold text-ink">
            REDAÇÃO <span className="text-primary">CONEXÃO</span>
          </Link>
          {[...MAIN_NAV, ...UPCOMING_NAV].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="shrink-0 rounded-full bg-surface px-3 py-1 text-[11px] font-semibold text-ink-soft hover:bg-surface-strong"
            >
              {item.label}
            </Link>
          ))}
          <form method="post" action="/api/v1/admin/auth/logout" className="ml-auto shrink-0">
            {csrf && <input type="hidden" name="_csrf" value={csrf} />}
            <button type="submit" className="text-[11px] font-semibold text-danger">
              Sair
            </button>
          </form>
        </div>
        <main className="flex-1 px-4 py-6 md:px-8">{children}</main>
      </div>
    </div>
  );
}
