import { onCall, HttpsError } from "firebase-functions/v2/https";
import { db, admin } from "./firebase";

import { exigirProprioCorretor } from "./auth";
function resolverPlanoEfetivo(
  corretor: any,
  agora: FirebaseFirestore.Timestamp
) {
  const tipoUsuario = String(corretor.tipoUsuario || "corretor").toLowerCase();

  if (tipoUsuario === "admin") {
    return {
      planoEfetivo: "ADMIN",
      planoStatusEfetivo: "ativo",
      expirou: false,
    };
  }

  const planoAtual = String(corretor.plano || "BASIC").toUpperCase();
  const planoStatus = String(corretor.planoStatus || "ativo").toLowerCase();
  const planoExpiraEm = corretor.planoExpiraEm || null;

  if (planoAtual !== "PRO") {
    return {
      planoEfetivo: "BASIC",
      planoStatusEfetivo: planoStatus,
      expirou: false,
    };
  }

  if (planoStatus !== "ativo") {
    return {
      planoEfetivo: "BASIC",
      planoStatusEfetivo: planoStatus,
      expirou: true,
    };
  }

  if (
    planoExpiraEm &&
    typeof planoExpiraEm.toMillis === "function" &&
    planoExpiraEm.toMillis() <= agora.toMillis()
  ) {
    return {
      planoEfetivo: "BASIC",
      planoStatusEfetivo: "vencido",
      expirou: true,
    };
  }

  return {
    planoEfetivo: "PRO",
    planoStatusEfetivo: "ativo",
    expirou: false,
  };
}

function obterHorasExclusividade(planoEfetivo: string): number {
  if (planoEfetivo === "PRO") return 96;
  if (planoEfetivo === "BASIC") return 48;
  return 48;
}


