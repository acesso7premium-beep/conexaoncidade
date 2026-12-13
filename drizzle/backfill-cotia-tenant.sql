-- PRT 005 · FASE C — BACKFILL IDEMPOTENTE DE COTIA (primeiro tenant oficial)
-- NÃO DESTRUTIVO: apenas INSERTs protegidos por ON CONFLICT/WHERE NOT EXISTS.
-- Preserva URLs, conteúdos e comportamento atuais.
BEGIN;

-- 0. Papéis RBAC (18 papéis — somente os registros, sem seed sintético)
INSERT INTO network_roles (key, level, name, description) VALUES
 ('superadmin',1,'Superadministrador do Ecossistema','Acesso total, todos os tenants'),
 ('admin_nacional',2,'Administrador Nacional','Gestão nacional'),
 ('admin_franquia',3,'Administrador da Franqueadora','Gestão da franqueadora'),
 ('admin_municipal',4,'Administrador Municipal','Gestão do próprio município'),
 ('gestor_territorial',5,'Gestor Territorial','Escopo territorial atribuído'),
 ('representante_institucional',6,'Representante Institucional','Instituições parceiras'),
 ('secretario_autorizado',7,'Secretário Autorizado','Fontes oficiais'),
 ('assessor_imprensa',8,'Assessor de Imprensa','Fontes oficiais'),
 ('admin_veiculo',9,'Administrador de Veículo','Veículos parceiros'),
 ('editor',10,'Editor','Editorial'),
 ('jornalista',11,'Jornalista','Editorial'),
 ('agencia',12,'Agência','Comercial'),
 ('anunciante',13,'Anunciante','Comercial'),
 ('representante_comercial',14,'Representante Comercial','Comercial'),
 ('participante',15,'Participante','Comunidade'),
 ('afiliado',16,'Afiliado','Afiliados'),
 ('colaborador',17,'Colaborador','Conteúdo'),
 ('leitor',18,'Leitor','Público')
ON CONFLICT (key) DO NOTHING;

-- 1. Territórios reais (IBGE): estado SP + município Cotia
INSERT INTO territories (id, parent_id, ibge_code, level, name, slug, active)
SELECT '00000000-0000-4000-8000-0000000000a5', NULL, '35', 'estado', 'São Paulo', 'sp', true
WHERE NOT EXISTS (SELECT 1 FROM territories WHERE id='00000000-0000-4000-8000-0000000000a5');

INSERT INTO territories (id, parent_id, ibge_code, level, name, slug, active)
SELECT '00000000-0000-4000-8000-0000000000a6', '00000000-0000-4000-8000-0000000000a5', '3513009', 'municipio', 'Cotia', 'cotia', true
WHERE NOT EXISTS (SELECT 1 FROM territories WHERE id='00000000-0000-4000-8000-0000000000a6');

-- 2. Tenant Cotia (piloto oficial)
INSERT INTO tenants (id, name, slug, status, territory_id, domain, license_ends_at)
SELECT '00000000-0000-4000-8000-0000000000b9', 'Portal Conexão na Cidade — Cotia', 'cotia', 'ativo',
       '00000000-0000-4000-8000-0000000000a6', 'portal.conexaonacidade.com.br', '2027-12-31 23:59:59+00'
WHERE NOT EXISTS (SELECT 1 FROM tenants WHERE id='00000000-0000-4000-8000-0000000000b9');

-- 3. Vínculo tenant×território (cobertura da operação)
INSERT INTO tenant_territories (tenant_id, territory_id)
SELECT '00000000-0000-4000-8000-0000000000b9', '00000000-0000-4000-8000-0000000000a6'
WHERE NOT EXISTS (SELECT 1 FROM tenant_territories WHERE tenant_id='00000000-0000-4000-8000-0000000000b9');

-- 4. Domínio oficial do portal → tenant Cotia (ativo + verificado — resolução segura)
INSERT INTO domains (id, host, tenant_id, kind, status, verified_at)
SELECT '00000000-0000-4000-8000-0000000000c9', 'portal.conexaonacidade.com.br',
       '00000000-0000-4000-8000-0000000000b9', 'subdominio', 'ativo', now()
WHERE NOT EXISTS (SELECT 1 FROM domains WHERE host='portal.conexaonacidade.com.br');

-- 5. Membros do tenant: administrador do painel (users reais de produção)
INSERT INTO tenant_users (tenant_id, user_id, role_key, scope_level)
SELECT '00000000-0000-4000-8000-0000000000b9', u.id, 'admin_municipal', 'municipal'
FROM users u
WHERE u.role = 'administrador'
  AND NOT EXISTS (SELECT 1 FROM tenant_users tu WHERE tu.tenant_id='00000000-0000-4000-8000-0000000000b9' AND tu.user_id=u.id);

-- 6. Distribuição de TODO o acervo existente para o tenant Cotia (escopo municipal, exclusivo)
INSERT INTO content_distributions (article_id, tenant_id, scope, exclusivo, publicado_em)
SELECT a.id, '00000000-0000-4000-8000-0000000000b9', 'municipal', true,
       COALESCE(a.published_at, a.created_at)
FROM articles a
WHERE a.status = 'publicada'
  AND NOT EXISTS (SELECT 1 FROM content_distributions cd
                  WHERE cd.article_id = a.id AND cd.tenant_id='00000000-0000-4000-8000-0000000000b9');

COMMIT;
