import { onCall, HttpsError } from "firebase-functions/v2/https";
import { db } from "./firebase";

import { exigirAutenticacao } from "./auth";
export const obterLeadPorId = onCall(
  { region: "us-central1" },
  async (request) => {
    const identidade = exigirAutenticacao(request);
    const { leadId } = request.data || {};

    if (!leadId) {
      throw new HttpsError("invalid-argument", "leadId é obrigatório");
    }

    try {
      const doc = await db.collection("leads").doc(leadId).get();

      if (!doc.exists) {
        throw new HttpsError("not-found", "Lead não encontrado");
      }

      const data = doc.data() || {};
      const dono = data.corretorId || data.corretorAtual || null;

      if (
        !identidade.admin &&
        dono !== identidade.corretorId &&
        data.status !== "disponivel"
      ) {
        throw new HttpsError(
          "permission-denied",
          "Este lead nao pertence a este corretor."
        );
      }

      const historicoSnap = await db
        .collection("historicoAcoes")
        .where("leadId", "==", leadId)
        .get();

      const historico = historicoSnap.docs
        .map((item) => ({ id: item.id, ...item.data() }))
        .sort((a: any, b: any) => {
          const tempoA = a.data?.toMillis ? a.data.toMillis() : 0;
          const tempoB = b.data?.toMillis ? b.data.toMillis() : 0;
          return tempoB - tempoA;
        });

      return {
        id: doc.id,
        ...data,
        historico,
      };
    } catch (error) {
      if (error instanceof HttpsError) {
        throw error;
      }
      console.error("Erro obterLeadPorId:", error);
      throw new HttpsError("internal", "Erro ao obter lead");
    }
  }
);