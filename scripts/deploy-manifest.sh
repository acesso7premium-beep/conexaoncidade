#!/bin/bash
# PRT 015 #05/#27 — manifesto automático de publicação (executado no deploy da VPS).
# Uso (na VPS): DEPLOY_COMMIT=<sha> DEPLOY_BRANCH=<b> bash scripts/deploy-manifest.sh <build_id>
set -u
DIR=/opt/athuss/projetos/conexao-portal
BUILD_ID="${1:-$(cat "$DIR/.next/BUILD_ID" 2>/dev/null || echo desconhecido)}"
COMMIT="${DEPLOY_COMMIT:-$(cd "$DIR" && git rev-parse --short=12 HEAD 2>/dev/null || echo sem-git)}"
BRANCH="${DEPLOY_BRANCH:-$(cd "$DIR" && git branch --show-current 2>/dev/null || echo sem-git)}"
cat > "$DIR/DEPLOY-MANIFEST.json" << JSON
{
  "projeto": "portal-conexao",
  "commit": "$COMMIT",
  "branch": "$BRANCH",
  "build_id": "$BUILD_ID",
  "data": "$(date -Iseconds)",
  "agente": "${AGENTE:-prt015}",
  "ambiente": "producao-vps18",
  "backup": "${BACKUP_ID:-pre-deploy}"
}
JSON
chmod 600 "$DIR/DEPLOY-MANIFEST.json"
echo "DEPLOY-MANIFEST.json: commit=$COMMIT build=$BUILD_ID"
