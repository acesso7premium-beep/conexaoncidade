#!/bin/bash
# Teste end-to-end de deploy em produção (NÃO commitar credenciais):
# cria artigo temporário → publica → verifica página → remove exatamente o teste.
set -e
cd /opt/conexao/projetos/portal-novo
COOKIE=$(grep -oP "conexao_session\t\K[^\t]+" /tmp/prod-cookies.txt | head -1)
export AUTH_SECRET=$(grep -oP "^AUTH_SECRET=\K.*" .env.production | tr -d "\"'")
export SESSION="$COOKIE"
CSRF=$(node -e 'const c=require("crypto");console.log(c.createHmac("sha256",process.env.AUTH_SECRET).update("csrf:"+process.env.SESSION).digest("base64url"))')
BASE="https://portal.conexaonacidade.com.br"
H=(-H "Origin: $BASE" -H "Referer: $BASE/redacao/noticias/nova" -b /tmp/prod-cookies.txt)
TS=$(date +%s)

node -e '
require("dotenv").config({path:"./.env.production",quiet:true});
const postgres=require("postgres");const sql=postgres(process.env.DATABASE_URL,{max:1});
(async()=>{const c=await sql`select id from categories limit 1`;const ci=await sql`select id from cities limit 1`;console.log(JSON.stringify({cat:c[0].id,city:ci[0].id}));await sql.end()})()' > /tmp/ids.json
CAT_ID=$(node -e 'console.log(require("/tmp/ids.json").cat)')
CITY_ID=$(node -e 'console.log(require("/tmp/ids.json").city)')
echo "cat=$CAT_ID city=$CITY_ID"

TITLE="Teste temporario de deploy $TS - remocao automatica"
SLUG="teste-temp-deploy-$TS"
SUMMARY=$'Ponto um\nPonto dois\nPonto tres'
LOC=$(curl -s -o /dev/null -w "%{redirect_url}" "${H[@]}" \
  --data-urlencode "_csrf=$CSRF" \
  --data-urlencode "title=$TITLE" \
  --data-urlencode "slug=$SLUG" \
  --data-urlencode "chapeu=Deploy" \
  --data-urlencode "content=<p><strong>Materia temporaria de verificacao de deploy.</strong> Sera removida em seguida.</p><ul><li>Item 1</li><li>Item 2</li></ul>" \
  --data-urlencode "summary_points=$SUMMARY" \
  --data-urlencode "category_id=$CAT_ID" \
  --data-urlencode "city_id=$CITY_ID" \
  "$BASE/api/v1/admin/articles")
echo "create -> $LOC"
ID=$(echo "$LOC" | grep -oP "[0-9a-f-]{36}")
echo "article_id=$ID"
for ACAO in enviar_revisao aprovar publicar; do
  R=$(curl -s -o /dev/null -w "%{http_code}" "${H[@]}" --data-urlencode "_csrf=$CSRF" --data-urlencode "acao=$ACAO" "$BASE/api/v1/admin/articles/$ID/transition")
  echo "transition $ACAO -> $R"
done
echo "public page -> $(curl -s -o /dev/null -w "%{http_code}" "$BASE/noticia/$SLUG")"

echo "--- remoção exata do teste ---"
ARTICLE_ID="$ID" node -e '
require("dotenv").config({path:"./.env.production",quiet:true});
const postgres=require("postgres");const sql=postgres(process.env.DATABASE_URL,{max:1});
(async()=>{
  await sql`delete from article_versions where article_id = ${process.env.ARTICLE_ID}`;
  const d=await sql`delete from articles where id = ${process.env.ARTICLE_ID} and title like ${"Teste temporario de deploy %"}`;
  console.log("deleted articles:", d.count);
  await sql.end();
})()'
echo "page apos remocao -> $(curl -s -o /dev/null -w "%{http_code}" "$BASE/noticia/$SLUG")"
