-- PRT 017 — registro das 5 peças da Anistia na Central de Governança (aditiva; aprovação NÃO automática)
INSERT INTO governance_items (tipo, titulo, descricao, modulo, prt_origem, prioridade, estado, metadados, criado_por)
VALUES ('peca', 'Anistia 320x100 — anistia-320x100', 'Âncora mobile (320x100)', 'central-grafica', 'PRT 017', 'alta', 'PENDENTE_VALIDACAO_HUMANA',
        '{"dimensoes": "320x100", "sha256": "0ab76867549daeff7e8241f3b0b2305c13235e7d3b22f72a4fbcc2cffa6159b7", "campanha": "Campanha Macro de Cotia \u2014 Nov/2026", "slots_compativeis": ["AD-MOBILE-ANCHOR"], "origem": "pipeline-deterministico-prt010-014", "estado_tecnico": "rascunho-tecnico-sem-deformacao"}'::jsonb, 'agente-prt017')
ON CONFLICT DO NOTHING;
INSERT INTO governance_items (tipo, titulo, descricao, modulo, prt_origem, prioridade, estado, metadados, criado_por)
VALUES ('peca', 'Anistia 320x50 — anistia-320x50', 'Âncora mobile compacta', 'central-grafica', 'PRT 017', 'alta', 'PENDENTE_VALIDACAO_HUMANA',
        '{"dimensoes": "320x50", "sha256": "e0f09c2dc20778c0eda48690b3e8a0bd6c647abf5f34383ebff01a15cfc9c026", "campanha": "Campanha Macro de Cotia \u2014 Nov/2026", "slots_compativeis": ["AD-MOBILE-ANCHOR"], "origem": "pipeline-deterministico-prt010-014", "estado_tecnico": "rascunho-tecnico-sem-deformacao"}'::jsonb, 'agente-prt017')
ON CONFLICT DO NOTHING;
INSERT INTO governance_items (tipo, titulo, descricao, modulo, prt_origem, prioridade, estado, metadados, criado_por)
VALUES ('peca', 'Anistia 336x280 — anistia-native-336x280', 'Native retângulo grande', 'central-grafica', 'PRT 017', 'alta', 'PENDENTE_VALIDACAO_HUMANA',
        '{"dimensoes": "336x280", "sha256": "69f84319be95d2bab3cd4e512004d0473bbb69dd8d22e58fa531912bc1d9f0bd", "campanha": "Campanha Macro de Cotia \u2014 Nov/2026", "slots_compativeis": ["AD-HOME-04"], "origem": "pipeline-deterministico-prt010-014", "estado_tecnico": "rascunho-tecnico-sem-deformacao"}'::jsonb, 'agente-prt017')
ON CONFLICT DO NOTHING;
INSERT INTO governance_items (tipo, titulo, descricao, modulo, prt_origem, prioridade, estado, metadados, criado_por)
VALUES ('peca', 'Anistia 300x250 — anistia-native-300x250', 'Native retângulo', 'central-grafica', 'PRT 017', 'alta', 'PENDENTE_VALIDACAO_HUMANA',
        '{"dimensoes": "300x250", "sha256": "3457b61d3168d428a410591a99c8156ae6dc6364466bc4399647b8e98a937630", "campanha": "Campanha Macro de Cotia \u2014 Nov/2026", "slots_compativeis": ["AD-HOME-04"], "origem": "pipeline-deterministico-prt010-014", "estado_tecnico": "rascunho-tecnico-sem-deformacao"}'::jsonb, 'agente-prt017')
ON CONFLICT DO NOTHING;
INSERT INTO governance_items (tipo, titulo, descricao, modulo, prt_origem, prioridade, estado, metadados, criado_por)
VALUES ('peca', 'Anistia 970x90 — anistia-970x90', 'Superbanner horizontal', 'central-grafica', 'PRT 017', 'alta', 'PENDENTE_VALIDACAO_HUMANA',
        '{"dimensoes": "970x90", "sha256": "c1d6e7cea1ef752ba0a897225257bf53e2b0f5751524d8f946ec144f0466d269", "campanha": "Campanha Macro de Cotia \u2014 Nov/2026", "slots_compativeis": ["AD-HOME-01", "AD-HOME-02", "AD-CATEGORY-01", "AD-CITY-01"], "origem": "pipeline-deterministico-prt010-014", "estado_tecnico": "rascunho-tecnico-sem-deformacao"}'::jsonb, 'agente-prt017')
ON CONFLICT DO NOTHING;
