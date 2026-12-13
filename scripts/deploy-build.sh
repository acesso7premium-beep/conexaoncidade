#!/bin/bash
# PRT 012 O06 — BUILD SEGURO DE PRODUÇÃO (preflight + ownership pontual + verificação)
# Uso: bash scripts/deploy-build.sh [--selfcheck]
# Regras: nunca roda como root; só toca em .next; falha rápido com mensagem legível;
#         não altera o serviço em execução (o restart é etapa separada e autorizada).
set -u

cd "$(dirname "$0")/.." || exit 1
PROJ="$(pwd)"
MIN_FREE_KB=3000000   # 3 GB mínimos para build + artefatos
SELFCHECK="${1:-}"

fail() { echo "⛔ PREFLIGHT FALHOU: $1"; exit 1; }

# 1) usuário não-root
[ "$(id -u)" -eq 0 ] && fail "não execute como root — use o usuário de serviço (athus)."

# 2) espaço mínimo
fs="$(df -k --output=avail "$PROJ" | tail -1 | tr -d ' ')"
[ "$fs" -ge "$MIN_FREE_KB" ] || fail "espaço insuficiente (${fs}KB livres < ${MIN_FREE_KB}KB)."

# 3) escrita em .next — detecta EACCES ANTES do build (causa do incidente PRT 010)
mkdir -p "$PROJ/.next"
if ! touch "$PROJ/.next/.preflight-write" 2>/dev/null; then
  echo "⚠️  .next sem escrita (EACCES?) — corrigindo ownership PONTUAL para $(whoami)..."
  sudo chown -R "$(whoami):$(id -gn)" "$PROJ/.next" 2>/dev/null \
    || fail "não foi possível corrigir ownership de .next (sudo necessário)."
  touch "$PROJ/.next/.preflight-write" 2>/dev/null || fail ".next continua sem escrita após chown."
  echo "✓ ownership de .next corrigido (somente .next foi tocado)."
fi
rm -f "$PROJ/.next/.preflight-write"

# 4) selfcheck: reproduz EACCES em scratch (não toca no .next real)
if [ "$SELFCHECK" = "--selfcheck" ]; then
  SCRATCH="$(mktemp -d)"
  mkdir -p "$SCRATCH/.next"
  chmod 555 "$SCRATCH/.next"
  if touch "$SCRATCH/.next/.probe" 2>/dev/null; then
    echo "✗ SELFCHECK FALHOU: escrita inesperada em diretório 555."
    rm -rf "$SCRATCH"; exit 1
  else
    echo "✓ SELFCHECK OK: EACCES detectado corretamente (escrita bloqueada em 555)."
  fi
  chmod 755 "$SCRATCH/.next"; rm -rf "$SCRATCH"
  echo "✓ SELFCHECK CONCLUÍDO — nenhum artefato de produção tocado."
  exit 0
fi

# 5) build
echo "→ build em $PROJ (usuário $(whoami))..."
if ! npm run build; then
  fail "build retornou erro — release anterior preservada (nenhum restart executado)."
fi

# 6) verificação
BID="$(cat "$PROJ/.next/BUILD_ID" 2>/dev/null || echo "")"
[ -n "$BID" ] || fail "BUILD_ID ausente após build."
echo "✓ BUILD OK — BUILD_ID=$BID"
echo "→ Próximos passos (autorizados separadamente): pm2 restart + smoke + observação."
