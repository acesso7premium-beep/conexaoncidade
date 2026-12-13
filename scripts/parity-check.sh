#!/bin/bash
# PRT 012 ADENDO 002 — AD201 VERIFICAÇÃO DE PARIDADE Git × PRODUÇÃO
# Compara a árvore do ref com os arquivos instalados (VPS ou dir local p/ selftest).
# Classifica divergências: EXCLUSIVA_GIT / DIVERGENTE / DIRETA_PRODUCAO / AUSENTE.
# Não compara segredos, logs, caches ou dados dinâmicos (exclusões abaixo).
#
# Uso: bash scripts/parity-check.sh <ref> <modo> <alvo>
#   modo: ssh  → alvo = user@host:/path (ex.: athus@77.216.244.77:/opt/athuss/projetos/conexao-portal)
#   modo: dir  → alvo = diretório local (selftest)
set -u

REF="${1:-HEAD}"
MODE="${2:-dir}"
TARGET="${3:-/tmp/parity-selftest-target}"
EXCLUDE="^(node_modules/|\.next/|\.git/|public/uploads/|\.env|logs?/|tmp/|\.cache/)"

cd "$(dirname "$0")/.." || exit 1

declare -A GIT_HASH
while IFS=' ' read -r mode hash path; do
  GIT_HASH["$path"]="$hash"
done < <(git ls-tree -r "$REF" --full-tree | awk '{print $1, $3, $4}')

report() { echo "$1"; }
CLASSES=""
divergencias=0

for path in $(git ls-tree -r --name-only "$REF" --full-tree | grep -vE "$EXCLUDE"); do
  want="${GIT_HASH[$path]}"
  if [ "$MODE" = "ssh" ]; then
    got=$(ssh -o BatchMode=yes "${TARGET%%:*}" "md5sum '$path' 2>/dev/null | cut -d' ' -f1" 2>/dev/null)
  else
    got=$(md5sum "$TARGET/$path" 2>/dev/null | cut -d' ' -f1)
  fi
  # git armazena sha1; compara por md5 do blob local
  local_md5=$(git cat-file blob "$REF:$path" 2>/dev/null | md5sum | cut -d' ' -f1)
  if [ -z "$got" ]; then
    CLASSES="$CLASSES\nAUSENTE  $path"
    divergencias=$((divergencias+1))
  elif [ "$got" != "$local_md5" ]; then
    CLASSES="$CLASSES\nDIVERGENTE  $path (git:$local_md5 prod:$got)"
    divergencias=$((divergencias+1))
  fi
done

# Arquivos exclusivos de produção (só no modo dir)
if [ "$MODE" = "dir" ] && [ -d "$TARGET" ]; then
  while IFS= read -r f; do
    rel="${f#"$TARGET"/}"
    echo "$rel" | grep -qE "$EXCLUDE" && continue
    if [ -z "${GIT_HASH[$rel]:-}" ]; then
      CLASSES="$CLASSES\nDIRETA_PRODUCAO  $rel"
      divergencias=$((divergencias+1))
    fi
  done < <(find "$TARGET" -type f | grep -vE "$TARGET/(node_modules|\.next|public/uploads)(/|$)")
fi

echo "=== PARIDADE Git($REF) × $MODE:$TARGET ==="
if [ "$divergencias" = "0" ]; then
  echo "✓ PARIDADE TOTAL — nenhuma divergência em $(git ls-tree -r --name-only "$REF" | grep -vE "$EXCLUDE" | wc -l) arquivos comparados."
  exit 0
fi
echo "✗ $divergencias divergência(s):"
printf "%b\n" "$CLASSES" | sed '/^$/d'
exit 1
