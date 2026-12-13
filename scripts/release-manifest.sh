#!/bin/bash
# PRT 012 ADENDO 002 — AD202 MANIFESTO DE RELEASE
# Gera manifesto SHA-256 dos arquivos versionados do ref + metadados da release.
# Uso: bash scripts/release-manifest.sh <ref> <build_id> <release_id> <dir>
set -u
REF="${1:-HEAD}"
BUILD_ID="${2:-desconhecido}"
RELEASE="${3:-release-$(date +%Y%m%d_%H%M%S)}"
OUTDIR="${4:-.release-manifests}"
mkdir -p "$OUTDIR"
OUT="$OUTDIR/$RELEASE.json"

cd "$(dirname "$0")/.." || exit 1

FILES=$(mktemp)
git ls-tree -r --name-only "$REF" --full-tree | grep -vE "^(node_modules/|\.next/|\.git/)" > "$FILES"
COUNT=$(wc -l < "$FILES")

{
  echo "{"
  echo "  \"release\": \"$RELEASE\","
  echo "  \"generatedAt\": \"$(date -Iseconds)\","
  echo "  \"commit\": \"$(git rev-parse "$REF")\","
  echo "  \"branch\": \"$(git rev-parse --abbrev-ref HEAD)\","
  echo "  \"buildId\": \"$BUILD_ID\","
  echo "  \"files\": $COUNT,"
  echo "  \"sha256\": {"
  FIRST=1
  while IFS= read -r f; do
    h=$(git cat-file blob "$REF:$f" | sha256sum | cut -d' ' -f1)
    [ $FIRST = 1 ] || printf ',\n'
    FIRST=0
    printf '    "%s": "%s"' "$f" "$h"
  done < "$FILES"
  echo ""
  echo "  }"
  echo "}"
} > "$OUT"
rm -f "$FILES"
echo "✓ manifesto: $OUT ($COUNT arquivos)"
