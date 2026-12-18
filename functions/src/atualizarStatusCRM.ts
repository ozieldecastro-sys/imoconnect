import { onCall, HttpsError } from "firebase-functions/v2/https";
import { admin, db } from "./firebase";

import { exigirProprioCorretor } from "./auth";
const ETAPAS_VALIDAS = new Set([
  "novo_atendimento",
  "em_contato",
  "visitou",
  "proposta",
  "fechado",
  "perdido",
]);

const ORDEM_FUNIL = [
  "novo_atendimento",
  "em_contato",
  "visitou",
  "proposta",
  "fechado",
];

export const atualizarStatusCRM = onCall(
  { region: "us-central1" },
  async (request) => {
    exigirProprioCorretor(request, request.data?.corretorId);
    const { leadId, corretorId, novoStatusCRM } = request.data || {};

    if (!leadId || !corretorId || !novoStatusCRM) {
      throw new HttpsError(
        "invalid-argument",
        "leadId, corretorId e novoStatusCRM são obrigatórios"
      );
    }

    const statusNormalizado = String(novoStatusCRM).toLowerCase().trim();

    if (!ETAPAS_VALIDAS.has(statusNormalizado)) {
      throw new HttpsError("invalid-argument", "Status CRM inválido");
    }

    const leadRef = db.collection("leads").doc(leadId);
    const agora = admin.firestore.Timestamp.now();

    const resposta = await db.runTransaction(async (transaction) => {
      const leadSnap = await transaction.get(leadRef);

      if (!leadSnap.exists) {
        throw new HttpsError("not-found", "Lead não encontrado");
      }

      const lead = leadSnap.data() || {};

      const corretorAtual = lead.corretorId || lead.corretorAtual || null;

      if (corretorAtual !== corretorId) {
        throw new HttpsError(
          "permission-denied",
          "Este lead não pertence a este corretor"
        );
      }

      const statusLead = String(lead.status || "").toLowerCase();

      if (!["assumido", "em_atendimento", "reservado"].includes(statusLead)) {
        throw new HttpsError(
          "failed-precondition",
          "Este lead não está em um status operacional ativo"
        );
      }

      const statusAtualCRM = String(
        lead.statusCRM || "novo_atendimento"
      ).toLowerCase();

      if (!ETAPAS_VALIDAS.has(statusAtualCRM)) {
        throw new HttpsError(
          "failed-precondition",
          "Status CRM atual inválido no lead"
        );
      }

      const indoParaPerdido = statusNormalizado === "perdido";
      const indoParaFechado = statusNormalizado === "fechado";

      if (!indoParaPerdido) {
        const indiceAtual = ORDEM_FUNIL.indexOf(statusAtualCRM);
        const indiceNovo = ORDEM_FUNIL.indexOf(statusNormalizado);

        if (indiceNovo === -1) {
          throw new HttpsError(
            "failed-precondition",
            "Transição inválida para o funil principal"
          );
        }

        if (indiceNovo < indiceAtual) {
          throw new HttpsError(
            "failed-precondition",
            "Não é permitido retroceder etapa do CRM"
          );
        }

        if (indiceNovo > indiceAtual + 1) {
          throw new HttpsError(
            "failed-precondition",
            "Só é permitido avançar uma etapa por vez"
          );
        }
      }

      const updateData: Record<string, any> = {
        statusCRM: statusNormalizado,
        atualizadoEm: agora,
        updatedAt: agora,
      };

      if (statusLead === "assumido" && statusNormalizado === "em_contato") {
        updateData.status = "em_atendimento";
      }

      if (indoParaFechado) {
        updateData.status = "fechado";
        updateData.dataFechamento = agora;
      }

      if (indoParaPerdido) {
        updateData.status = "perdido";
        updateData.dataPerda = agora;
      }

      transaction.update(leadRef, updateData);

      const historicoRef = leadRef.collection("historico").doc();

      transaction.set(historicoRef, {
        tipo: "mudanca_status_crm",
        descricao: `Status CRM alterado de ${statusAtualCRM} para ${statusNormalizado}`,
        statusCRMAnterior: statusAtualCRM,
        statusCRMNovo: statusNormalizado,
        corretorId,
        createdAt: agora,
      });

      return {
        sucesso: true,
        mensagem: "Status CRM atualizado com sucesso",
        statusCRMAnterior: statusAtualCRM,
        statusCRMNovo: statusNormalizado,
      };
    });

    return resposta;
  }
);