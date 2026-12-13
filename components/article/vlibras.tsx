import Script from "next/script";

/**
 * VLIBRAS (seção 17) — widget oficial do Governo Federal para Libras.
 * Posicionado à direita, ACIMA da âncora mobile de publicidade, para
 * nunca sobrepor texto, WhatsApp, anúncios ou o menu mobile.
 */
export function Vlibras() {
  return (
    <>
      <div
        role="complementary"
        aria-label="Intérprete de Libras (VLibras)"
        className="vlibras-root fixed right-3 bottom-[calc(8.5rem+env(safe-area-inset-bottom))] z-40 lg:bottom-6"
      >
        {/* Atributos custom do widget oficial do Gov.br */}
        <div {...{ vw: "true" }} className="enabled">
          <div {...{ "vw-access-button": "true" }} className="active" />
          <div {...{ "vw-plugin-wrapper": "true" }}>
            <div className="vw-plugin-top-wrapper" />
          </div>
        </div>
      </div>
      <Script
        src="https://cdn.jsdelivr.net/gh/spbgovbr-vlibras/vlibras-portal@v7.12.2/app/vlibras-plugin.js"
        strategy="afterInteractive"
      />
    </>
  );
}