// Regra oficial de precos por categoria e plano:
// Oportunidade: Basic R$ 12 / Pro R$ 7
// Qualificado (Quente): Basic R$ 25 / Pro R$ 15
// Prioritario (Pronto): Basic R$ 45 / Pro R$ 30
function obterPrecoLead(nivelLead: unknown, planoEfetivo: string): number {
  const nivel = String(nivelLead || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  const tabela: Record<string, { basic: number; pro: number }> = {
    oportunidade: { basic: 12, pro: 7 },
    qualificado: { basic: 25, pro: 15 },
    quente: { basic: 25, pro: 15 },
    prioritario: { basic: 45, pro: 30 },
    pronto: { basic: 45, pro: 30 },
  };

  const precos = tabela[nivel] || tabela.oportunidade;
  return planoEfetivo === "PRO" ? precos.pro : precos.basic;
}

export const assumirInteresse = onCall(
  { region: "us-central1" },
  async (request) => {
    exigirProprioCorretor(request, request.data?.corretorId);
    const { leadId, corretorId } = request.data || {};

    if (!leadId || !corretorId) {
      throw new HttpsError(
        "invalid-argument",
        "leadId e corretorId são obrigatórios"
      );
    }

    const corretorRef = db.collection("usuarios").doc(corretorId);
    const leadRef = db.collection("leads").doc(leadId);
    const leadsDisponiveisRef = db.collection("leadsDisponiveis").doc(leadId);

    const agora = admin.firestore.Timestamp.now();

    const resposta = await db.runTransaction(async (transaction) => {
      const corretorSnap = await transaction.get(corretorRef);
      const leadSnap = await transaction.get(leadRef);

      if (!corretorSnap.exists) {
        throw new HttpsError("permission-denied", "Corretor inválido");
      }

      if (!leadSnap.exists) {
        throw new HttpsError("not-found", "Lead não encontrado");
      }

      const corretor = corretorSnap.data() || {};
      const leadAtual = leadSnap.data() || {};

      if (!corretor.ativo) {
        throw new HttpsError("permission-denied", "Corretor inativo");
      }

      const { planoEfetivo, expirou } = resolverPlanoEfetivo(corretor, agora);

      if (expirou) {
        transaction.update(corretorRef, {
          plano: "BASIC",
          planoStatus: "vencido",
          atualizadoEm: agora,
        });
      }

      if (planoEfetivo !== "ADMIN") {
        const statusAtivos = ["assumido", "em_atendimento", "reservado"];
        const consultas = await Promise.all(
          statusAtivos.map((status) =>
            transaction.get(
              db
                .collection("leads")
                .where("corretorId", "==", corretorId)
                .where("status", "==", status)
            )
          )
        );

        const leadIdsAtivos = new Set<string>();

        consultas.forEach((snapshot) => {
          snapshot.forEach((doc) => {
            leadIdsAtivos.add(doc.id);
          });
        });

        const quantidadeLeadsAtivos = leadIdsAtivos.size;
        const limiteAtivo = planoEfetivo === "PRO" ? 10 : 1;

        if (quantidadeLeadsAtivos >= limiteAtivo) {
          throw new HttpsError(
            "failed-precondition",
            planoEfetivo === "BASIC"
              ? "Você já atingiu o limite operacional do plano BASIC. No BASIC é possível manter 1 lead ativo por vez. Faça upgrade para o PRO para ampliar sua capacidade operacional."
              : "Você atingiu o limite de leads ativos do seu plano PRO."
          );
        }
      }

      if (leadAtual.status !== "disponivel") {
        return {
          sucesso: false,
          mensagem: "Lead indisponível",
          corretorAtual: leadAtual.corretorId ?? null,
          expiresAt: leadAtual.expiresAt ?? null,
        };
      }

      const corretoresBloqueados = leadAtual.corretoresBloqueados || [];

      if (corretoresBloqueados.includes(corretorId)) {
        throw new HttpsError(
          "permission-denied",
          "Você já atendeu este lead anteriormente"
        );
      }

      const precoLead = obterPrecoLead(leadAtual.nivelLead, planoEfetivo);
      const saldoAtual = corretor.saldoAtual ?? 0;
      const totalDebitado = corretor.totalDebitado ?? 0;

      let saldoPosterior = saldoAtual;

      if (planoEfetivo !== "ADMIN") {
        if (saldoAtual < precoLead) {
          throw new HttpsError("failed-precondition", "Saldo insuficiente");
        }

        saldoPosterior = saldoAtual - precoLead;

        transaction.update(corretorRef, {
          saldoAtual: saldoPosterior,
          totalDebitado: totalDebitado + precoLead,
          leadsRecebidos: (corretor.leadsRecebidos || 0) + 1,
          atualizadoEm: agora,
        });

        const transacaoRef = db.collection("transacoes").doc();

        transaction.set(transacaoRef, {
          tipo: "debito",
          corretorId,
          leadId,
          valor: precoLead,
          saldoAntes: saldoAtual,
          saldoDepois: saldoPosterior,
          descricao: "Débito por assumir lead",
          criadoEm: agora,
        });
      } else {
        transaction.update(corretorRef, {
          leadsRecebidos: (corretor.leadsRecebidos || 0) + 1,
          atualizadoEm: agora,
        });
      }

      const horasExclusividade = obterHorasExclusividade(planoEfetivo);

      const expiresAt = admin.firestore.Timestamp.fromMillis(
        agora.toMillis() + horasExclusividade * 60 * 60 * 1000
      );

      transaction.update(leadRef, {
        status: "assumido",
        statusCRM: "novo_atendimento",
        corretorId,
        corretorAtual: corretorId,
        claimedAt: agora,
        assumedAt: agora,
        expiresAt,
        dataSaidaPool: agora,
        valorPagoLead: planoEfetivo === "ADMIN" ? 0 : precoLead,
        updatedAt: agora,
        atualizadoEm: agora,
      });

      transaction.delete(leadsDisponiveisRef);

      const historicoRef = leadRef.collection("historico").doc();

      transaction.set(historicoRef, {
        tipo: "assuncao",
        descricao:
          planoEfetivo === "PRO"
            ? "Lead assumido com exclusividade de 96 horas"
            : planoEfetivo === "BASIC"
              ? "Lead assumido com exclusividade de 48 horas"
              : "Lead assumido por administrador",
        corretorId,
        planoEfetivo,
        horasExclusividade,
        precoLead: planoEfetivo === "ADMIN" ? 0 : precoLead,
        createdAt: agora,
      });

      return {
        sucesso: true,
        mensagem: "Lead assumido com sucesso",
        saldoRestante: saldoPosterior,
        precoPago: planoEfetivo === "ADMIN" ? 0 : precoLead,
        expiresAt,
        statusCRM: "novo_atendimento",
        planoEfetivo,
        horasExclusividade,
      };
    });

    return resposta;
  }
);