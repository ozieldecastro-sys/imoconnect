import { onCall, HttpsError } from "firebase-functions/v2/https";
import { db, admin } from "./firebase";

import { exigirAdmin } from "./auth";
export const normalizarLeadsAntigos = onCall(
  { region: "us-central1" },
  async (request) => {
    exigirAdmin(request);
    try {
      const snapshot = await db.collection("leads").get();

      if (snapshot.empty) {
        return {
          success: true,
          totalLeads: 0,
          totalAtualizados: 0,
          mensagem: "Nenhum lead encontrado para normalização.",
        };
      }

      let batch = db.batch();
      let operacoesNoBatch = 0;

      let totalLeads = 0;
      let totalAtualizados = 0;

      const agora = admin.firestore.Timestamp.now();
      const DELETE_FIELD = admin.firestore.FieldValue.delete();

      for (const doc of snapshot.docs) {
        totalLeads++;

        const lead = doc.data();
        const updateData: Record<string, any> = {};
        let precisaAtualizar = false;

        // =====================================================
        // 1) NORMALIZAR corretoresBloqueados
        // =====================================================
        if (Array.isArray(lead.corretoresBloqueados)) {
          const arrayNormalizado = lead.corretoresBloqueados
            .filter((item: any) => item !== null && item !== undefined)
            .map((item: any) => String(item).trim())
            .filter((item: string) => item !== "" && item !== "[]");

          const arrayOriginal = JSON.stringify(lead.corretoresBloqueados);
          const arrayNovo = JSON.stringify(arrayNormalizado);

          if (arrayOriginal !== arrayNovo) {
            updateData.corretoresBloqueados = arrayNormalizado;
            precisaAtualizar = true;
          }
        } else if (typeof lead.corretoresBloqueados === "string") {
          const valor = lead.corretoresBloqueados.trim();

          if (valor === "" || valor === "[]") {
            updateData.corretoresBloqueados = [];
          } else {
            updateData.corretoresBloqueados = [valor];
          }

          precisaAtualizar = true;
        } else if (
          lead.corretoresBloqueados === null ||
          lead.corretoresBloqueados === undefined
        ) {
          updateData.corretoresBloqueados = [];
          precisaAtualizar = true;
        } else {
          updateData.corretoresBloqueados = [];
          precisaAtualizar = true;
        }

        // =====================================================
        // 2) NORMALIZAR prioridadePool
        // =====================================================
        if (typeof lead.prioridadePool === "number") {
          // já está correto
        } else if (typeof lead.prioridadePool === "string") {
          const numeroConvertido = Number(lead.prioridadePool);

          updateData.prioridadePool = Number.isNaN(numeroConvertido)
            ? 0
            : numeroConvertido;
          precisaAtualizar = true;
        } else if (
          lead.prioridadePool === null ||
          lead.prioridadePool === undefined
        ) {
          updateData.prioridadePool = 0;
          precisaAtualizar = true;
        } else {
          updateData.prioridadePool = 0;
          precisaAtualizar = true;
        }

        // =====================================================
        // 3) MIGRAR corretorAtual -> corretorId
        // =====================================================
        if (!lead.corretorId && lead.corretorAtual) {
          updateData.corretorId = lead.corretorAtual;
          precisaAtualizar = true;
        }

        // =====================================================
        // 4) MIGRAR assumedAt -> claimedAt
        // =====================================================
        if (!lead.claimedAt && lead.assumedAt) {
          updateData.claimedAt = lead.assumedAt;
          precisaAtualizar = true;
        }

        // =====================================================
        // 5) MIGRAR criadoEm -> createdAt
        // =====================================================
        if (!lead.createdAt && lead.criadoEm) {
          updateData.createdAt = lead.criadoEm;
          precisaAtualizar = true;
        }

        // =====================================================
        // 6) REMOVER CAMPOS LEGADOS
        // =====================================================
        if (Object.prototype.hasOwnProperty.call(lead, "corretorAtual")) {
          updateData.corretorAtual = DELETE_FIELD;
          precisaAtualizar = true;
        }

        if (Object.prototype.hasOwnProperty.call(lead, "assumedAt")) {
          updateData.assumedAt = DELETE_FIELD;
          precisaAtualizar = true;
        }

        if (Object.prototype.hasOwnProperty.call(lead, "criadoEm")) {
          updateData.criadoEm = DELETE_FIELD;
          precisaAtualizar = true;
        }

        if (Object.prototype.hasOwnProperty.call(lead, "lockUntil")) {
          updateData.lockUntil = DELETE_FIELD;
          precisaAtualizar = true;
        }

        // =====================================================
        // 7) ATUALIZAR TIMESTAMPS
        // =====================================================
        if (precisaAtualizar) {
          updateData.updatedAt = agora;
          updateData.atualizadoEm = agora;

          batch.update(doc.ref, updateData);
          operacoesNoBatch++;
          totalAtualizados++;
        }

        // =====================================================
        // 8) COMMIT EM LOTES
        // =====================================================
        if (operacoesNoBatch >= 400) {
          await batch.commit();
          batch = db.batch();
          operacoesNoBatch = 0;
        }
      }

      if (operacoesNoBatch > 0) {
        await batch.commit();
      }

      return {
        success: true,
        totalLeads,
        totalAtualizados,
        mensagem: "Normalização concluída com sucesso.",
      };
    } catch (error: any) {
      console.error("Erro ao normalizar leads antigos:", error);

      throw new HttpsError(
        "internal",
        error?.message || "Erro ao normalizar leads antigos."
      );
    }
  }
);