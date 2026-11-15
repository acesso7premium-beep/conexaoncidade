import { describe, expect, it } from "vitest";
import { classifyNature, type EditorialNature } from "@/lib/editorial/classify-nature";

/**
 * PRT 015 · MÓDULO B — classificação de natureza editorial.
 * Casos extraídos da missão (§2.3) + regressões de fronteira.
 */

function natureOf(params: Parameters<typeof classifyNature>[0]): EditorialNature {
  return classifyNature(params).nature;
}

describe("classifyNature — publicações administrativas", () => {
  it("edital de chamamento público no título → publicacao_administrativa", () => {
    const r = classifyNature({
      title: "Edital de Chamamento Público nº 09/2026 — Serviço de Acolhimento",
      content:
        "A Prefeitura torna público o chamamento para seleção de entidades. Objeto: parceria para gestão do serviço. Processo nº 1234/2026. O edital completo está disponível no anexo I.",
    });
    expect(r.nature).toBe("publicacao_administrativa");
    expect(r.confidence).toBeGreaterThanOrEqual(0.8);
  });

  it("extrato de contrato → publicacao_administrativa", () => {
    const r = classifyNature({
      title: "Extrato de contrato nº 45/2026 — Coleta de resíduos",
      content: "Extrato do contrato celebrado entre o município e a empresa XYZ.",
    });
    expect(r.nature).toBe("publicacao_administrativa");
  });

  it("portaria com número → publicacao_administrativa", () => {
    const r = classifyNature({
      title: "Portaria nº 123 designa servidores para a comissão de licitações",
      content: "O secretário municipal designa os servidores abaixo relacionados.",
    });
    expect(r.nature).toBe("publicacao_administrativa");
  });

  it("resultado da licitação (sem enquadramento jornalístico) → publicacao_administrativa", () => {
    const r = classifyNature({
      title: "Resultado da licitação do transporte coletivo é homologado",
      content: "A comissão de licitação homologa o resultado do pregão eletrônico 08/2026.",
    });
    expect(r.nature).toBe("publicacao_administrativa");
  });

  it("título administrativo + corpo com 'torna público' → publicacao_administrativa", () => {
    const r = classifyNature({
      title: "Ata de registro de preços nº 07/2026",
      content: "Torna público o registro de preços para aquisição de material escolar. CNPJ: 00.000.000/0001-00.",
    });
    expect(r.nature).toBe("publicacao_administrativa");
  });

  it("'termos de colaboração' (plural) → publicacao_administrativa", () => {
    const r = classifyNature({
      title: "TERMOS DE COLABORAÇÃO – DESENVOLVIMENTO SOCIAL",
      content: "Torna público os termos de colaboração celebrados. Objeto: parceria com organizações sociais.",
    });
    expect(r.nature).toBe("publicacao_administrativa");
  });
});

describe("classifyNature — reportagem legítima NÃO é bloqueada", () => {
  it("'Prefeitura anuncia ampliação…' → noticia_jornalistica", () => {
    const r = classifyNature({
      title: "Prefeitura anuncia ampliação do atendimento nas UBSs da cidade",
      content:
        "A prefeitura anunciou nesta terça-feira a ampliação do horário de atendimento das UBSs. Segundo o secretário de Saúde, a medida começa em dezembro.",
    });
    expect(r.nature).toBe("noticia_jornalistica");
  });

  it("menção isolada a 'edital' em matéria → noticia_jornalistica", () => {
    const r = classifyNature({
      title: "Moradores reclamam de atraso em obras previstas no edital de revitalização",
      content:
        "Moradores do bairro reclamam do atraso das obras previstas no edital de revitalização do parque. Segundo a prefeitura, as obras começam no próximo mês.",
    });
    expect(r.nature).toBe("noticia_jornalistica");
  });

  it("esporte: 'convocação da seleção' não é convocação administrativa", () => {
    const r = classifyNature({
      title: "Convocação da seleção brasileira é anunciada nesta quinta",
      content: "O treinador anunciou a lista de convocados para os próximos amistosos.",
    });
    expect(r.nature).toBe("noticia_jornalistica");
  });

  it("'lei seca' (sem número) não é publicação administrativa", () => {
    const r = classifyNature({
      title: "Lei seca volta a valer no feriado prolongado",
      content: "A fiscalização anunciou reforço nas blitze durante o feriado.",
    });
    expect(r.nature).toBe("noticia_jornalistica");
  });

  it("notícia oficial com verbo factual → noticia_jornalistica", () => {
    expect(
      natureOf({
        title: "GCM de Cotia amplia canais de atendimento com novo número para ligações e WhatsApp",
        content: "A Guarda Civil Municipal amplia os canais de atendimento com um novo número de telefone.",
      })
    ).toBe("noticia_jornalistica");
    expect(
      natureOf({
        title: "Ibiúna recebeu o Teatro Portátil com o espetáculo “Bichos Vermelhos”",
        content: "A cidade recebeu o espetáculo na praça central.",
      })
    ).toBe("noticia_jornalistica");
  });

  it("heurística de fonte: conteúdo consistente sem sinais administrativos → noticia", () => {
    const r = classifyNature({
      title: "Boletim de casos suspeitos de coronavírus, quinta-feira (22)",
      content:
        "A Secretaria de Saúde atualiza diariamente o boletim com os números de casos suspeitos e confirmados no município, conforme os dados coletados junto às unidades de atendimento.",
      sourceName: "Prefeitura de Cotia",
    });
    expect(r.nature).toBe("noticia_jornalistica");
  });
});

