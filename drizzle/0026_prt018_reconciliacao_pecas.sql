-- PRT 018 (ordem #12): reconciliação da 0025 com a realidade de produção (auto-contida/idempotente).
-- 0025 registrou os rascunhos ANTIGOS; a sessão concorrente do PRT 017 incorporou a peça
-- 320×100 REAL (fonte 3,2:1 de /home/oem/Downloads, sha256 614d3339… — RELATORIO-FINAL PRT 017).
DELETE FROM governance_items WHERE tipo = 'peca' AND criado_por = 'agente-prt017';

INSERT INTO governance_items (tipo, titulo, descricao, modulo, prt_origem, prioridade, estado, metadados, criado_por) VALUES
('peca', 'Anistia 320x100 — incorporada em produção',
 'Peça real derivada da fonte 3,2:1 (sem deformação); 3 criativos vinculados (topo home/faixa home/faixas topo) + AD-MOBILE-ANCHOR com rotação comprovada em UA móvel.',
 'central-grafica', 'PRT 017', 'alta', 'PUBLICADO',
 '{"dimensoes":"320x100","sha256":"614d3339","slots_compativeis":["AD-MOBILE-ANCHOR"],"origem":"fonte-real-downloads-prt017"}'::jsonb, 'agente-prt018'),
('peca', 'Anistia 320x50 — aguardando arte-fonte compatível',
 'Fonte 3:1 × alvo 6,4:1: corte comprometeria textos/logos (proibido). Necessária arte 320×50 nativa ou letterbox — decisão do proprietário.',
 'central-grafica', 'PRT 017', 'alta', 'PENDENTE_DECISAO_PROPRIETARIO',
 '{"dimensoes":"320x50","slots_compativeis":["AD-MOBILE-ANCHOR"],"motivo":"proporcao-incompativel-6.4:1"}'::jsonb, 'agente-prt018'),
('peca', 'Anistia native 336x280 (AD-HOME-04)',
 'Card native exige validação humana das artes rascunho (PRT 014) antes da homologação do formato native.',
 'central-grafica', 'PRT 014', 'media', 'PENDENTE_VALIDACAO_HUMANA',
 '{"dimensoes":"336x280","slots_compativeis":["AD-HOME-04"],"formato":"native"}'::jsonb, 'agente-prt018'),
('peca', 'Anistia native 300x250 (AD-HOME-04)',
 'Idem: validação humana pendente.',
 'central-grafica', 'PRT 014', 'media', 'PENDENTE_VALIDACAO_HUMANA',
 '{"dimensoes":"300x250","slots_compativeis":["AD-HOME-04"],"formato":"native"}'::jsonb, 'agente-prt018'),
('peca', 'Anistia 970x90 (superbanner)',
 'Rascunho técnico sem deformação (PRT 010); incorporação/vínculo não registrados pela sessão do PRT 017 — validar necessidade real conforme inventário numerado (0024).',
 'central-grafica', 'PRT 010', 'media', 'PENDENTE_VALIDACAO_HUMANA',
 '{"dimensoes":"970x90","slots_compativeis":["AD-HOME-01","AD-CATEGORY-01"],"nota":"verificar-necessidade"}'::jsonb, 'agente-prt018');
