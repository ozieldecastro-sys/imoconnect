import { onSchedule } from "firebase-functions/v2/scheduler";
import { admin, db } from "./firebase";

export const expirarLeads = onSchedule(
  {
    schedule: "every 5 minutes",
    timeZone: "America/Sao_Paulo",
    region: "us-central1",
  },
  async () => {
    const agora = admin.firestore.Timestamp.now();

    console.log("====================================");
    console.log("⏰ CRON EXPIRAR LEADS EXECUTADO");
    console.log("Horário atual:", agora.toDate().toISOString());

    try {
      const snapshot = await db
        .collection("leads")
        .where("expiresAt", "<=", agora)
        .limit(100)
        .get();

      const statusExpiraveis = new Set([
        "assumido",
        "em_atendimento",
        "reservado",
      ]);

      const docsParaExpirar = snapshot.docs.filter((doc) => {
        const data = doc.data();
        const status = String(data.status || "").toLowerCase();
        return statusExpiraveis.has(status);
      });

      console.log("Leads encontrados com expiresAt vencido:", snapshot.size);
      console.log("Leads válidos para expiração:", docsParaExpirar.length);

      if (docsParaExpirar.length === 0) {
        console.log("✅ Nenhum lead para expirar.");
        console.log("====================================");
        return;
      }

      const batch = db.batch();

      docsParaExpirar.forEach((doc) => {
        const data = doc.data();
        const corretorAnterior = data.corretorId || data.corretorAtual || null;

        if (!corretorAnterior) {
          console.log("⚠️ Lead sem corretor, ignorado:", doc.id);
          return;
        }

        console.log("🔁 Expirando lead:", doc.id);
        console.log("Status atual:", data.status);
        console.log("Corretor anterior:", corretorAnterior);

        const quarentenaEndsAt = admin.firestore.Timestamp.fromMillis(
          agora.toMillis() + 6 * 24 * 60 * 60 * 1000
        );

        const updateData = {
          status: "quarentena",
          motivoStatus: "expirou_exclusividade",

          corretorId: null,
          corretorAtual: null,
          claimedAt: null,
          assumedAt: null,
          expiresAt: null,

          dataSaidaAtendimento: agora,

          quarentenaAt: agora,
          quarentenaEndsAt,

          proximaAcao: "aguardar_quarentena",
          updatedAt: agora,
          atualizadoEm: agora,

          corretoresBloqueados:
            admin.firestore.FieldValue.arrayUnion(corretorAnterior),

          ciclo: (data.ciclo || 0) + 1,
        };

        batch.update(doc.ref, updateData);

        const poolRef = db.collection("leadsDisponiveis").doc(doc.id);
        batch.delete(poolRef);

        const historicoRef = doc.ref.collection("historico").doc();

        batch.set(historicoRef, {
          tipo: "expiracao",
          descricao: "Exclusividade expirada automaticamente",
          corretorId: corretorAnterior,
          statusAnterior: data.status || null,
          createdAt: agora,
        });
      });

      await batch.commit();

      console.log("🚀 Leads enviados para quarentena com sucesso.");
      console.log("====================================");
    } catch (error) {
      console.error("❌ ERRO NA EXPIRAÇÃO:", error);
      console.log("====================================");
    }
  }
);