import * as functions from "firebase-functions/v2";
import { GoogleGenerativeAI } from "@google/generative-ai";
import * as admin from "firebase-admin";
import { defineSecret } from "firebase-functions/params";

import { exigirAutenticacao } from "./auth";
// ✅ NOVA FORMA: defineSecret em vez de functions.config()
const geminiApiKey = defineSecret("GEMINI_API_KEY");

interface DadosLead {
  nome: string;
  telefone: string;
  email?: string;
  tipoInteresse: string;
  subtipoInteresse?: string;
  cidade: string;
  bairro: string;
  prazo?: string;
  faixaValor?: string;
  finalidade?: string;
  formaPagamento?: string;
  quartos?: number;
  area?: string;
  faixaRenda?: string;
  entradaDisponivel?: string;
  pretendeUsarFgts?: string;
  financiamentoAprovado?: string;
  possuiImovelFinanciado?: string;
  primeiroImovel?: string;
  moradores?: string;
  possuiPets?: string;
  garantiaLocaticia?: string;
  motivoVenda?: string;
  valorPretendidoVenda?: string;
  imovelQuitado?: string;
  aceitaPermuta?: string;
  documentacaoRegular?: string;
  motivoLocacao?: string;
  valorPretendidoAluguel?: string;
  contratoVigente?: string;
  inquilinoAtual?: string;
  observacoes?: string;
}

export const qualificarLeadComIA = functions.https.onCall(
  {
    secrets: [geminiApiKey],
  },
  async (request) => {
    exigirAutenticacao(request);
    try {
      const { leadId, dados, dadosLead } = request.data;
      
      // ✅ CORREÇÃO: aceita tanto "dados" quanto "dadosLead"
      const dadosCompletos = dados || dadosLead;

      console.log("🤖 Iniciando qualificação com IA para lead:", leadId);

      const genAI = new GoogleGenerativeAI(geminiApiKey.value());

      const model = genAI.getGenerativeModel({
        model: "gemini-1.5-flash",
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 2048,
        },
      });

      const prompt = montarPromptQualificacao(dadosCompletos);

      console.log("📤 Enviando prompt para Gemini...");

      const result = await model.generateContent(prompt);
      const response = await result.response;
      const textoResposta = response.text();

      console.log("📥 Resposta recebida do Gemini");

      const analise = extrairAnalise(textoResposta);

      console.log("💾 Salvando qualificação no Firestore...");

      await admin
        .firestore()
        .collection("leads")
        .doc(leadId)
        .update({
          qualificacaoIA: {
            ...analise,
            dataQualificacao: admin.firestore.FieldValue.serverTimestamp(),
            respostaCompleta: textoResposta,
          },
        });

      console.log("✅ Qualificação salva com sucesso!");

      return {
        success: true,
        analise,
      };
    } catch (error: any) {
      console.error("❌ Erro ao qualificar lead com IA:", error);
      throw new functions.https.HttpsError(
        "internal",
        `Erro ao qualificar lead: ${error.message}`
      );
    }
  }
);

