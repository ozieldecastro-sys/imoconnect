import { onSchedule } from "firebase-functions/v2/scheduler";
import { db, admin } from "./firebase";

export const expirarPlanosVencidos = onSchedule(
  {
    region: "us-central1",
    schedule: "every 24 hours",
    timeZone: "America/Sao_Paulo",
  },
  async () => {
    const agora = admin.firestore.Timestamp.now();

    try {
      console.log("⏳ Iniciando verificação de planos vencidos...");

      const snapshot = await db
        .collection("usuarios")
        .where("plano", "==", "PRO")
        .get();

      if (snapshot.empty) {
        console.log("✅ Nenhum usuário PRO encontrado para verificar.");
        return;
      }

      let totalVerificados = 0;
      let totalExpirados = 0;

      const batch = db.batch();

      snapshot.docs.forEach((docSnap) => {
        totalVerificados++;

        const usuario = docSnap.data() || {};
        const planoExpiraEm = usuario.planoExpiraEm || null;

        if (
          planoExpiraEm &&
          typeof planoExpiraEm.toMillis === "function" &&
          planoExpiraEm.toMillis() <= agora.toMillis()
        ) {
          batch.update(docSnap.ref, {
            plano: "BASIC",
            planoStatus: "vencido",
            atualizadoEm: agora,
          });

          totalExpirados++;
        }
      });

      if (totalExpirados > 0) {
        await batch.commit();
      }

      console.log("✅ Verificação concluída com sucesso.");
      console.log("📊 Total verificados:", totalVerificados);
      console.log("📉 Total expirados:", totalExpirados);
    } catch (error: any) {
      console.error("❌ ERRO expirarPlanosVencidos:", error);
      throw error;
    }
  }
);