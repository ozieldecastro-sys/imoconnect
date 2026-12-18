import { onCall, HttpsError } from "firebase-functions/v2/https";
import { db } from "./firebase";
import { GoogleGenerativeAI } from "@google/generative-ai";

import { exigirAutenticacao } from "./auth";
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

export const gerarPerguntasPersonalizadasIA = onCall(
  { region: "us-central1" },
  async (request) => {
    exigirAutenticacao(request);
    try {
      const { leadId } = request.data;

      if (!leadId) {
        throw new HttpsError("invalid-argument", "leadId é obrigatório");
      }

      const leadDoc = await db.collection("leads").doc(leadId).get();

      if (!leadDoc.exists) {
        throw new HttpsError("not-found", "Lead não encontrado");
      }

      const lead = leadDoc.data();

      // Identificar campos importantes vazios
      const camposVazios: string[] = [];
      const camposCriticos = {
        prazo: "Prazo para concretizar",
        formaPagamento: "Forma de pagamento",
        faixaValor: "Faixa de valor desejada",
        faixaRenda: "Faixa de renda (se compra)",
        financiamentoAprovado: "Status do financiamento",
        entradaDisponivel: "Valor de entrada disponível",
        quartos: "Número de quartos",
        garantiaLocaticia: "Tipo de garantia (se aluguel)",
      };

      for (const [campo, descricao] of Object.entries(camposCriticos)) {
        if (!lead?.[campo] || lead[campo] === null) {
          camposVazios.push(`- ${descricao} (campo: ${campo})`);
        }
      }

      const prompt = `
Você é um assistente de vendas imobiliário conversando com um lead pelo WhatsApp.

DADOS QUE JÁ TEMOS:
- Nome: ${lead?.nome}
- Interesse: ${lead?.tipoInteresse}
- Cidade: ${lead?.cidade}
- Bairro: ${lead?.bairro}
${lead?.prazo ? `- Prazo: ${lead.prazo}` : ""}
${lead?.formaPagamento ? `- Pagamento: ${lead.formaPagamento}` : ""}
${lead?.observacoes ? `- Observações: ${lead.observacoes}` : ""}

CAMPOS IMPORTANTES VAZIOS:
${camposVazios.length > 0 ? camposVazios.join("\n") : "Nenhum campo crítico vazio"}

INSTRUÇÕES:
1. Gere 3 perguntas CURTAS, DIRETAS e NATURAIS para WhatsApp
2. Priorize campos que mais impactam a qualificação do lead
3. Seja conversacional, não formal
4. Não faça perguntas invasivas sobre renda logo de cara
5. Use emojis moderadamente (máximo 1 por pergunta)

RETORNE JSON neste formato:
{
  "perguntas": [
    {
      "texto": "pergunta 1 aqui",
      "campo": "nome_do_campo",
      "prioridade": "alta" ou "media" ou "baixa",
      "justificativa": "por que essa pergunta é importante"
    }
  ]
}
`;

      const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash-exp" });
      const result = await model.generateContent(prompt);
      const response = result.response.text();

      let perguntas;
      try {
        const jsonText = response.replace(/```json\n?/g, "").replace(/```\n?/g, "");
        perguntas = JSON.parse(jsonText);
      } catch (parseError) {
        console.error("❌ Erro ao parsear resposta:", response);
        throw new HttpsError("internal", "Resposta inválida do Gemini");
      }

      console.log(`✅ Perguntas geradas para lead ${leadId}:`, perguntas.perguntas.length);

      return {
        sucesso: true,
        leadId,
        perguntas: perguntas.perguntas,
        camposVazios: camposVazios.length,
      };
    } catch (error: any) {
      console.error("❌ Erro em gerarPerguntasPersonalizadasIA:", error);

      if (error instanceof HttpsError) {
        throw error;
      }

      throw new HttpsError(
        "internal",
        error?.message || "Erro ao gerar perguntas"
      );
    }
  }
);