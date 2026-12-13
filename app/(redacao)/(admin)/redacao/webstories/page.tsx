import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { webstories } from "@/lib/db/schema/media";
import { getCsrfToken } from "@/lib/auth/csrf";
import { JobActions } from "@/components/admin/distribution-controls";

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<string, string> = {
  rascunho: "Rascunho",
  revisao: "Revisão",
  publicada: "Publicada",
};

/** WEB STORIES (seções 13/65) — lista real, links e regeneração. */
export default async function WebStoriesAdminPage() {
  const db = getDb();
  if (!db) return <p>Banco indisponível.</p>;

  const csrf = (await getCsrfToken()) ?? "";
  const stories = await db.query.webstories.findMany({
    with: { article: true },
    orderBy: [desc(webstories.createdAt)],
    limit: 100,
  });

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="font-editorial text-2xl font-bold text-ink">Web Stories</h1>
        <p className="text-sm text-ink-soft">
          Histórias derivadas das matérias — geradas automaticamente quando a notícia tem
          <code className="mx-1 rounded bg-surface-strong px-1">generateWebStory</code>
          ativo.
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-line bg-background">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-xs uppercase tracking-wide text-ink-faint">
              <th className="px-4 py-3">Título</th>
              <th className="px-4 py-3">Matéria</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Publicada em</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {stories.map((story) => (
              <tr key={story.id} className="border-b border-line/60">
                <td className="max-w-72 px-4 py-3">
                  <Link
                    href={`/webstories/${story.slug}`}
                    target="_blank"
                    className="line-clamp-2 font-semibold text-ink hover:underline"
                  >
                    {story.title}
                  </Link>
                  <p className="text-xs text-ink-faint">/webstories/{story.slug}</p>
                </td>
                <td className="px-4 py-3">
                  {story.article && (
                    <Link
                      href={`/redacao/noticias/${story.article.id}`}
                      className="text-xs font-semibold text-ink-soft hover:underline"
                    >
                      {story.article.title.slice(0, 60)}…
                    </Link>
                  )}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={
                      story.status === "publicada"
                        ? "text-xs font-bold text-success"
                        : "text-xs font-semibold text-warning"
                    }
                  >
                    {STATUS_LABELS[story.status] ?? story.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-ink-soft">
                  {story.publishedAt
                    ? new Date(story.publishedAt).toLocaleString("pt-BR")
                    : "—"}
                </td>
                <td className="px-4 py-3">
                  {story.articleId && story.article && (
                    <JobActions
                      jobId=""
                      articleId={story.articleId}
                      channel="webstory"
                      status="publicado"
                      csrf={csrf}
                    />
                  )}
                </td>
              </tr>
            ))}
            {stories.length === 0 && (
              <tr>
                <td colSpan={5} className="py-10 text-center text-ink-faint">
                  Nenhuma Web Story gerada ainda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
