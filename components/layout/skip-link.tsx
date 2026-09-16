/** Link "pular para o conteúdo" — primeiro elemento focável (WCAG 2.4.1). */
export function SkipLink() {
  return (
    <a
      href="#conteudo"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
    >
      Pular para o conteúdo
    </a>
  );
}
