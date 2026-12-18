import { onRequest } from "firebase-functions/v2/https";
import { db, admin } from "./firebase";

import { WHATSAPP_WEBHOOK_TOKEN, webhookAutorizado } from "./webhookAuth";
export const enviarEnqueteLead = onRequest(
  { secrets: [WHATSAPP_WEBHOOK_TOKEN], region: "us-central1" },
  async (req, res) => {
    if (!webhookAutorizado(req)) { res.status(401).json({ error: "Nao autorizado" }); return; }
    try {
      const { leadId } = req.body || {};

      if (!leadId) {
        res.status(400).json({ error: "leadId é obrigatório" });
        return;
      }

      const leadRef = db.collection("leads").doc(leadId);
      const doc = await leadRef.get();

      if (!doc.exists) {
        res.status(404).json({ error: "Lead não encontrado" });
        return;
      }

      const lead = doc.data() || {};
      const telefone = String(lead.telefone || "").trim();

      if (!telefone) {
        res.status(400).json({ error: "Lead sem telefone" });
        return;
      }

      if (lead.status !== "aguardando_enquete") {
        res.status(400).json({
          error: "Lead não está em aguardando_enquete",
          statusAtual: lead.status || null,
        });
        return;
      }

      const agora = admin.firestore.Timestamp.now();
      const tentativasAtuais = Number(lead.tentativasEnquete || 0);

      const mensagem =
        "Olá! Tudo bem?\n\n" +
        "Você ainda tem interesse no imóvel que cadastrou conosco?\n\n" +
        "Responda com:\n" +
        "SIM ou NÃO";

      await leadRef.update({
        status: "aguardando_enquete",
        motivoStatus: "enquete_preparada",

        enqueteEnviada: true,
        enqueteEnviadaAt: agora,
        enqueteRespondida: false,
        enqueteResposta: null,

        tentativasEnquete: tentativasAtuais + 1,
        ultimaTentativaEnqueteAt: agora,

        proximaAcao: "aguardar_resposta_enquete",

        atualizadoEm: agora,
        updatedAt: agora,

        enqueteEnviadaEm: admin.firestore.FieldValue.delete(),
      });

      res.status(200).json({
        success: true,
        modo: "manual",
        leadId,
        telefone,
        mensagem,
      });
      return;
    } catch (error) {
      console.error("Erro ao preparar enquete manual:", error);
      res.status(500).json({ error: "Erro interno" });
      return;
    }
  }
);