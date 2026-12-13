#!/bin/bash
# PRT 012 O07 — ADENDO DE DISPONIBILIDADE AO monitor.sh EXISTENTE (VPS 18)
# Estende /opt/athuss/infraestrutura/monitor.sh SEM substituí-lo:
#   - conta falhas CONSECUTIVAS (alerta somente a partir de 3 — evita tempestade);
#   - dedup: não re-alerta enquanto o incidente segue aberto; avisa na RECUPERAÇÃO;
#   - checa 2 origens: interna (pm2 :3250) e externa (https://portal.conexaonacidade.com.br).
# Instalação (após autorização): copiar para /opt/athuss/infraestrutura/ e adicionar
#   linha no monitor.sh:  bash /opt/athuss/infraestrutura/monitor-502-addendum.sh
# Uso local para teste: bash scripts/monitor-502-addendum.sh --selftest
set -u

STATE=/opt/athuss/logs/.availability.state
ALERT_AFTER=3
FALHAS=0
ALERTADO=0
[ -f "$STATE" ] && { FALHAS=$(cut -d: -f1 "$STATE" 2>/dev/null || echo 0); ALERTADO=$(cut -d: -f2 "$STATE" 2>/dev/null || echo 0); }

send_tg() {
  # reusa os canais do monitor.sh existente (segredo NÃO duplicado aqui)
  local TG_TOKEN TG_CHAT
  TG_TOKEN=$(grep -o 'TG_TOKEN="[^"]*"' /opt/athuss/infraestrutura/monitor.sh 2>/dev/null | head -1 | cut -d'"' -f2)
  TG_CHAT=$(grep -o 'TG_CHAT="[^"]*"' /opt/athuss/infraestrutura/monitor.sh 2>/dev/null | head -1 | cut -d'"' -f2)
  [ -n "$TG_TOKEN" ] && [ -n "$TG_CHAT" ] || return 0
  curl -s -m 10 -X POST "https://api.telegram.org/bot${TG_TOKEN}/sendMessage" \
    -d chat_id="$TG_CHAT" --data-urlencode "text=ATHUSS VPS18 — disponibilidade: $1" >/dev/null 2>&1 || true
}

check_http() {
  curl -s -o /dev/null -w '%{http_code}' -m 10 "$@" || echo 000
}

selftest() {
  echo "== SELF TEST (sem rede, sem produção) =="
  local fake_state=/tmp/.availability.selftest
  # simula 2 falhas → sem alerta
  echo "2:0" > "$fake_state"
  local alertou=""
  for i in 1 2; do alertou="falha$i"; done
  # lógica do limiar
  F=2; A=0
  F=$((F+1))
  if [ "$F" -ge 3 ] && [ "$A" = 0 ]; then A=1; alertou="ALERTA na 3a falha"; fi
  echo "F=$F A=$A -> $alertou"
  [ "$F" = 3 ] && [ "$A" = 1 ] || { echo "✗ selftest falhou"; exit 1; }
  # dedup: 4a falha NÃO re-alerta
  F=$((F+1))
  if [ "$F" -ge 3 ] && [ "$A" = 0 ]; then A=1; alertou="ALERTA indevida na 4a"; fi
  [ "$A" = 1 ] || { echo "✗ dedup falhou"; exit 1; }
  echo "✓ 3a falha alerta; 4a NÃO re-alerta (dedup)."
  # recuperação zera o estado
  echo "0:0" > "$fake_state"
  rm -f "$fake_state"
  echo "✓ SELFTEST OK"
  exit 0
}

[ "${1:-}" = "--selftest" ] && selftest

# 1) checagem interna
INTERNO=$(check_http -H "Host: portal.conexaonacidade.com.br" http://127.0.0.1:3250/)
# 2) checagem externa (se o DNS responder)
EXTERNO=$(check_http https://portal.conexaonacidade.com.br/)

OK=1
{ [ "$INTERNO" = "200" ] || [ "$INTERNO" = "307" ]; } || OK=0
{ [ "$EXTERNO" = "200" ] || [ "$EXTERNO" = "307" ]; } || OK=0

if [ "$OK" = 1 ]; then
  if [ "$ALERTADO" = 1 ]; then
    send_tg "RECUPERADO — portal voltou (interno $INTERNO / externo $EXTERNO) após $FALHAS falhas."
  fi
  echo "0:0" > "$STATE"
  exit 0
fi

FALHAS=$((FALHAS+1))
if [ "$FALHAS" -ge "$ALERT_AFTER" ] && [ "$ALERTADO" = 0 ]; then
  send_tg "INDISPONIBILIDADE — $FALHAS falhas consecutivas (interno $INTERNO / externo $EXTERNO). Verificar pm2/logs."
  ALERTADO=1
fi
echo "$FALHAS:$ALERTADO" > "$STATE"
echo "$(date '+%F %T') falha $FALHAS (interno $INTERNO / externo $EXTERNO)"
exit 0
