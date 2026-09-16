import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-4 text-center">
      <p className="font-editorial text-6xl font-bold text-primary md:text-8xl">404</p>
      <h1 className="font-editorial text-2xl font-bold text-ink md:text-3xl">
        Página não encontrada
      </h1>
      <p className="text-sm leading-relaxed text-ink-soft">
        O conteúdo pode ter mudado de endereço durante a renovação do portal.
        Use a busca ou volte para a página inicial.
      </p>
      <Link
        href="/"
        className="mt-2 rounded-lg bg-primary px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Voltar para a página inicial
      </Link>
    </div>
  );
}
