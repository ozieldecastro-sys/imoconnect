import { onCall, HttpsError } from "firebase-functions/v2/https";
import { admin, db } from "./firebase";

import { exigirProprioCorretor } from "./auth";
function getMillisFromFirestoreDate(value: any): number {
  if (!value) return 0;

  if (typeof value.toMillis === "function") {
    return value.toMillis();
  }

  if (typeof value.toDate === "function") {
    return value.toDate().getTime();
  }

  if (typeof value.seconds === "number") {
    return value.seconds * 1000;
  }

  if (typeof value._seconds === "number") {
    return value._seconds * 1000;
  }

  return 0;
}

export const buscarMeusLeads = onCall(
  { region: "us-central1" },
  async (request) => {
    exigirProprioCorretor(request, request.data?.corretorId);
    const { corretorId } = request.data || {};

    if (!corretorId) {
      throw new HttpsError("invalid-argument", "corretorId é obrigatório");
    }

    try {
      const [snapshotCorretorId, snapshotCorretorAtual] = await Promise.all([
        db.collection("leads").where("corretorId", "==", corretorId).get(),
        db.collection("leads").where("corretorAtual", "==", corretorId).get(),
      ]);

      const mapaLeads = new Map<string, any>();

      const adicionarSnapshotNoMapa = (
        snapshot: FirebaseFirestore.QuerySnapshot
      ) => {
        snapshot.forEach((doc) => {
          mapaLeads.set(doc.id, {
            id: doc.id,
            ...doc.data(),
          });
        });
      };

      adicionarSnapshotNoMapa(snapshotCorretorId);
      adicionarSnapshotNoMapa(snapshotCorretorAtual);

      const agoraMs = admin.firestore.Timestamp.now().toMillis();

      const statusPermitidos = new Set([
        "assumido",
        "reservado",
        "em_atendimento",
      ]);

      const leads = Array.from(mapaLeads.values())
        .filter((lead) => {
          const status = String(lead.status || "").toLowerCase();
          const corretorIdLead = lead.corretorId || null;
          const corretorAtualLead = lead.corretorAtual || null;
          const expiresAtMs = getMillisFromFirestoreDate(lead.expiresAt);

          const pertenceAoCorretor =
            corretorIdLead === corretorId || corretorAtualLead === corretorId;

          const statusValido = statusPermitidos.has(status);

          const exclusividadeAtiva = expiresAtMs > agoraMs;

          return pertenceAoCorretor && statusValido && exclusividadeAtiva;
        })
        .sort((a, b) => {
          const tempoA = getMillisFromFirestoreDate(a.assumedAt);
          const tempoB = getMillisFromFirestoreDate(b.assumedAt);
          return tempoB - tempoA;
        })
        .map((data) => ({
          id: data.id,
          nome: data.nome || "",
          telefone: data.telefone || "",
          cidade: data.cidade || "",
          bairro: data.bairro || "",
          tipoInteresse: data.tipoInteresse || data.tipo || "",
          tipoImovel: data.tipoImovel || data.subtipoInteresse || "",
          nivelLead: data.nivelLead || "",
          status: data.status || "",
          statusCRM: data.statusCRM || "novo_atendimento",
          assumedAt: data.assumedAt || null,
          expiresAt: data.expiresAt || null,
        }));

      return leads;
    } catch (error) {
      console.error("Erro buscarMeusLeads:", error);
      throw new HttpsError("internal", "Erro ao buscar meus leads");
    }
  }
);