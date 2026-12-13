# Processo Editorial — Portal Conexão na Cidade

Documenta o funcionamento editorial planejado (CMS na Fase 8) e os
contratos que o banco e a API já implementam.

## 1. Workflow (seção 34)

Estados de `articles.status`:

```
rascunho → em_apuracao → em_redacao → em_revisao → aprovada
   → agendada → publicada → atualizada → arquivada
```

Regras de transição (RBAC — seção 62):

| Perfil | Pode |
|---|---|
| Repórter | criar (rascunho), editar, enviar para revisão |
| Editor | revisar, aprovar, devolver, editar |
| Editor-chefe | publicar, agendar, arquivar, corrigir publicamente |
| Social Media | distribuir material publicado |
| Comercial | gerenciar campanhas e criativos |
| Analista | visualizar analytics |
| Administrador | configuração, usuários, permissões |

Toda ação registra `audit_logs` (quem, o quê, quando) e, em notícias,
gera `article_versions` — **nenhuma versão anterior é destruída**.

## 2. Atualização de notícia publicada

- Reabrir → editar → republicar com status `atualizada`.
- Registrar `article_updates` ("Atualizada às 15:40 — adicionada resposta
  da prefeitura"), exibida no topo da matéria.

## 3. Correções (seção 36)

Tabela `corrections`: data, texto anterior, texto corrigido, motivo,
responsável. Quando `is_public = true`, a matéria exibe a nota de correção
— transparência obrigatória; jamais edição silenciosa.

## 4. EM RESUMO (seção 16)

`articles.summary_points`: 3–5 pontos factuais, armazenados separadamente.
Nunca substituem o conteúdo integral — apenas complementam.

## 5. SERVIÇO da notícia (seção 17)

`articles.service_info` (JSONB): Data, Horário, Local, Endereço, Preço,
Inscrição, Prazo, Telefone, WhatsApp, Site oficial — renderizado com dados
estruturados quando aplicável.

## 6. Radar Conexão (seções 37–39)

1. Fontes (RSS/Atom/HTML/API) monitoradas por frequência.
2. Detecção de nova publicação/alteração/documento → inbox editorial:
   **ANALISAR · IMPORTAR · IGNORAR**.
3. **Nunca publicar automaticamente** sem configuração editorial explícita.
4. Antes de importar, checar duplicidade: URL, slug, título e similaridade
   semântica ("Possível notícia já cadastrada").

## 7. Auditoria editorial (seção 40)

Checklist pré-publicação: fonte, data, imagem, crédito, título, nomes,
valores, datas, conteúdo, SEO, HTML, tags, categoria, duplicidade.
Resultado: **APROVADO / ALERTA / ERRO** — sem porcentagem enganosa quando
um requisito crítico não puder ser validado.

## 8. Formato editorial JSON (seção 32)

Compatível com o fluxo Notícias AI (Cadastro, Cadastro Manual, JSON,
Link, Lote). **Camada de validação antes de persistir**:

```json
{
  "noticias": [{
    "categoria": "", "titulo": "", "slug": "", "subtitulo": "",
    "chapeu": "", "resumo": "", "conteudo": "", "fonte": "",
    "imagem": { "hero": "", "og": "", "card": "", "alt": "", "credito": "", "galeria": [] },
    "tags": [],
    "seo": { "meta_titulo": "", "meta_descricao": "" },
    "destaque": "none",
    "generateWebStory": true
  }]
}
```

Validação: campos obrigatórios (titulo, slug, conteudo), slug único,
URLs de imagem alcançáveis, tamanhos, sanitização do HTML editorial.

## 9. Sanitização de HTML (seção 15)

Permitidos: `p`, `h2`, `blockquote`, `strong`, `ul`, `li` (+ atributos
mínimos). Lide aceita `<p><strong>…</strong></p>`. O conteúdo jornalístico
**não é alterado** durante a renderização — sanitizar na entrada, nunca
no render.

## 10. Distribuição (seção 43)

Notícia → Web Story → Instagram → Facebook → WhatsApp → Telegram →
Newsletter → Push → Áudio → Vídeo curto.
Somente integrações reais; para os demais, adapters (interfaces) prontos —
nunca integração fictícia.
