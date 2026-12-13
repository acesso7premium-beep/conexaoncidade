#!/bin/bash
# PRT 010 FASE C — varredura local de segredos no diff staged (sem dependências pagas).
# Padrões: chaves privadas, tokens de serviços comuns, senhas em .env.
PADROES=(
  "-----BEGIN (RSA|EC|OPENSSH|PGP) PRIVATE KEY"
  "AIza[0-9A-Za-z_-]{35}"
  "sk-[A-Za-z0-9]{20,}"
  "ghp_[A-Za-z0-9]{36}"
  "AKIA[0-9A-Z]{16}"
  "(PASSWORD|PASSWD|SECRET|TOKEN|API_KEY|SERVICE_ROLE)[\"' ]*[:=][\"' ][A-Za-z0-9_./+=-]{12,}"
)
falhas=0
for p in "${PADROES[@]}"; do
  achados=$(git diff --cached --name-only -z | xargs -0 -r git diff --cached -- 2>/dev/null | grep -nE "$p" | grep -vE "^\S+:\s*(#|//|\*)" | head -5)
  if [ -n "$achados" ]; then
    echo "POSSIVEL SEGREDO ($p):"
    echo "$achados" | sed -E 's/([A-Za-z0-9_./+=-]{6})[A-Za-z0-9_./+=-]{10,}/\1****[REDIGIDO]/g'
    falhas=1
  fi
done
[ "$falhas" = "0" ] && echo "varredura limpa"
exit "$falhas"