describe("classifyNature — revisão editorial", () => {
  it("'Novo chamamento poderá ampliar vagas…' → revisao_editorial (exemplo da missão)", () => {
    const r = classifyNature({
      title: "Novo chamamento poderá ampliar vagas em creches",
      content:
        "A prefeitura torna público o chamamento para ampliação de vagas. Objeto: ampliação da rede de creches.",
    });
    expect(r.nature).toBe("revisao_editorial");
    expect(r.scores.admin).toBeGreaterThanOrEqual(3);
  });

  it("matéria que reporta edital → revisao_editorial", () => {
    const r = classifyNature({
      title: "Prefeitura lança edital de chamamento para entidades",
      content:
        "A prefeitura anunciou o lançamento do edital. Torna público o chamamento. Objeto: parceria com entidades sociais.",
    });
    expect(r.nature).toBe("revisao_editorial");
  });

  it("texto sem sinais conclusivos → revisao_editorial (confiança baixa)", () => {
    const r = classifyNature({
      title: "Aviso importante",
      content: "Comunicado aos interessados.",
    });
    expect(r.nature).toBe("revisao_editorial");
    expect(r.confidence).toBeLessThanOrEqual(0.4);
  });

  it("URL de seção /editais/ sem sinais fortes → revisao_editorial", () => {
    const r = classifyNature({
      title: "Publicação de 12 de novembro",
      content: "Confira o documento publicado.",
      url: "https://www.prefeitura.sp.gov.br/editais/12345",
    });
    expect(r.nature).toBe("revisao_editorial");
    expect(r.signals.some((s) => s.kind === "admin_url")).toBe(true);
  });
});

describe("classifyNature — oportunidades", () => {
  it("inscrições abertas + vagas + cursos gratuitos → oportunidade", () => {
    const r = classifyNature({
      title: "Inscrições abertas para 120 vagas em cursos gratuitos de qualificação",
      content: "Estão abertas as inscrições para cursos gratuitos. Prazo para inscrições até 30 de novembro.",
    });
    expect(r.nature).toBe("oportunidade");
  });

  it("concurso público → oportunidade (vai para revisão)", () => {
    const r = classifyNature({
      title: "Concurso público: Prefeitura divulga edital com 50 vagas",
      content: "O concurso público terá provas em janeiro e cadastro de reserva.",
    });
    expect(r.nature).toBe("oportunidade");
  });

  it("oportunidade com enquadramento jornalístico → noticia_jornalistica", () => {
    const r = classifyNature({
      title: "Prefeitura anuncia inscrições abertas para cursos gratuitos",
      content: "A prefeitura anunciou que estão abertas as inscrições para cursos gratuitos.",
    });
    expect(r.nature).toBe("noticia_jornalistica");
  });
});

describe("classifyNature — determinismo e higiene", () => {
  it("é determinístico (3 execuções idênticas)", () => {
    const params = {
      title: "Edital de Chamamento Público nº 09/2026",
      content: "Torna público. Objeto: parceria.",
    };
    const a = classifyNature(params);
    const b = classifyNature(params);
    const c = classifyNature(params);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(b)).toBe(JSON.stringify(c));
  });

  it("ignora acentos e maiúsculas", () => {
    expect(natureOf({ title: "EDITAL DE CHAMAMENTO PÚBLICO Nº 09/2026", content: "Torna público o objeto." })).toBe(
      "publicacao_administrativa"
    );
    expect(natureOf({ title: "PREGÃO ELETRÔNICO nº 05/2026", content: "" })).toBe("publicacao_administrativa");
  });

  it("todo item não-notícia tem motivo registrado", () => {
    const casos = [
      { title: "Edital nº 1", content: "Torna público." },
      { title: "Inscrições abertas", content: "Cursos gratuitos com vagas." },
      { title: "Aviso", content: "" },
    ];
    for (const c of casos) {
      const r = classifyNature(c);
      if (r.nature !== "noticia_jornalistica") {
        expect(r.reason.length).toBeGreaterThan(10);
      }
    }
  });

  it("fonte com perfil de diário oficial soma sinal administrativo", () => {
    const r = classifyNature({
      title: "Publicação do dia",
      content: "Documento publicado conforme o disposto.",
      sourceName: "Diário Oficial do Município",
    });
    expect(r.signals.some((s) => s.kind === "admin_source")).toBe(true);
    expect(r.nature).toBe("revisao_editorial");
  });
});
