-- PRT 015 FASE H/I — governança administrativa (aprovações, pendências, autorizações, notificações, decisões)
-- Convenção do projeto: drizzle/ (migrations numeradas). Tabela única com tipo/estado JSONB.
CREATE TABLE IF NOT EXISTS governance_items (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo         TEXT NOT NULL CHECK (tipo IN ('aprovacao','pendencia','autorizacao','notificacao','decisao','peca')),
  titulo       TEXT NOT NULL,
  descricao    TEXT,
  modulo       TEXT NOT NULL DEFAULT 'portal',
  prt_origem   TEXT,
  prioridade   TEXT NOT NULL DEFAULT 'media' CHECK (prioridade IN ('baixa','media','alta','critica')),
  estado       TEXT NOT NULL DEFAULT 'ABERTA',
  metadados    JSONB,
  decidido_por TEXT,
  decidido_em  TIMESTAMPTZ,
  lida_em      TIMESTAMPTZ,
  criado_por   TEXT,
  criado_em    TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_gov_tipo_estado ON governance_items(tipo, estado);
CREATE INDEX IF NOT EXISTS idx_gov_criado ON governance_items(criado_em DESC);

-- Seeds: pendências REAIS consolidadas dos PRTs (protocolo antirrepetição — estado auditado)
INSERT INTO governance_items (tipo, titulo, descricao, modulo, prt_origem, prioridade, estado, criado_por) VALUES
('pendencia', 'Validação visual humana das 5 peças da Anistia (320×100, 320×50, 336×280, 300×250, 970×90)',
 'Rascunhos técnicos com manifests SHA-256 em /mnt/data-ssd/CFR/NOVOS-PROJETOS/PRT-010/07-ANISTIA e PRT-014/06-ANISTIA. Após aprovação: vincular AD-MOBILE-ANCHOR e AD-HOME-04.',
 'publicidade', 'PRT 014', 'alta', 'PENDENTE_VALIDACAO_HUMANA', 'agente-prt015'),
('pendencia', 'Editor visual publicitário + aprovação gráfica no painel',
 'Reaproveitar o editor do Conexão Sites (canvas DnD + alternativa acessível) para peças publicitárias.',
 'central-grafica', 'PRT 014', 'media', 'ABERTA', 'agente-prt015'),
('pendencia', 'OAuth/MCP do ATHUSS Studio',
 'Endpoint https://mcp.athus.site/mcp responde; handshake completo exige OAuth do operador.',
 'studio', 'PRT 010', 'media', 'PENDENTE_AUTORIZACAO', 'agente-prt015'),
('pendencia', 'Alertas de armazenamento (80/85/90/95)',
 'Script implementado no PRT 015 (04-MONITORAMENTO); integrar ao painel consolidado.',
 'infraestrutura', 'PRT 014', 'alta', 'EM_EXECUCAO', 'agente-prt015'),
('pendencia', 'axe: violações list/listitem na home do portal',
 'Estruturas semânticas de lista corrigir (ol com filhos diretos "a"; li sem ul/ol pai).',
 'acessibilidade', 'PRT 014', 'media', 'EM_EXECUCAO', 'agente-prt015'),
('pendencia', 'Referência de commit na VPS (manifesto de deploy)',
 'VPS sem metadado git; gravar DEPLOY-MANIFEST.json a cada publicação.',
 'deploy', 'PRT 014', 'alta', 'EM_EXECUCAO', 'agente-prt015'),
('autorizacao', 'Vinculação publicitária das peças da Anistia após aprovação visual',
 'Escopo: inserir criativos Macro + vincular AD-MOBILE-ANCHOR e AD-HOME-04. Depende da aprovação visual humana.',
 'publicidade', 'PRT 015', 'alta', 'PENDENTE_AUTORIZACAO', 'agente-prt015')
ON CONFLICT DO NOTHING;
