/**
 * PRT 011 FASE C — IndexNow — arquivo de chave na raiz do domínio.
 * O protocolo exige `https://<host>/<chave>.txt` com o texto da chave.
 * Esta rota responde SOMENTE ao arquivo cuja chave é INDEXNOW_KEY
 * (definida no ambiente; qualquer outro nome .txt = 404 honesto).
 * A chave em si nunca é registrada em logs nem exposta neste código.
 */
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> }
) {
  const { file } = await params;
  const key = process.env.INDEXNOW_KEY;
  if (!key || file !== `${key}.txt`) {
    return new Response("não encontrado", { status: 404 });
  }
  return new Response(key, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
