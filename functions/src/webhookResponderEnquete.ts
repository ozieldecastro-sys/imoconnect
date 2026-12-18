import { onRequest } from "firebase-functions/v2/https";
import { db, admin } from "./firebase";

import { WHATSAPP_WEBHOOK_TOKEN, webhookAutorizado } from "./webhookAuth";
function normalizarMensagem(mensagem: string): "SIM" | "NAO" | null {
  const texto = String(mensagem || "")
    .trim()
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (texto === "SIM") return "SIM";
  if (texto === "NAO") return "NAO";

  return null;
}

export const webhookResponderEnquete = onRequest(
  { secrets: [WHATSAPP_WEBHOOK_TOKEN], region: "us-central1" },
  async (req, res) => {
    if (!webhookAutorizado(req)) { res.status(401).json({ error: "Nao autorizado" }); return; }
    try {
      const { leadId, mensagem } = req.body || {};

      if (!leadId || !mensagem) {
        res.status(400).json({ error: "leadId e mensagem são obrigatórios" });
        return;
      }

      const resposta = normalizarMensagem(mensagem);

      if (!resposta) {
        res.status(400).json({ error: "Resposta inválida. Use SIM ou NAO." });
        return;
      }

      const leadRef = db.collection("leads").doc(leadId);
      const doc = await leadRef.get();

      if (!doc.exists) {
        res.status(404).json({ error: "Lead não encontrado" });
        return;
      }

      const lead = doc.data() || {};

      if (lead.status !== "aguardando_enquete") {
        res.status(400).json({
          error: "Lead não está em aguardando_enquete",
          statusAtual: lead.status || null,
        });
        return;
      }

      const agora = admin.firestore.Timestamp.now();
      const batch = db.batch();

      if (resposta === "SIM") {
        batch.update(leadRef, {
          status: "disponivel",
          motivoStatus: "respondeu_sim_enquete",
          proximaAcao: "mostrar_no_pool",

          corretorId: null,
          corretorAtual: null,
          claimedAt: null,
          assumedAt: null,
          expiresAt: null,

          quarentenaAt: null,
          quarentenaEndsAt: null,

          enqueteRespondida: true,
          enqueteResposta: "SIM",

          dataEntradaPool: agora,

          atualizadoEm: agora,
          updatedAt: agora,
        });

        const historicoRef = leadRef.collection("historico").doc();
        batch.set(historicoRef, {
          tipo: "resposta_enquete",
          descricao: "Lead respondeu SIM e voltou para o pool",
          resposta: "SIM",
          createdAt: agora,
        });

        await batch.commit();

        res.status(200).json({
          success: true,
          novoStatus: "disponivel",
          motivoStatus: "respondeu_sim_enquete",
          proximaAcao: "mostrar_no_pool",
        });
        return;
      }

      batch.update(leadRef, {
        status: "encerrado",
        motivoStatus: "respondeu_nao_enquete",
        proximaAcao: "arquivar",

        corretorId: null,
        corretorAtual: null,
        claimedAt: null,
        assumedAt: null,
        expiresAt: null,

        quarentenaAt: null,
        quarentenaEndsAt: null,

        enqueteRespondida: true,
        enqueteResposta: "NAO",
        interesseEncerrado: true,

        atualizadoEm: agora,
        updatedAt: agora,
      });

      const historicoRef = leadRef.collection("historico").doc();
      batch.set(historicoRef, {
        tipo: "resposta_enquete",
        descricao: "Lead respondeu NAO e foi encerrado",
        resposta: "NAO",
        createdAt: agora,
      });

      await batch.commit();

      res.status(200).json({
        success: true,
        novoStatus: "encerrado",
        motivoStatus: "respondeu_nao_enquete",
        proximaAcao: "arquivar",
      });
      return;
    } catch (error) {
      console.error("Erro no webhookResponderEnquete:", error);
      res.status(500).json({ error: "Erro interno" });
      return;
    }
  }
);