function montarPromptQualificacao(dados: DadosLead): string {
  const {
    nome,
    tipoInteresse,
    subtipoInteresse,
    cidade,
    bairro,
    prazo,
    faixaValor,
    finalidade,
    formaPagamento,
    quartos,
    area,
    faixaRenda,
    entradaDisponivel,
    pretendeUsarFgts,
    financiamentoAprovado,
    possuiImovelFinanciado,
    primeiroImovel,
    moradores,
    possuiPets,
    garantiaLocaticia,
    motivoVenda,
    valorPretendidoVenda,
    imovelQuitado,
    aceitaPermuta,
    documentacaoRegular,
    motivoLocacao,
    valorPretendidoAluguel,
    contratoVigente,
    inquilinoAtual,
    observacoes,
  } = dados;

  return `
Você é um analista especializado em qualificação de leads imobiliários.

Analise o seguinte lead e retorne OBRIGATORIAMENTE em formato JSON válido:

**DADOS DO LEAD:**
- Nome: ${nome}
- Tipo de interesse: ${getTipoLabel(tipoInteresse)}
- Subtipo: ${subtipoInteresse || "Não informado"}
- Cidade: ${cidade}
- Bairro(s): ${bairro}
- Prazo: ${prazo ? getPrazoLabel(prazo) : "Não informado"}
${faixaValor ? `- Faixa de valor: ${faixaValor}` : ""}
${finalidade ? `- Finalidade: ${finalidade}` : ""}
${formaPagamento ? `- Forma de pagamento: ${formaPagamento}` : ""}
${quartos ? `- Quartos: ${quartos}` : ""}
${area ? `- Área desejada: ${area}` : ""}
${faixaRenda ? `- Faixa de renda: ${faixaRenda}` : ""}
${entradaDisponivel ? `- Entrada disponível: ${entradaDisponivel}` : ""}
${pretendeUsarFgts ? `- Pretende usar FGTS: ${pretendeUsarFgts}` : ""}
${financiamentoAprovado ? `- Financiamento aprovado: ${financiamentoAprovado}` : ""}
${possuiImovelFinanciado ? `- Possui imóvel financiado: ${possuiImovelFinanciado}` : ""}
${primeiroImovel ? `- Primeiro imóvel: ${primeiroImovel}` : ""}
${moradores ? `- Número de moradores: ${moradores}` : ""}
${possuiPets ? `- Possui pets: ${possuiPets}` : ""}
${garantiaLocaticia ? `- Garantia locatícia: ${garantiaLocaticia}` : ""}
${motivoVenda ? `- Motivo da venda: ${motivoVenda}` : ""}
${valorPretendidoVenda ? `- Valor pretendido (venda): ${valorPretendidoVenda}` : ""}
${imovelQuitado ? `- Imóvel quitado: ${imovelQuitado}` : ""}
${aceitaPermuta ? `- Aceita permuta: ${aceitaPermuta}` : ""}
${documentacaoRegular ? `- Documentação regular: ${documentacaoRegular}` : ""}
${motivoLocacao ? `- Motivo da locação: ${motivoLocacao}` : ""}
${valorPretendidoAluguel ? `- Valor pretendido (aluguel): ${valorPretendidoAluguel}` : ""}
${contratoVigente ? `- Contrato vigente: ${contratoVigente}` : ""}
${inquilinoAtual ? `- Inquilino atual: ${inquilinoAtual}` : ""}
${observacoes ? `- Observações: ${observacoes}` : ""}

**RETORNE APENAS UM JSON VÁLIDO COM ESTA ESTRUTURA:**
{
  "score": <número de 0 a 100>,
  "temperatura": "<quente|morno|frio>",
  "prioridade": "<alta|media|baixa>",
  "pontosFavoraveis": ["ponto1", "ponto2", "ponto3"],
  "pontosAtencao": ["ponto1", "ponto2"],
  "proximaAcao": "Descrição clara da próxima ação recomendada",
  "resumoAnalise": "Resumo objetivo da qualificação do lead"
}

**CRITÉRIOS DE SCORE:**
- 80-100: Lead quente (prazo imediato, renda compatível, financiamento aprovado ou entrada alta)
- 50-79: Lead morno (prazo curto/médio, precisa de mais informações financeiras)
- 0-49: Lead frio (prazo longo, baixa capacidade financeira ou interesse vago)

NÃO adicione explicações fora do JSON. Retorne APENAS o JSON válido.
`.trim();
}

function getTipoLabel(tipo: string): string {
  const labels: Record<string, string> = {
    compra: "Comprar imóvel",
    aluguel: "Alugar imóvel",
    venda: "Vender imóvel",
    captacao_locacao: "Anunciar para alugar",
  };
  return labels[tipo] || tipo;
}

function getPrazoLabel(prazo: string): string {
  const labels: Record<string, string> = {
    imediato: "Imediato",
    curto: "Até 3 meses",
    planejando: "Este ano",
    pesquisando: "Só pesquisando",
  };
  return labels[prazo] || prazo;
}

function extrairAnalise(textoResposta: string): any {
  try {
    let jsonLimpo = textoResposta
      .replace(/```json/g, "")
      .replace(/```/g, "")
      .trim();

    const match = jsonLimpo.match(/\{[\s\S]*\}/);
    if (match) {
      jsonLimpo = match[0];
    }

    const analise = JSON.parse(jsonLimpo);

    if (
      typeof analise.score !== "number" ||
      !analise.temperatura ||
      !analise.prioridade
    ) {
      throw new Error("Estrutura JSON inválida");
    }

    return analise;
  } catch (error) {
    console.warn("⚠️ Erro ao parsear JSON, usando resposta padrão:", error);

    return {
      score: 50,
      temperatura: "morno",
      prioridade: "media",
      pontosFavoraveis: ["Lead registrado no sistema"],
      pontosAtencao: ["Aguardando análise manual"],
      proximaAcao: "Entrar em contato para entender melhor as necessidades",
      resumoAnalise: textoResposta.substring(0, 200),
    };
  }
}