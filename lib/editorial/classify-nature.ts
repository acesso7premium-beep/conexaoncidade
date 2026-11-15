/**
 * CLASSIFICADOR DE NATUREZA EDITORIAL — PRT 015 · MÓDULO B
 * =====================================================================
 * Decide a natureza de um item importado ANTES de qualquer publicação:
 *
 *   noticia_jornalistica      — reportagem legítima (pode seguir o fluxo
 *                               normal de auditoria/autoaprovação).
 *   publicacao_administrativa — edital, chamamento, licitação, extrato,
 *                               portaria, decreto… NUNCA entra no feed
 *                               automaticamente.
 *   oportunidade              — concursos, vagas, inscrições, cursos…
 *                               vai para revisão humana (não há fluxo
 *                               próprio homologado).
 *   revisao_editorial         — incerto (p. ex. matéria sobre um edital,
 *                               ou texto sem sinais conclusivos).
 *
 * REGRAS CENTRAIS (§2.3 da missão):
 *   · Não bloquear a reportagem legítima que apenas MENCIONA "edital":
 *     menção isolada não gera sinal administrativo; enquadramento
 *     jornalístico (verbos de reportagem) prevalece sobre sinais fracos.
 *   · Nunca apagar conteúdo: o gate apenas impede a autopublicação —
 *     o item é preservado como rascunho com o motivo registrado.
 *   · Sinais fortes de publicação administrativa no TÍTULO sem enquadra-
 *     mento jornalístico → publicacao_administrativa.
 *   · Sinais administrativos + enquadramento jornalístico → revisao
 *     (a redação decide se é matéria ou publicação).
 *
 * O classificador é PURO (sem banco/IO): determinístico e testável.
 */

export type EditorialNature =
  | "noticia_jornalistica"
  | "publicacao_administrativa"
  | "oportunidade"
  | "revisao_editorial";

export const EDITORIAL_NATURES: readonly EditorialNature[] = [
  "noticia_jornalistica",
  "publicacao_administrativa",
  "oportunidade",
  "revisao_editorial",
];

export type NatureSignalKind =
  | "admin_title"
  | "admin_body"
  | "admin_url"
  | "admin_source"
  | "opportunity"
  | "journalism";

export interface NatureSignal {
  kind: NatureSignalKind;
  matched: string;
  weight: number;
}

export interface NatureClassification {
  nature: EditorialNature;
  reason: string;
  signals: NatureSignal[];
  /** 0..1 — estimativa de confiança da decisão. */
  confidence: number;
  /** Escores internos (úteis para relatórios/auditoria). */
  scores: { admin: number; opportunity: number; journalism: number };
}

