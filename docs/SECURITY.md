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
| RBAC — perfis: Administrador, Editor-chefe, Editor, Repórter, Colaborador, Social Media, Comercial, Analista | ✅ `lib/auth/permissions.ts` + testes (repórter cria, editor revisa, editor-chefe publica) |
| Senhas — scrypt + salt (campo `password_hash`); nunca em texto puro | ✅ `lib/auth/crypto.ts` |
| Sessões — cookie httpOnly + Secure + SameSite, assinado (HMAC/AUTH_SECRET) | ✅ `lib/auth/session.ts` |
| CSRF — token derivado da sessão em todas as mutações do CMS | ✅ `lib/auth/csrf.ts` |
| Login protegido — rate limit por IP + resposta anti-enumeração | ✅ rota de login |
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
