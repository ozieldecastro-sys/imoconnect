import { onCall, HttpsError } from "firebase-functions/v2/https";
import { db, admin } from "./firebase";

import { exigirAdmin } from "./auth";
interface UpgradePlanoData {
  corretorId: string;
  planoDestino: "PRO";
}

function adicionar12Meses(agora: Date) {
  const vencimento = new Date(agora);
  vencimento.setFullYear(vencimento.getFullYear() + 1);
  return vencimento;
}

export const upgradePlanoCorretor = onCall(
  { region: "us-central1" },
  async (request) => {
    exigirAdmin(request);
    try {
      const { data } = request;
      const { corretorId, planoDestino } = (data || {}) as UpgradePlanoData;

      if (!corretorId) {
        throw new HttpsError(
          "invalid-argument",
          "O corretorId é obrigatório."
        );
      }

      if (!planoDestino || planoDestino !== "PRO") {
        throw new HttpsError(
          "invalid-argument",
          "O planoDestino informado é inválido."
        );
      }

      const usuarioRef = db.collection("usuarios").doc(corretorId);
      const usuarioSnap = await usuarioRef.get();

      if (!usuarioSnap.exists) {
        throw new HttpsError("not-found", "Corretor não encontrado.");
      }

      const usuario = usuarioSnap.data() || {};
      const tipoUsuario = String(usuario.tipoUsuario || "corretor").toLowerCase();
      const planoAtual = String(usuario.plano || "BASIC").toUpperCase();

      if (tipoUsuario === "admin") {
        throw new HttpsError(
          "failed-precondition",
          "Usuário ADMIN não precisa de upgrade para PRO."
        );
      }

      const agoraDate = new Date();
      const agoraTimestamp = admin.firestore.Timestamp.fromDate(agoraDate);
      const vencimentoDate = adicionar12Meses(agoraDate);
      const vencimentoTimestamp = admin.firestore.Timestamp.fromDate(vencimentoDate);

      if (planoAtual === "PRO") {
        const planoExpiraEmAtual = usuario.planoExpiraEm || null;
        const planoStatusAtual = usuario.planoStatus || "ativo";

        return {
          sucesso: true,
          message: "O corretor já está no plano PRO.",
          corretor: {
            id: usuarioSnap.id,
            nome: usuario.nome || "",
            email: usuario.email || "",
            ativo: usuario.ativo !== false,
            plano: "PRO",
            tipoUsuario,
            planoStatus: planoStatusAtual,
            planoIniciadoEm: usuario.planoIniciadoEm || null,
            planoExpiraEm: planoExpiraEmAtual,
            planoOrigem: usuario.planoOrigem || "upgrade_manual",
          },
        };
      }

      await usuarioRef.update({
        plano: "PRO",
        planoStatus: "ativo",
        planoIniciadoEm: agoraTimestamp,
        planoExpiraEm: vencimentoTimestamp,
        planoOrigem: "upgrade_sistema",
        atualizadoEm: agoraTimestamp,
      });

      const usuarioAtualizadoSnap = await usuarioRef.get();
      const usuarioAtualizado = usuarioAtualizadoSnap.data() || {};

      return {
        sucesso: true,
        message: "Upgrade para o plano PRO realizado com sucesso.",
        corretor: {
          id: usuarioAtualizadoSnap.id,
          nome: usuarioAtualizado.nome || "",
          email: usuarioAtualizado.email || "",
          ativo: usuarioAtualizado.ativo !== false,
          plano: "PRO",
          tipoUsuario: String(
            usuarioAtualizado.tipoUsuario || "corretor"
          ).toLowerCase(),
          planoStatus: usuarioAtualizado.planoStatus || "ativo",
          planoIniciadoEm: usuarioAtualizado.planoIniciadoEm || null,
          planoExpiraEm: usuarioAtualizado.planoExpiraEm || null,
          planoOrigem: usuarioAtualizado.planoOrigem || "upgrade_sistema",
        },
      };
    } catch (error: any) {
      console.error("❌ ERRO upgradePlanoCorretor:", error);

      if (error instanceof HttpsError) {
        throw error;
      }

      throw new HttpsError(
        "internal",
        error?.message || "Erro desconhecido ao atualizar o plano."
      );
    }
  }
);