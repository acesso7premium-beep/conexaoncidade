#!/usr/bin/env bash
# PRT 012 FASE V — DEPLOY SEGURO DO PORTAL (blue-green-lite com hardlinks)
# Nunca constrói sobre a versão ativa: copia o código por hardlink para
# /tmp, faz o build isolado e só então troca o .next (com .next.prev para
# rollback assistido). O processo ativo continua servindo o .next antigo
# durante todo o build — indisponibilidade evitada.
# PRT 020 B02/B03: LOCK GLOBAL DE RELEASE (release-lock.sh, heartbeat em
# background) + PREFLIGHT (espaço, APP, node_modules, VERSION baseline).
set -euo pipefail

APP=/opt/athuss/projetos/conexao-portal
BUILD_DIR=/tmp/build-portal-safe
STAMP=$(date +%Y%m%d_%H%M%S)
LOG=/opt/athuss/logs/deploy-portal-$STAMP.log
LOCK_OWNER="deploy-$STAMP"
LOCK_TTL=600
HEARTBEAT_PID=""

log() { echo "[$(date '+%H:%M:%S')] $*" | tee -a "$LOG"; }

cleanup_lock() {
  [ -n "$HEARTBEAT_PID" ] && kill "$HEARTBEAT_PID" 2>/dev/null || true
  "$APP/scripts/release-lock.sh" release "$LOCK_OWNER" >>"$LOG" 2>&1 || true
}
trap cleanup_lock EXIT

log "== DEPLOY SEGURO $STAMP =="

log "0.1/8 LOCK GLOBAL DE RELEASE (B02)"
if ! "$APP/scripts/release-lock.sh" acquire "$LOCK_OWNER" "$LOCK_TTL" >>"$LOG" 2>&1; then
  log "ERRO: release lock não adquirido (outro deploy em andamento?) — abortando"
  exit 1
fi
( while true; do "$APP/scripts/release-lock.sh" heartbeat "$LOCK_OWNER" >>"$LOG" 2>&1 || exit 0; sleep $((LOCK_TTL / 3)); done ) &
HEARTBEAT_PID=$!

log "0.2/8 PREFLIGHT (B03): espaço, APP, node_modules, VERSION baseline"
AVAIL_KB=$(df -Pk "$APP" 2>/dev/null | awk 'NR==2 {print $4}')
[ -n "$AVAIL_KB" ] && [ "$AVAIL_KB" -ge 5242880 ] || { log "ERRO: espaço insuficiente (<5GB) — abortando"; exit 1; }
[ -d "$APP" ] && [ -w "$APP" ] || { log "ERRO: APP ausente/sem escrita — abortando"; exit 1; }
[ -d "$APP/node_modules" ] || { log "ERRO: node_modules ausente — abortando"; exit 1; }
[ -x "$APP/scripts/release-lock.sh" ] || { log "ERRO: release-lock.sh ausente — abortando"; exit 1; }
VERSION_BASELINE=$(cat "$APP/VERSION.txt" 2>/dev/null || echo "(ausente)")
echo "$VERSION_BASELINE" > "$BUILD_DIR.version.baseline" 2>/dev/null || true
log "preflight OK — VERSION baseline: $VERSION_BASELINE"

log "1/8 limpeza do diretório de build anterior"
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR"

log "2/8 cópia por hardlink (sem espaço extra, sem symlinks de node_modules)"
rsync -a --link-dest="$APP" --exclude '.next' --exclude 'node_modules' "$APP"/ "$BUILD_DIR"/ >/dev/null 2>&1 || \
  cp -al "$APP"/. "$BUILD_DIR"/. 2>/dev/null || { log "ERRO: cópia falhou"; exit 1; }
# remove .next da cópia (se veio) e hardlinka node_modules
rm -rf "$BUILD_DIR/.next"
cp -al "$APP/node_modules" "$BUILD_DIR/node_modules" 2>/dev/null || ln -s "$APP/node_modules" "$BUILD_DIR/node_modules"

# A05/PRT 013 — QUEBRA DE HARDLINK para arquivos que o build pode
# reescrever in-place (ex.: next-env.d.ts): hardlink compartilharia o
# inode com a produção e um write no build alteraria o arquivo ativo.
for f in next-env.d.ts next.config.ts tsconfig.json; do
  if [ -f "$BUILD_DIR/$f" ] && [ "$(stat -c %i "$BUILD_DIR/$f" 2>/dev/null)" = "$(stat -c %i "$APP/$f" 2>/dev/null)" ]; then
    rm -f "$BUILD_DIR/$f" && cp -a "$APP/$f" "$BUILD_DIR/$f"
    log "hardlink quebrado com segurança: $f"
  fi
done

log "2.1/8 propriedade do diretório de build para o usuário de build"
chown -R athus:athus "$BUILD_DIR"

log "3/8 backup do .next ativo (.next.prev)"
[ -d "$APP/.next" ] && rm -rf "$APP/.next.prev" && cp -al "$APP/.next" "$APP/.next.prev"

log "4/8 build isolado (a versão ativa continua servindo)"
cd "$BUILD_DIR"
if sudo -u athus bash -c "source $APP/.env.production 2>/dev/null; npx next build" >>"$LOG" 2>&1; then
  log "5/8 build OK"
else
  log "ERRO: build falhou — versão ativa INTOCADA (rollback automático)"
  rm -rf "$BUILD_DIR"
  exit 1
fi

log "6/8 troca controlada do .next"
mv "$APP/.next" "$APP/.next.prev.$(date +%H%M%S)" 2>/dev/null || rm -rf "$APP/.next"
mv "$BUILD_DIR/.next" "$APP/.next"

log "7/8 restart + smoke"
sudo pm2 restart portal-conexao >/dev/null 2>&1
sleep 12
SMOKE=0
for u in / /tv /campanhas /sitemap.xml /sitemap-municipios.xml /llms.txt; do
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:3250$u")
  echo "smoke $u: $code" >>"$LOG"
  [ "$code" = "200" ] && SMOKE=$((SMOKE+1))
done
echo "SMOKE: $SMOKE/6" | tee -a "$LOG"

log "8/8 conclusão — VERSION"
# P18-A03 — formato canônico estrito: portal-deploy-<AAAAMMDD_HHMMSS>.
# Parser aceita apenas o padrão reconhecido; valores ambíguos/inválidos são
# normalizados (registrados no log), nunca propagados.
VERSION_NOVO="portal-deploy-$STAMP"
if [[ "$VERSION_NOVO" =~ ^portal-deploy-[0-9]{8}_[0-9]{6}$ ]]; then
  echo "$VERSION_NOVO" | sudo tee "$APP/VERSION.txt" >/dev/null
  log "VERSION gravado: $VERSION_NOVO"
else
  log "ERRO: VERSION inválido gerado — mantendo o arquivo atual"
fi
cat "$APP/VERSION.txt" >>"$LOG"
log "== FIM =="
exit 0
