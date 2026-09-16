# Segurança — Portal Conexão na Cidade

## Medidas implementadas e planejadas (seção 61)

| Medida | Status |
|---|---|
| XSS — sanitização de HTML editorial na entrada (allowlist `p/h2/blockquote/strong/ul/li`) | ✅ `lib/editorial/sanitize.ts` + testes |
| SQL injection — Drizzle ORM (queries parametrizadas) | ✅ por construção |
| XSS em JSON-LD — conteúdo controlado internamente (`JsonLd`) | ✅ |
| Rate limiting — por IP/rota em `/api/*` (memória; Redis na Fase 10) | ✅ `lib/api/rate-limit.ts` |
| CSP — headers moderados (Next injeta scripts inline; nonce estrito na Fase 10) | ✅ next.config.ts |
| Headers: nosniff, frame, referrer, permissions | ✅ next.config.ts |
| RBAC — perfis: Administrador, Editor-chefe, Editor, Repórter, Colaborador, Social Media, Comercial, Analista | Matriz em docs/EDITORIAL.md; implementação Fase 8 |
| Senhas — Argon2/bcrypt (campo `password_hash`); nunca em texto puro | Fase 10 |
| Sessões — cookies httpOnly + Secure + SameSite; proteção de sessão | Fase 10 |
| CSRF — tokens em formulários autenticados do CMS/Conexão ID | Fase 8/10 |
| Audit log — `audit_logs` em toda ação administrativa | Schema pronto; Fase 8 |
| Segredos — apenas em variáveis de ambiente; `.env*` no .gitignore | ✅ |
| LGPD — ver abaixo | Fase 10/13 |

## LGPD (seção 60)

- Consentimento registrado (data/hora/origem) em `newsletter_subscribers`
  e preferências de cookies.
- Coleta mínima: analytics sem IP cru (`city_approx` apenas quando
  legalmente permitido).
- Direitos do titular: exportação de dados e exclusão quando aplicável
  (rotas em `/me` — Fase 10).
- Logs de consentimento conservados para auditoria.

## Regras de desenvolvimento

1. Input de usuário nunca é renderizado sem sanitização (artigo: allowlist
   editorial; demais: escape React padrão).
2. Toda rota autenticada verifica permissão no servidor — nunca só no
   cliente.
3. Redirecionamentos externos validados contra open redirect.
4. Nenhum segredo no bundle cliente (`NEXT_PUBLIC_*` só para valores públicos).
5. Revisão de segurança nas fases 3, 8, 10 e antes da produção (Fase 19).
