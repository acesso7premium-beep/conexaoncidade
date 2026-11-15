/**
 * CLASSIFICAÇÃO EDITORIAL (PADRÃO CONEXÃO DE NOTÍCIAS §15/§16).
 * - Categoria: exclusivamente da taxonomia do portal (whitelist PADRÃO).
 * - Tags: 3–12; a primeira é a cidade da notícia, "Cotia" é obrigatória,
 *   e as demais representam entidades/temas reais da matéria.
 * Nunca inventa categoria; sem correspondência usa "cidades" (notícia
 * municipal) e, em último caso, "geral".
 */
import { slugify } from "@/lib/services/article-service";

export const CATEGORY_KEYWORDS: Record<string, string[]> = {
  esportes: [
    "esporte", "atleta", "campeonato", "taekwondo", "karat", "futebol", "corrida",
    "jogos", "medalha", "supino", "ginásio", "olimpíada", "lutas", "fórum de educação física",
  ],
  saude: [
    "saúde", "hospital", "vacina", "covid", "coronavírus", "boletim de casos",
    "médic", "carreta", "oftalmologia", "mamografia", "telemedicina", "caps",
    "leptospirose", "dengue", "exames", "protocolo", "unidade móvel",
  ],
  educacao: [
    "escola", "educação", "ideb", "professor", "aulas", "aluno", "creche",
    "universitário", "enem", "curso", "matrícula", "letramento",
  ],
  politica: [
    "lei ", "orçament", "câmara", "prefeito", "audiência pública", "plano plurianual",
    " ppa", " ldo", " loa", "governo", "emenda", "decreto", "eleição",
  ],
  cultura: [
    "cultura", "festival", "teatro", "exposição", "música", "artista", "dança",
    "arte", "tradições", "show", "espetáculo", "literatura", "leitura dramática",
  ],
  seguranca: [
    "segurança", "gcm", "guarda", "defesa civil", "ocorrências", "alerta",
    "crime", "criminalidade", "procon", "emergência", "contingência",
  ],
  mobilidade: [
    "trânsito", "transporte", "ônibus", "rodovia", "mobilidade", "pavimentação",
    "asfalto", "avenida", "passagem", "sinalização",
  ],
  "meio-ambiente": [
    "meio ambiente", "ambiental", "lixo", "reciclagem", "defensivos",
    "agrotóxicos", "aves", "parque", "sustentável", "árvores", "educação ambiental",
  ],
  infraestrutura: [
    "obras", "construção", "investimento", "duplicação", "saneamento",
    "iluminação", "revitalização", "asfaltamento", "mutirão de limpeza",
  ],
  economia: [
    "economia", "empresas", "meis", "empreendedor", "renda", "agronegócio",
    "comércio", "indústria", "feira", "negócios",
  ],
  "emprego-renda": [
    "vagas", "emprego", "contratação", "concurso", "auxiliares", "servidores",
    "posse", "estágio", "processo seletivo", "bolsa",
  ],
  "projetos-sociais": [
    "social", "fundo social", "agasalho", "doações", "famílias", "assistência",
    "abrigo", "cidadania", "campanha do agasalho",
  ],
  "inclusao-pcd": [
    "pcd", "inclusão", "acessibilidade", "deficiência", "diversidade", "mulher",
    "idoso", "inclusão produtiva",
  ],
  comportamento: [
    "outubro rosa", "novembro azul", "conscientização", "campanha", "setembro",
    "laço rosa", "maio laranja",
  ],
  tecnologia: [
    "tecnologia", "digital", "aplicativo", "online", "internet", "saúde digital",
  ],
  ciencia: ["ciência", "pesquisa", "estudo científico", "observatório"],
};

/** Ordem de prioridade da classificação (primeira correspondência vence). */
const CATEGORY_PRIORITY = [
  "saude", "esportes", "educacao", "cultura", "seguranca", "politica",
  "mobilidade", "meio-ambiente", "infraestrutura", "economia", "emprego-renda",
  "projetos-sociais", "inclusao-pcd", "comportamento", "tecnologia", "ciencia",
];

const STOPWORDS = new Set([
  "prefeitura", "cotia", "itapevi", "osasco", "ibiuna", "abre", "comeca",
  "inicia", "realiza", "promove", "recebe", "leva", "reforca", "conta",
  "passa", "tera", "terao", "apos", "para", "com", "dos", "das", "nos", "nas",
  "mais", "sobre", "pelo", "pela", "aos", "as", "de", "da", "do", "em",
  "no", "na", "um", "uma", "o", "a", "e", "que", "por", "agora", "forma",
  "durante", "primeiro", "primeira", "segundo", "segunda", "proxima",
  "resultados", "acessados", "atendimento", "populacao", "funcionar",
  "inaugura", "lanca", "celebra", "convida", "elege", "reune", "mobiliza",
  "premiada", "chamado", "empatia", "proximo", "noite", "emocao", "chega",
  "encontro", "estado", "municipal", "participacao", "planejamento",
]);

export interface Classification {
  categorySlug: string;
  tagNames: string[];
}

const normalize = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function classifyArticle(params: {
  title: string;
  content?: string | null;
  cityName?: string | null;
}): Classification {
  const title = normalize(params.title);
  const content = normalize(params.content ?? "");

  // Pontuação: correspondências no TÍTULO valem 3× mais que no conteúdo;
  // vence a maior pontuação (empate resolve pela ordem de prioridade).
  let categorySlug = "cidades";
  let bestScore = 0;
  for (const slug of CATEGORY_PRIORITY) {
    const kws = CATEGORY_KEYWORDS[slug].map((k) => normalize(k));
    const score =
      kws.filter((kw) => title.includes(kw)).length * 3 +
      kws.filter((kw) => content.includes(kw)).length;
    if (score > bestScore) {
      bestScore = score;
      categorySlug = slug;
    }
  }

  // Tags: cidade → "Cotia" → categoria → palavras-chave reais da matéria
  const tagNames: string[] = [];
  const pushTag = (name: string) => {
    const clean = name.trim();
    if (clean && !tagNames.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      tagNames.push(clean.slice(0, 40));
    }
  };

  if (params.cityName) pushTag(params.cityName);
  pushTag("Cotia");
  if (categorySlug !== "cidades") {
    const labels: Record<string, string> = {
      esportes: "Esportes", saude: "Saúde", educacao: "Educação", cultura: "Cultura",
      seguranca: "Segurança", politica: "Política", mobilidade: "Mobilidade",
      "meio-ambiente": "Meio Ambiente", infraestrutura: "Infraestrutura",
      economia: "Economia", "emprego-renda": "Emprego & Renda",
      "projetos-sociais": "Projetos Sociais", "inclusao-pcd": "Inclusão & PCD",
      comportamento: "Comportamento", tecnologia: "Tecnologia", ciencia: "Ciência",
    };
    pushTag(labels[categorySlug] ?? categorySlug);
  }

  // Entidades/temas reais do título (palavras com 5+ letras, não-stopwords)
  const words = params.title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/i)
    .filter((w) => (w.length >= 5 || /^[A-Z]{3,}$/.test(w)) && !STOPWORDS.has(w.toLowerCase()));
  const seen = new Set<string>();
  for (const w of words) {
    const key = w.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const label = w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    pushTag(label);
    if (tagNames.length >= 12) break;
  }

  return { categorySlug, tagNames: tagNames.slice(0, 12) };
}

export { slugify };
