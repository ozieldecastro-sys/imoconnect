import { onCall, HttpsError } from "firebase-functions/v2/https";
import { admin, db } from "./firebase";

import { exigirAutenticacao } from "./auth";
function limparTexto(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  const texto = String(valor).trim();
  return texto === "" ? null : texto;
}

function limparTelefone(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  const telefone = String(valor).replace(/\D/g, "").trim();
  return telefone === "" ? null : telefone;
}

function normalizarNumeroOuNull(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === "") {
    return null;
  }

  const numero = Number(valor);
  return Number.isNaN(numero) ? null : numero;
}

export const criarLead = onCall(
  { region: "us-central1" },
  async (request) => {
    exigirAutenticacao(request);
    try {
      const data = request.data || {};

      // LOG: Payload recebido
      console.log("📥 Payload recebido no backend:", JSON.stringify(data, null, 2));

      // =========================
      // DADOS PRINCIPAIS
      // =========================
      const nome = limparTexto(data.nome);
      const email = limparTexto(data.email);
      const telefone = limparTelefone(data.telefone);
      const tipoInteresse = limparTexto(data.tipoInteresse);
      const subtipoInteresse = limparTexto(data.subtipoInteresse);
      const cidade = limparTexto(data.cidade);
      const bairro = limparTexto(data.bairro);
      const prazo = limparTexto(data.prazo);
      const faixaValor = limparTexto(data.faixaValor);
      const finalidade = limparTexto(data.finalidade);
      const formaPagamento = limparTexto(data.formaPagamento);
      const observacoes = limparTexto(data.observacoes);

      const quartos = normalizarNumeroOuNull(data.quartos);
      const area = normalizarNumeroOuNull(data.area);

      // =========================
      // NOVOS CAMPOS - COMPRA
      // =========================
      const faixaRenda = limparTexto(data.faixaRenda);
      const entradaDisponivel = limparTexto(data.entradaDisponivel);
      const pretendeUsarFgts = limparTexto(data.pretendeUsarFgts);
      const financiamentoAprovado = limparTexto(data.financiamentoAprovado);
      const jaFezAnaliseCredito = limparTexto(data.jaFezAnaliseCredito);

      // =========================
      // NOVOS CAMPOS - ALUGUEL
      // =========================
      const quantidadeMoradores = normalizarNumeroOuNull(data.quantidadeMoradores);
      const possuiPet = limparTexto(data.possuiPet);
      const garantiaLocaticia = limparTexto(data.garantiaLocaticia);

      // =========================
      // NOVOS CAMPOS - VENDA
      // =========================
      const motivoVenda = limparTexto(data.motivoVenda);
      const imovelQuitado = limparTexto(data.imovelQuitado);
      const aceitaFinanciamentoComprador = limparTexto(data.aceitaFinanciamentoComprador);

      // =========================
      // NOVOS CAMPOS - CAPTAÇÃO
      // =========================
      const valorPretendidoAluguel = limparTexto(data.valorPretendidoAluguel);
      const imovelOcupado = limparTexto(data.imovelOcupado);
      const aceitaPet = limparTexto(data.aceitaPet);
      const aceitaCaucao = limparTexto(data.aceitaCaucao);
      const aceitaSeguroFianca = limparTexto(data.aceitaSeguroFianca);

      // =========================
      // VALIDAÇÃO MELHORADA
      // =========================
      const camposObrigatorios = {
        nome,
        telefone,
        cidade,
        bairro,
        tipoInteresse,
      };

      const camposFaltantes = Object.entries(camposObrigatorios)
        .filter(([_, valor]) => !valor)
        .map(([campo]) => campo);

      console.log("🔍 Campos após limpeza:", camposObrigatorios);

      if (camposFaltantes.length > 0) {
        console.error("❌ Validação falhou. Campos faltantes:", camposFaltantes);
        console.error("📋 Payload original recebido:", data);
        
        throw new HttpsError(
          "invalid-argument",
          `Campos obrigatórios ausentes: ${camposFaltantes.join(", ")}. Verifique se todos foram preenchidos corretamente.`
        );
      }

      console.log("✅ Validação OK! Criando lead...");

      /* ==========================================
         SCORE
      ========================================== */

      const pontuacaoTipo: Record<string, number> = {
        compra: 30,
        aluguel: 20,
        venda: 15,
        captacao_locacao: 10,
      };

      const pontuacaoPrazo: Record<string, number> = {
        imediato: 30,
        curto: 20,
        planejando: 10,
        pesquisando: 5,
      };

      const pontuacaoPagamento: Record<string, number> = {
        avista: 25,
        financiamento: 20,
        fgts: 15,
        consorcio: 10,
        permuta: 8,
      };

      const pontuacaoValor: Record<string, number> = {
        acima_1500: 20,
        "800_1500": 15,
        "500_800": 12,
        "300_500": 10,
        "150_300": 8,
        ate_150: 5,
        acima_4000: 20,
        "2500_4000": 15,
        "1500_2500": 12,
        "1000_1500": 10,
        "500_1000": 8,
        ate_500: 5,
        alto_padrao: 20,
        alto_padrao_aluguel: 20,
        nao_sei: 3,
      };

      let score = 0;

      score += pontuacaoTipo[tipoInteresse || ""] || 0;
      score += pontuacaoPrazo[prazo || ""] || 0;
      score += pontuacaoPagamento[formaPagamento || ""] || 0;
      score += pontuacaoValor[faixaValor || ""] || 0;

      const prioridadePool = score + 30;

      /* ==========================================
         CLASSIFICAÇÃO COMERCIAL
      ========================================== */

      let nivelLead = "Oportunidade";
      // precoLead gravado = referencia da tabela Basic; o debito real
      // e calculado na assuncao, conforme o plano do corretor.
      let precoLead = 12;

      if (score >= 80) {
        nivelLead = "Pronto";
        precoLead = 45;
      } else if (score >= 60) {
        nivelLead = "Quente";
        precoLead = 25;
      }

      const agora = admin.firestore.Timestamp.now();

      /* ==========================================
         MODELO DO LEAD
      ========================================== */

      const novoLead = {
        // PRINCIPAIS
        nome,
        email: email || null,
        telefone,
        tipoInteresse,
        subtipoInteresse: subtipoInteresse || null,
        cidade,
        bairro,
        prazo: prazo || null,
        faixaValor: faixaValor || null,
        finalidade: finalidade || null,
        formaPagamento: formaPagamento || null,
        quartos,
        area,
        observacoes: observacoes || null,

        // QUALIFICAÇÃO FINANCEIRA
        faixaRenda: faixaRenda || null,
        entradaDisponivel: entradaDisponivel || null,
        pretendeUsarFgts: pretendeUsarFgts || null,
        financiamentoAprovado: financiamentoAprovado || null,
        jaFezAnaliseCredito: jaFezAnaliseCredito || null,

        // ALUGUEL
        quantidadeMoradores,
        possuiPet: possuiPet || null,
        garantiaLocaticia: garantiaLocaticia || null,

        // VENDA
        motivoVenda: motivoVenda || null,
        imovelQuitado: imovelQuitado || null,
        aceitaFinanciamentoComprador: aceitaFinanciamentoComprador || null,

        // CAPTAÇÃO
        valorPretendidoAluguel: valorPretendidoAluguel || null,
        imovelOcupado: imovelOcupado || null,
        aceitaPet: aceitaPet || null,
        aceitaCaucao: aceitaCaucao || null,
        aceitaSeguroFianca: aceitaSeguroFianca || null,

        // SCORE
        score,
        prioridadePool,
        nivelLead,
        precoLead,

        // STATUS
        status: "disponivel",
        motivoStatus: "lead_novo",
        proximaAcao: "mostrar_no_pool",

        // CONTROLE
        corretorId: null,
        claimedAt: null,
        expiresAt: null,
        quarentenaAt: null,
        quarentenaEndsAt: null,
        dataEntradaPool: agora,
        interesseEncerrado: false,
        corretoresBloqueados: [],
        ciclo: 1,

        // ENQUETE
        enqueteEnviada: false,
        enqueteEnviadaAt: null,
        enqueteRespondida: false,
        enqueteResposta: null,
        tentativasEnquete: 0,
        ultimaTentativaEnqueteAt: null,

        // DATAS
        createdAt: agora,
        updatedAt: agora,
        atualizadoEm: agora,
      };

      const leadRef = await db.collection("leads").add(novoLead);

      console.log("✅ Lead criado com sucesso:", leadRef.id);

      return {
        sucesso: true,
        leadId: leadRef.id,
        score,
        nivelLead,
        precoLead,
        status: "disponivel",
      };
    } catch (error: any) {
      console.error("❌ Erro criarLead:", error);

      if (error instanceof HttpsError) {
        throw error;
      }

      throw new HttpsError(
        "internal",
        error?.message || "Erro ao criar lead"
      );
    }
  }
);