#!/bin/bash
# PRT 014 FASE C — Central de Integridade de Deploy (local, sem custo).
# Compara: commit local × GitHub (branch) × commit publicado na VPS 18 × BUILD_ID servido.
set -u
BRANCH=$(git branch --show-current)
LOCAL=$(git rev-parse --short=10 HEAD)
GITHUB=$(timeout 30 git ls-remote acesso7 "refs/heads/$BRANCH" 2>/dev/null | cut -c1-10)
VPS=$(ssh -i ~/.ssh/vps18_conexao_2026 -o BatchMode=yes -o ConnectTimeout=10 athus@77.216.244.77 \
  "cd /opt/athuss/projetos/conexao-portal && git rev-parse --short=10 HEAD 2>/dev/null" 2>/dev/null)
BUILD_ID_VPS=$(ssh -i ~/.ssh/vps18_conexao_2026 -o BatchMode=yes -o ConnectTimeout=10 athus@77.216.244.77 \
  "ls -t /opt/athuss/projetos/conexao-portal/.next/BUILD_ID 2>/dev/null && cat /opt/athuss/projetos/conexao-portal/.next/BUILD_ID 2>/dev/null | head -c 12" 2>/dev/null)
echo "branch: $BRANCH"
echo "local:  $LOCAL"
echo "github: $GITHUB"
echo "vps:    $VPS"
echo "build_id_vps: ${BUILD_ID_VPS:-indisponivel}"
status="SINCRONIZADO"
[ "$LOCAL" != "$GITHUB" ] && status="DIVERGENCIA_DE_CODIGO"
[ -n "$VPS" ] && [ "$VPS" != "$GITHUB" ] && status="DIVERGENCIA_DE_DEPLOY"
[ -z "$VPS" ] && status="SERVICO_INDISPONIVEL"
echo "classificacao: $status"
