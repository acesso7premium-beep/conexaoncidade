#!/usr/bin/env bash
# PRT 020 B02 — LOCK GLOBAL DE RELEASE (todos os agentes respeitam este mecanismo).
# Aquisição atômica via mkdir (POSIX, sem dependências); dono + heartbeat;
# recuperação de lock órfão SOMENTE com prova de inatividade (idade > TTL).
#
# Uso:
#   release-lock.sh acquire [owner] [ttl_s]   -> 0 ok | 2 já é nosso | 3 timeout | 4 outro dono
#   release-lock.sh release [owner]           -> 0 ok | 4 lock alheio (NUNCA libera)
#   release-lock.sh status                    -> imprime dono/idade | 1 sem lock
#
# Integrado ao deploy-portal-safe.sh (adquire antes do build, libera no fim;
# trap garante liberação em falha). Dois deploys concorrentes: o segundo
# recusa ou aguarda, nunca trocam .next ao mesmo tempo.
set -uo pipefail

APP="${RELEASE_APP:-/opt/athuss/projetos/conexao-portal}"
LOCK_DIR="$APP/.release-lock.d"
META="$LOCK_DIR/meta.json"
TTL_DEFAULT=1800
POLL=5

log() { echo "[release-lock $(date '+%H:%M:%S')] $*" >&2; }

is_stale() {
  # prova de inatividade: idade do ÚLTIMO HEARTBEAT > TTL (dono ativo renova)
  [ -f "$META" ] || return 1
  local born now age ttl
  born=$(sed -n 's/.*"heartbeat": *\([0-9]*\).*/\1/p' "$META" 2>/dev/null)
  [ -n "$born" ] || return 1
  now=$(date +%s)
  age=$((now - born))
  ttl=$(sed -n 's/.*"ttl": *\([0-9]*\).*/\1/p' "$META" 2>/dev/null)
  [ -n "$ttl" ] && [ "$age" -gt "$ttl" ]
}

cmd="${1:-status}"
owner="${2:-$(hostname)}"
ttl="${3:-$TTL_DEFAULT}"

case "$cmd" in
  acquire)
    deadline=$(( $(date +%s) + (ttl > 60 ? ttl : 60) ))
    while :; do
      if mkdir "$LOCK_DIR" 2>/dev/null; then
        printf '{"owner":"%s","born":%s,"ttl":%s,"heartbeat":%s}\n' \
          "$owner" "$(date +%s)" "$ttl" "$(date +%s)" > "$META"
        log "adquirido por $owner (ttl ${ttl}s)"
        exit 0
      fi
      if is_stale; then
        old_owner=$(sed -n 's/.*"owner":"\([^"]*\)".*/\1/p' "$META" 2>/dev/null)
        log "lock órfão de '$old_owner' (idade > ttl) — recuperando com prova registrada"
        rm -rf "$LOCK_DIR"
        continue
      fi
      if [ "$(sed -n 's/.*"owner":"\([^"]*\)".*/\1/p' "$META" 2>/dev/null)" = "$owner" ]; then
        log "lock já pertence a $owner"
        exit 2
      fi
      if [ "$(date +%s)" -ge "$deadline" ]; then
        log "timeout: lock em uso por '$(sed -n 's/.*"owner":"\([^"]*\)".*/\1/p' "$META" 2>/dev/null)'"
        exit 3
      fi
      sleep "$POLL"
    done
    ;;
  release)
    if [ ! -d "$LOCK_DIR" ]; then
      log "nenhum lock ativo"
      exit 0
    fi
    if [ "$(sed -n 's/.*"owner":"\([^"]*\)".*/\1/p' "$META" 2>/dev/null)" = "$owner" ]; then
      rm -rf "$LOCK_DIR"
      log "liberado por $owner"
      exit 0
    fi
    log "RECUSA: lock pertence a '$(sed -n 's/.*"owner":"\([^"]*\)".*/\1/p' "$META" 2>/dev/null)' — nunca liberar lock alheio"
    exit 4
    ;;
  status)
    if [ -d "$LOCK_DIR" ] && [ -f "$META" ]; then
      sed -n 's/.*"owner":"\([^"]*\)".*/\1/p; s/.*"heartbeat": *\([0-9]*\).*/  heartbeat: \1/p' "$META" 2>/dev/null | tr '\n' ' '
      echo
      exit 0
    fi
    echo "sem lock"
    exit 1
    ;;
  heartbeat)
    # renova a posse (dono ativo durante builds longos); só o dono renova
    if [ -f "$META" ] && [ "$(sed -n 's/.*"owner":"\([^"]*\)".*/\1/p' "$META" 2>/dev/null)" = "$owner" ]; then
      printf '{"owner":"%s","born":%s,"ttl":%s,"heartbeat":%s}\n' \
        "$owner" "$(sed -n 's/.*"born": *\([0-9]*\).*/\1/p' "$META" 2>/dev/null)" \
        "$(sed -n 's/.*"ttl": *\([0-9]*\).*/\1/p' "$META" 2>/dev/null)" "$(date +%s)" > "$META"
      exit 0
    fi
    exit 4
    ;;
  *)
    log "uso: release-lock.sh <acquire|release|status|heartbeat> [owner] [ttl_s]"
    exit 64
    ;;
esac