/** Normaliza: minúsculas e sem acentos — padrões são escritos sem acento. */
function norm(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Padrões de TÍTULO de publicação administrativa. weight ≥ 4 = forte. */
const ADMIN_TITLE_PATTERNS: { pattern: RegExp; label: string; weight: number }[] = [
  { pattern: /^edital\b/, label: "título inicia com 'edital'", weight: 5 },
  { pattern: /^chamamento\s+publico/, label: "título inicia com 'chamamento público'", weight: 4 },
  { pattern: /^aviso\s+de\s+(licita|concorr|credenciamento|chamamento|pregao|publicacao)/, label: "'aviso de …' (licitação/concorrência/…)", weight: 4 },
  { pattern: /^extrato\s+de\s+(contrato|convenio|termo|ata|empenho)/, label: "'extrato de …' (contrato/termo/ata)", weight: 5 },
  { pattern: /^ata\s+de\s+registro\s+de\s+precos/, label: "'ata de registro de preços'", weight: 5 },
  { pattern: /^homologacao\b/, label: "'homologação …'", weight: 4 },
  { pattern: /^resultado\s+(de|da|do)\s+(licita|pregao|julgamento|chamamento)/, label: "'resultado da licitação/pregão …'", weight: 4 },
  { pattern: /^convocacao\s+para\s+(apresentacao|nomeacao|posse|matricula)/, label: "'convocação para apresentação/nomeação/posse/matrícula'", weight: 4 },
  { pattern: /^(portaria|decreto|lei|resolucao)\s+(n[º°.]?\s*)?\d/, label: "'portaria/decreto/lei/resolução nº …'", weight: 4 },
  { pattern: /^retificacao\b/, label: "'retificação …'", weight: 3 },
  { pattern: /^errata\b/, label: "'errata …'", weight: 3 },
  { pattern: /^(termos?\s+de\s+(colaboracao|fomento|parceria|convenio))/, label: "'termo(s) de colaboração/fomento/parceria'", weight: 4 },
  { pattern: /^(ldo|ppa|loa)\b/, label: "'LDO/PPA/LOA …' (instrumentos orçamentários)", weight: 2 },
  { pattern: /^conselho\s+municipal/, label: "'conselho municipal …'", weight: 2 },
  { pattern: /^(pregao|tomada\s+de\s+precos|concorrencia|credenciamento|dispensa|inexigibilidade)\b.*(n[º°.]?\s*)?\d/, label: "'pregão/concorrência/credenciamento nº …'", weight: 4 },
  { pattern: /^(prefeitura|secretaria|governo|municipio|autarquia|instituto|camara)\b.*\b(torna\s+publico|faz\s+saber|publica\s+(o\s+)?(edital|aviso|resultado|extrato|decreto))/, label: "órgão + 'torna público/faz saber/publica edital…'", weight: 3 },
  { pattern: /^(processo\s+(n[º°.]?\s*)?\d|processo\s+administrativo)/, label: "'processo nº/administrativo …'", weight: 3 },
  { pattern: /^notificacao\b/, label: "'notificação …'", weight: 2 },
];

/** Marcadores administrativos no CORPO (max 3 contam). */
const ADMIN_BODY_MARKERS: string[] = [
  "torna publico",
  "faz saber",
  "objeto:",
  "processo nº",
  "processo administrativo",
  "dotacao orcamentaria",
  "modalidade:",
  "anexo i",
  "anexo ii",
  "anexo iii",
  "cnpj",
  "criterio de julgamento",
  "data da sessao",
  "recebimento das propostas",
  "validade da proposta",
  "edital completo",
  "licitacao na modalidade",
  "abertura das propostas",
];

const ADMIN_URL_PATTERN =
  /\/(editais?|licitacoes?|chamamentos?|contratos?|legislacao|portarias?|publicacoes?|diario-oficial)\//i;

const ADMIN_SOURCE_PATTERN =
  /di[áa]rio\s+oficial|imprensa\s+oficial|portal\s+da\s+transpar|licita/i;

/** Sinais de OPORTUNIDADE (concursos, vagas, inscrições, cursos). */
const OPPORTUNITY_PATTERNS: { pattern: RegExp; label: string; weight: number }[] = [
  { pattern: /inscricoes?\s+(abertas?|ate|podem|vao|estao)/, label: "'inscrições abertas/até …'", weight: 3 },
  { pattern: /estao\s+abertas\s+as\s+inscricoes/, label: "'estão abertas as inscrições'", weight: 3 },
  { pattern: /concurso\s+publico/, label: "'concurso público'", weight: 3 },
  { pattern: /processo\s+seletivo/, label: "'processo seletivo'", weight: 3 },
  { pattern: /vagas\s+(de\s+emprego|abertas|para|em)/, label: "'vagas de emprego/abertas/para/em …'", weight: 3 },
  { pattern: /cursos?\s+gratuitos?/, label: "'curso(s) gratuito(s)'", weight: 3 },
  { pattern: /(mutirao|feirao)\s+(de\s+)?(emprego|vagas)/, label: "'mutirão/feirão de emprego/vagas'", weight: 3 },
  { pattern: /oportunidades?\s+de\s+emprego/, label: "'oportunidades de emprego'", weight: 3 },
  { pattern: /cadastro\s+de\s+reserva/, label: "'cadastro de reserva'", weight: 2 },
  { pattern: /prazo\s+para\s+inscri/, label: "'prazo para inscrições'", weight: 3 },
  { pattern: /provas?\s+(em|sera|serao|acontecem)/, label: "'provas em/serão …'", weight: 2 },
  { pattern: /\bvagas\b/, label: "'vagas'", weight: 2 },
];

/** Enquadramento JORNALÍSTICO — verbos de reportagem. */
const JOURNALISM_PATTERNS: { pattern: RegExp; label: string; weight: number }[] = [
  { pattern: /\banunciou\b|\banuncia\b|\banunciada\b|\banunciadas\b/, label: "'anunciou/anuncia …'", weight: 2.5 },
  { pattern: /\binaugurou\b|\binaugura\b/, label: "'inaugurou/inaugura …'", weight: 2.5 },
  { pattern: /\blançou\b|\blança\b|\blançamento\b/, label: "'lançou/lança …'", weight: 2.5 },
  { pattern: /\bdisse\b|\bafirmou\b|\bdeclarou\b|\bexplica\b|\baponta\b/, label: "'disse/afirmou/declarou …'", weight: 2.5 },
  { pattern: /\bsegundo\s+(a|o)\b|\bde\s+acordo\s+com\b/, label: "'segundo a/o …', 'de acordo com …'", weight: 2.5 },
  { pattern: /\baconteceu\b|\bacontece\b|\bvai\s+acontecer\b|\breuniu\b/, label: "'aconteceu/reuniu …'", weight: 2.5 },
  { pattern: /\bexpectativa\b|\bpromete\b/, label: "'expectativa/promete …'", weight: 2.5 },
  { pattern: /\breclamam\b|\breclama\b|\bcontestam\b|\bprotestam\b/, label: "'reclamam/contestam/protestam …'", weight: 2.5 },
];

/**
 * Verbos factuais de reportagem (peso 2) — cobrem a notícia oficial sem
 * aspas: "GCM amplia canais…", "Ibiúna recebeu o Teatro Portátil…".
 * Máximo 3 contam. Combinam com os sinais administrativos na árvore de
 * decisão (não derrubam título administrativo forte sozinhos).
 */
const NEWS_VERB_PATTERNS: { pattern: RegExp; label: string; weight: number }[] = [
  { pattern: /\brecebeu\b|\brecebe\b/, label: "'recebeu/recebe …'", weight: 2 },
  { pattern: /\bamplia\b|\bampliou\b|\bamplia[çc][ãa]o\b/, label: "'amplia/ampliou …'", weight: 2 },
  { pattern: /\bregistra\b|\bregistrou\b|\bregistraram\b/, label: "'registra/registrou …'", weight: 2 },
  { pattern: /\bmant[ée]m\b/, label: "'mantém …'", weight: 2 },
  { pattern: /\bapresenta\b|\bapresentou\b/, label: "'apresenta/apresentou …'", weight: 2 },
  { pattern: /\brealiza\b|\brealizou\b|\brealizam\b/, label: "'realiza/realizou …'", weight: 2 },
  { pattern: /\bcelebra\b|\bcomemora\b/, label: "'celebra/comemora …'", weight: 2 },
  { pattern: /\brefor[çc]a\b|\brefor[çc]ou\b/, label: "'reforça/reforçou …'", weight: 2 },
  { pattern: /\bfecha\b|\bfechou\b|\babre\b|\babriu\b|\breabre\b|\breabriu\b/, label: "'fecha/abre/reabre …'", weight: 2 },
  { pattern: /\bvolta\b|\bvoltou\b|\bretoma\b|\bretomou\b/, label: "'volta/retoma …'", weight: 2 },
  { pattern: /\binicia\b|\biniciou\b|\bcome[çc]a\b|\bcome[çc]ou\b|\bconclui\b|\bconcluiu\b/, label: "'inicia/começa/conclui …'", weight: 2 },
  { pattern: /\binforma\b|\binformou\b|\borienta\b/, label: "'informa/informou/orienta …'", weight: 2 },
  { pattern: /\bpromove\b|\bentrega\b|\bentregou\b|\binstala\b/, label: "'promove/entrega/instala …'", weight: 2 },
  { pattern: /\bdivulga\b|\bdivulgou\b|\bdefine\b|\bmarca\b|\bdestaca\b/, label: "'divulga/define/marca/destaca …'", weight: 2 },
  { pattern: /\bgarante\b|\bgarantiu\b|\bmobiliza\b/, label: "'garante/mobiliza …'", weight: 2 },
];

interface Scores {
  admin: number;
  opportunity: number;
  journalism: number;
}

function collectSignals(
  titleNorm: string,
  contentNorm: string,
  urlNorm: string | null,
  sourceNameNorm: string | null
): { signals: NatureSignal[]; scores: Scores } {
  const signals: NatureSignal[] = [];
  const scores: Scores = { admin: 0, opportunity: 0, journalism: 0 };

  // Título administrativo — cada padrão conta no máximo 1 vez.
  for (const p of ADMIN_TITLE_PATTERNS) {
    if (p.pattern.test(titleNorm)) {
      signals.push({ kind: "admin_title", matched: p.label, weight: p.weight });
      scores.admin += p.weight;
    }
  }

  // Corpo administrativo — no máximo 3 marcadores contam.
  let bodyAdminHits = 0;
  for (const marker of ADMIN_BODY_MARKERS) {
    if (bodyAdminHits >= 3) break;
    if (contentNorm.includes(marker)) {
      signals.push({ kind: "admin_body", matched: `corpo contém '${marker}'`, weight: 2 });
      scores.admin += 2;
      bodyAdminHits += 1;
    }
  }

  // URL administrativa (p. ex. /editais/…) — conta 1 vez.
  if (urlNorm && ADMIN_URL_PATTERN.test(urlNorm)) {
    signals.push({ kind: "admin_url", matched: "URL de seção administrativa (/editais/, /licitacoes/…)", weight: 3 });
    scores.admin += 3;
  }

  // Fonte oficial/diário oficial — conta 1 vez.
  if (sourceNameNorm && ADMIN_SOURCE_PATTERN.test(sourceNameNorm)) {
    signals.push({ kind: "admin_source", matched: "fonte com perfil de diário oficial/transparência", weight: 2 });
    scores.admin += 2;
  }

  // Oportunidades — máximo 3 sinais contam.
  let oppHits = 0;
  for (const p of OPPORTUNITY_PATTERNS) {
    if (oppHits >= 3) break;
    const haystack = `${titleNorm} ${contentNorm}`;
    if (p.pattern.test(haystack)) {
      signals.push({ kind: "opportunity", matched: p.label, weight: p.weight });
      scores.opportunity += p.weight;
      oppHits += 1;
    }
  }

  // Enquadramento jornalístico — máximo 3 sinais contam.
  let jourHits = 0;
  for (const p of JOURNALISM_PATTERNS) {
    if (jourHits >= 3) break;
    if (p.pattern.test(`${titleNorm} ${contentNorm}`)) {
      signals.push({ kind: "journalism", matched: p.label, weight: p.weight });
      scores.journalism += p.weight;
      jourHits += 1;
    }
  }

  // Verbos factuais de reportagem — máximo 3 contam.
  let verbHits = 0;
  for (const p of NEWS_VERB_PATTERNS) {
    if (verbHits >= 3) break;
    if (p.pattern.test(`${titleNorm} ${contentNorm}`)) {
      signals.push({ kind: "journalism", matched: p.label, weight: p.weight });
      scores.journalism += p.weight;
      verbHits += 1;
    }
  }

  return { signals, scores };
}

function topSignals(signals: NatureSignal[], kind: NatureSignalKind, n: number): string[] {
  return signals
    .filter((s) => s.kind === kind)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, n)
    .map((s) => s.matched);
}

