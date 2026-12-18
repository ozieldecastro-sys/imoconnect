import { onCall, HttpsError } from "firebase-functions/v2/https";
import { admin, db } from "./firebase";
import { exigirAutenticacao } from "./auth";

/**
 * Registra uma acao do corretor no historico do lead e, se informado,
 * atualiza a data do proximo contato. Somente o corretor dono do lead
 * (ou um administrador) pode registrar.
 */
export const registrarAcaoLead = onCall(
  { region: "us-central1" },
  async (request) => {
    const identidade = exigirAutenticacao(request);
    const { leadId, tipo, observacoes, proximoContato } = request.data || {};

    if (!leadId || !tipo || !observacoes) {
      throw new HttpsError(
        "invalid-argument",
        "leadId, tipo e observacoes sao obrigatorios."
      );
    }

    const leadRef = db.collection("leads").doc(String(leadId));
    const leadSnap = await leadRef.get();

    if (!leadSnap.exists) {
      throw new HttpsError("not-found", "Lead nao encontrado.");
    }

    const lead = leadSnap.data() || {};
    const dono = lead.corretorId || lead.corretorAtual || null;

    if (!identidade.admin && dono !== identidade.corretorId) {
      throw new HttpsError(
        "permission-denied",
        "Este lead nao pertence a este corretor."
      );
    }

    const corretorSnap = await db
      .collection("usuarios")
      .doc(identidade.corretorId)
      .get();
    const corretorNome = corretorSnap.data()?.nome || "";

    const agora = admin.firestore.Timestamp.now();

    await db.collection("historicoAcoes").add({
      leadId: String(leadId),
      corretorId: identidade.corretorId,
      corretorNome,
      tipo: String(tipo),
      observacoes: String(observacoes),
      data: agora,
    });

    if (proximoContato) {
      const dataProximoContato = new Date(proximoContato);

      if (!Number.isNaN(dataProximoContato.getTime())) {
        await leadRef.update({
          proximoContato:
            admin.firestore.Timestamp.fromDate(dataProximoContato),
          atualizadoEm: agora,
        });
      }
    }

    return { sucesso: true };
  }
);
