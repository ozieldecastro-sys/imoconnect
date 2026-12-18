import { onCall, HttpsError } from "firebase-functions/v2/https";
import { db, admin } from "./firebase";
import { GoogleGenerativeAI } from "@google/generative-ai";

import { exigirAutenticacao } from "./auth";
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

export const analisarContextoConversaIA = onCall(
  { region: "us-central1" },
  async (request) => {
    exigirAutenticacao(request);
    try {
      const { leadId } = request.data;

      if (!leadId) {
        throw new HttpsError("invalid-argument", "leadId é obrigatório");
      }

      // 1. Buscar lead
      const leadDoc = await db.collection("leads").doc(leadId).get();
      if (!leadDoc.exists) {
        throw new HttpsError("not-found", "Lead não encontrado");
      }
      const lead = leadDoc.data();

      // 2. Buscar histórico de interações (últimas 20)
      const historicoSnapshot = await db
        .collection("historico_leads")
        .where("leadId", "==", leadId)
        .orderBy("createdAt", "desc")
        .limit(20)
        .get();

      const historico = historicoSnapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          tipo: data.tipo || "interacao",
          mensagem: data.mensagem || data.observacao || "",
          data: data.createdAt?.toDate().toLocaleString("pt-BR") || "",
          autor: data.corretorId ? "corretor" : "lead",
        };
      });

      const prompt = `
Você é um analista de conversas comerciais. Analise este histórico de interações com um lead imobiliário.

DADOS DO LEAD:
- Nome: ${lead?.nome}
- Interesse: ${lead?.tipoInteresse}
- Status atual: ${lead?.status}
- Score: ${lead?.score}

HISTÓRICO DE INTERAÇÕES (do mais recente para o mais antigo):
${historico.length > 0 
  ? historico.map((h, i) => `${i + 1}. [${h.data}] ${h.autor}: ${h.mensagem}`).join("\n")
  : "Nenhuma interação registrada ainda"
}

ANALISE E RETORNE JSON:
{
  "sentimentoGeral": "positivo" ou "neutro" ou "negativo",
  "nivelEngajamento": "alto" ou "medio" ou "baixo",
  "sinaisDeCompra": ["lista de sinais positivos identificados"],
  "objecoes": ["lista de objeções ou preocupações do lead"],
  "tempoResposta": "rapido" ou "normal" ou "lento",
  "estaQuente": boolean (true se lead está pronto para fechar),
  "proximaAcaoSugerida": {
    "acao": "ligar" ou "mensagem" ou "agendar_visita" ou "enviar_opcoes" ou "aguardar",
    "quando": "imediato" ou "em_X_horas" ou "amanha" ou "proxima_semana",
    "mensagemSugerida": "texto da mensagem para enviar",
    "justificativa": "por que essa ação agora"
  },
  "resumoConversa": "resumo executivo em 2-3 linhas",
  "alertas": ["lista de pontos de atenção para o corretor"]
}
`;

      const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash-exp" });
      const result = await model.generateContent(prompt);
      const response = result.response.text();

      let analise;
      try {
        const jsonText = response.replace(/```json\n?/g, "").replace(/```\n?/g, "");
        analise = JSON.parse(jsonText);
      } catch (parseError) {
        console.error("❌ Erro ao parsear resposta:", response);
        throw new HttpsError("internal", "Resposta inválida do Gemini");
      }

      // 3. Salvar análise no lead
      await db.collection("leads").doc(leadId).update({
        analiseConversaIA: analise,
        sentimentoIA: analise.sentimentoGeral,
        estaQuenteIA: analise.estaQuente,
        ultimaAnaliseConversaIA: admin.firestore.Timestamp.now(),
        updatedAt: admin.firestore.Timestamp.now(),
      });

      console.log(`✅ Contexto analisado para lead ${leadId} - Quente: ${analise.estaQuente}`);

      return {
        sucesso: true,
        leadId,
        analise,
        totalInteracoes: historico.length,
      };
    } catch (error: any) {
      console.error("❌ Erro em analisarContextoConversaIA:", error);

      if (error instanceof HttpsError) {
        throw error;
      }

      throw new HttpsError(
        "internal",
        error?.message || "Erro ao analisar contexto"
      );
    }
  }
);