/**
 * Classifica a natureza editorial de um item importado.
 * Puro e determinístico — mesma entrada, mesma saída.
 */
export function classifyNature(params: {
  title: string;
  content?: string | null;
  sourceName?: string | null;
  sourceType?: string | null;
  url?: string | null;
}): NatureClassification {
  const titleNorm = norm(params.title ?? "");
  const contentNorm = norm(params.content ?? "");
  const urlNorm = params.url ? norm(params.url) : null;
  const sourceNameNorm = params.sourceName ? norm(params.sourceName) : null;

  const { signals, scores } = collectSignals(titleNorm, contentNorm, urlNorm, sourceNameNorm);

  const strongAdminTitle = signals.some((s) => s.kind === "admin_title" && s.weight >= 4);
  const hasJour = scores.journalism >= 1;
  const lowInfo = titleNorm.length + contentNorm.length < 80;

  let nature: EditorialNature;
  let confidence: number;
  let reason: string;

  if (strongAdminTitle && scores.journalism === 0) {
    // Edital/chamamento/extrato/portaria nº… no título, sem enquadramento
    // jornalístico → publicação administrativa.
    nature = "publicacao_administrativa";
    confidence = 0.9;
    reason = `Padrão forte de publicação administrativa no título (${topSignals(signals, "admin_title", 2).join("; ")}) sem enquadramento jornalístico.`;
  } else if (strongAdminTitle && hasJour) {
    // Matéria que REPORTa uma publicação administrativa → revisão editorial.
    nature = "revisao_editorial";
    confidence = 0.6;
    reason = `Título administrativo (${topSignals(signals, "admin_title", 1).join("; ")}) com enquadramento jornalístico (${topSignals(signals, "journalism", 1).join("; ")}) — pode ser matéria sobre a publicação; revisão editorial decide.`;
  } else if (scores.journalism >= 2 && scores.admin <= 2 && scores.opportunity < 4) {
    // Enquadramento jornalístico claro e sinais administrativos fracos →
    // reportagem legítima (menção a "edital" não bloqueia).
    nature = "noticia_jornalistica";
    confidence = 0.8;
    reason = `Enquadramento jornalístico (${topSignals(signals, "journalism", 2).join("; ")}) sem sinais administrativos fortes.`;
  } else if (scores.opportunity >= 3 && scores.journalism < 2.5 && scores.admin <= 3) {
    // Oportunidade pura (concursos, vagas, inscrições) ou com enquadramento
    // jornalístico fraco → revisão humana (datas/links precisam de checagem).
    nature = "oportunidade";
    confidence = 0.7;
    reason = `Sinais de oportunidade (${topSignals(signals, "opportunity", 2).join("; ")}) sem enquadramento jornalístico forte — vai para revisão editorial.`;
  } else if (scores.admin >= 3 && scores.journalism === 0) {
    // Sinais administrativos no corpo/URL/fonte, sem padrão de título nem
    // enquadramento jornalístico → revisão (confiança média).
    nature = "revisao_editorial";
    confidence = 0.55;
    reason = `Sinais administrativos (${topSignals(signals, "admin_body", 1).join("; ") || topSignals(signals, "admin_url", 1).join("; ") || topSignals(signals, "admin_source", 1).join("; ") || "corpo"}) sem padrão de título nem enquadramento jornalístico.`;
  } else if (scores.admin >= 4) {
    // Sinais administrativos fortes mesmo com enquadramento jornalístico
    // fraco → revisão editorial.
    nature = "revisao_editorial";
    confidence = 0.6;
    reason = `Sinais administrativos fortes (${topSignals(signals, "admin_body", 2).join("; ")}) — revisão editorial decide entre matéria e publicação.`;
  } else if (hasJour) {
    nature = "noticia_jornalistica";
    confidence = 0.55;
    reason = `Enquadramento jornalístico presente (${topSignals(signals, "journalism", 1).join("; ")}) com sinais administrativos fracos.`;
  } else if (
    sourceNameNorm &&
    titleNorm.length + contentNorm.length >= 200 &&
    scores.admin === 0 &&
    scores.opportunity < 3
  ) {
    // Notícia de fonte cadastrada, com corpo consistente e ZERO sinais
    // administrativos/oportunidade → reportagem (heurística de fonte).
    nature = "noticia_jornalistica";
    confidence = 0.45;
    reason = "Conteúdo consistente de fonte cadastrada, sem sinais administrativos ou de oportunidade.";
  } else if (scores.opportunity >= 3) {
    nature = "oportunidade";
    confidence = 0.5;
    reason = `Sinais de oportunidade (${topSignals(signals, "opportunity", 1).join("; ")}) — revisão editorial.`;
  } else {
    nature = "revisao_editorial";
    confidence = 0.35;
    reason = lowInfo
      ? "Texto muito curto e sem sinais conclusivos — revisão editorial recomendada."
      : "Sem sinais conclusivos de natureza editorial — revisão editorial recomendada.";
  }

  return { nature, reason, signals, confidence, scores };
}

/** Rótulos PT-BR para exibição (formulário/admin). */
export const NATURE_LABELS: Record<EditorialNature, string> = {
  noticia_jornalistica: "Notícia jornalística",
  publicacao_administrativa: "Publicação administrativa",
  oportunidade: "Oportunidade",
  revisao_editorial: "Revisão editorial",
};
