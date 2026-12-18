import { useEffect, useMemo, useState } from "react";
import { httpsCallable } from "firebase/functions";
import { functions } from "../firebase";
import { useNavigate } from "react-router-dom";

type FirestoreDateLike =
  | { toDate?: () => Date; toMillis?: () => number }
  | { seconds?: number; nanoseconds?: number }
  | { _seconds?: number; _nanoseconds?: number }
  | null
  | undefined;

type Transacao = {
  id: string;
  tipo: "credito" | "debito";
  valor: number;
  descricao: string;
  createdAt?: FirestoreDateLike;
  criadoEm?: FirestoreDateLike;
};

function getDateFromFirestore(value?: FirestoreDateLike): Date | null {
  if (!value) return null;

  if (typeof (value as any).toDate === "function") {
    return (value as any).toDate();
  }

  if (typeof (value as any).toMillis === "function") {
    return new Date((value as any).toMillis());
  }

  if (typeof (value as any).seconds === "number") {
    return new Date((value as any).seconds * 1000);
  }

  if (typeof (value as any)._seconds === "number") {
    return new Date((value as any)._seconds * 1000);
  }

  return null;
}

function formatarData(timestamp?: FirestoreDateLike) {
  const data = getDateFromFirestore(timestamp);
  if (!data) return "—";
  return data.toLocaleString("pt-BR");
}

function formatarMoeda(valor: number) {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export default function Extrato() {
  const [saldo, setSaldo] = useState(0);
  const [totalCreditado, setTotalCreditado] = useState(0);
  const [totalDebitado, setTotalDebitado] = useState(0);
  const [transacoes, setTransacoes] = useState<Transacao[]>([]);
  const [loading, setLoading] = useState(true);

  const navigate = useNavigate();

  const corretorNome = useMemo(() => {
    try {
      const stored = localStorage.getItem("corretor");
      if (!stored) return "Corretor";
      const corretor = JSON.parse(stored);
      return corretor?.nome || "Corretor";
    } catch {
      return "Corretor";
    }
  }, []);

  useEffect(() => {
    const stored = localStorage.getItem("corretor");

    if (!stored) {
      navigate("/login");
      return;
    }

    const corretor = JSON.parse(stored);
    carregarExtrato(corretor.id);
  }, [navigate]);

  async function carregarExtrato(corretorId: string) {
    try {
      const obterExtrato = httpsCallable(functions, "obterExtratoFinanceiro");
      const response: any = await obterExtrato({ corretorId });
      const data = response.data;

      setSaldo(Number(data.saldoAtual || 0));
      setTotalCreditado(Number(data.totalCreditado || 0));
      setTotalDebitado(Number(data.totalDebitado || 0));
      setTransacoes(Array.isArray(data.transacoes) ? data.transacoes : []);
    } catch (error) {
      console.error("Erro ao carregar extrato:", error);
      alert("Erro ao carregar extrato.");
    } finally {
      setLoading(false);
    }
  }

  const quantidadeTransacoes = transacoes.length;

  if (loading) {
    return (
      <div className="min-h-screen bg-[linear-gradient(180deg,#eaf2ff_0%,#f8fafc_220px,#f8fafc_100%)] px-4 py-10">
        <div className="mx-auto w-full max-w-[1180px]">
          <div className="rounded-[24px] border border-slate-200 bg-white px-6 py-5 text-sm font-semibold text-slate-700 shadow-[0_10px_28px_rgba(15,23,42,0.05)]">
            Carregando extrato...
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#eaf2ff_0%,#f8fafc_220px,#f8fafc_100%)] px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-8">
      <div className="mx-auto w-full max-w-[1180px]">
        <section className="relative mb-6 overflow-hidden rounded-[26px] bg-[linear-gradient(135deg,#0f172a_0%,#1e3a8a_58%,#2563eb_100%)] px-6 py-7 text-white shadow-[0_22px_54px_rgba(15,23,42,0.22)] sm:px-8 sm:py-8">
          <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-white/10 blur-xl" />

          <div className="relative z-10 grid gap-8 lg:grid-cols-[1.25fr_0.8fr]">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-semibold text-emerald-100 backdrop-blur">
                💰 Painel financeiro
              </div>

              <h1 className="mt-5 text-3xl font-black tracking-[-0.03em] sm:text-4xl">
                Controle financeiro claro da sua operação
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-200 sm:text-base">
                Acompanhe seu saldo, visualize entradas e saídas e tenha mais
                segurança para decidir quando abastecer a conta e continuar
                operando com tranquilidade dentro do ImoConnect.
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  onClick={() => navigate("/")}
                  className="inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-extrabold text-slate-900 shadow-[0_10px_20px_rgba(15,23,42,0.15)] transition hover:opacity-95"
                >
                  Voltar para o dashboard
                </button>

                <button
                  onClick={() => navigate("/meus-leads")}
                  className="inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-extrabold text-white transition hover:bg-white/15"
                >
                  Ir para Meus Leads
                </button>
              </div>
            </div>

            <div className="rounded-[24px] border border-white/10 bg-white/10 p-6 backdrop-blur">
              <p className="text-sm font-semibold text-emerald-100">
                Conta de {corretorNome}
              </p>

              <p className="mt-2 text-sm leading-6 text-slate-200">
                Visão consolidada do seu financeiro dentro da plataforma.
              </p>

              <div className="mt-5 rounded-[20px] border border-white/10 bg-white/10 p-5">
                <p className="text-sm font-semibold text-emerald-100">
                  Saldo disponível agora
                </p>
                <h2 className="mt-2 text-3xl font-black tracking-[-0.03em]">
                  {formatarMoeda(saldo)}
                </h2>
                <p className="mt-2 text-xs font-medium text-slate-200">
                  Use esse saldo para continuar assumindo leads na plataforma.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="mb-6 grid gap-4 md:grid-cols-3">
          <div className="rounded-[20px] border border-slate-200 bg-white p-6 shadow-[0_10px_28px_rgba(15,23,42,0.05)]">
            <p className="text-sm font-bold text-slate-500">Saldo atual</p>
            <h3 className="mt-3 text-3xl font-black tracking-[-0.03em] text-slate-900">
              {formatarMoeda(saldo)}
            </h3>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Valor disponível para manter sua operação ativa.
            </p>
          </div>

          <div className="rounded-[20px] border border-slate-200 bg-white p-6 shadow-[0_10px_28px_rgba(15,23,42,0.05)]">
            <p className="text-sm font-bold text-slate-500">Total creditado</p>
            <h3 className="mt-3 text-3xl font-black tracking-[-0.03em] text-emerald-600">
              {formatarMoeda(totalCreditado)}
            </h3>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Soma de todas as entradas registradas na sua conta.
            </p>
          </div>

          <div className="rounded-[20px] border border-slate-200 bg-white p-6 shadow-[0_10px_28px_rgba(15,23,42,0.05)]">
            <p className="text-sm font-bold text-slate-500">Total debitado</p>
            <h3 className="mt-3 text-3xl font-black tracking-[-0.03em] text-red-600">
              {formatarMoeda(totalDebitado)}
            </h3>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Soma de todos os débitos gerados pela sua operação.
            </p>
          </div>
        </section>

        <section className="rounded-[22px] border border-slate-200 bg-white p-6 shadow-[0_14px_34px_rgba(15,23,42,0.06)]">
          <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-2xl font-black tracking-[-0.03em] text-slate-900">
                Histórico de transações
              </h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">
                Acompanhe entradas e saídas que movimentaram seu saldo dentro da
                plataforma.
              </p>
            </div>

            <div className="inline-flex items-center rounded-full bg-slate-100 px-4 py-2 text-sm font-bold text-slate-700">
              {quantidadeTransacoes} transaç
              {quantidadeTransacoes === 1 ? "ão" : "ões"}
            </div>
          </div>

          {transacoes.length === 0 ? (
            <div className="rounded-[22px] border border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center">
              <p className="text-lg font-bold text-slate-700">
                Nenhuma transação encontrada
              </p>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                Assim que houver movimentações financeiras, elas aparecerão aqui.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {transacoes.map((t) => {
                const dataTransacao = t.createdAt || t.criadoEm;
                const isCredito = t.tipo === "credito";

                return (
                  <div
                    key={t.id}
                    className="rounded-[22px] border border-slate-200 bg-slate-50 p-5 transition hover:bg-white"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-3">
                          <span
                            className={`inline-flex rounded-full px-3 py-1 text-xs font-black ${
                              isCredito
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-red-100 text-red-700"
                            }`}
                          >
                            {isCredito ? "CRÉDITO" : "DÉBITO"}
                          </span>

                          <span className="text-xs font-semibold text-slate-500">
                            {formatarData(dataTransacao)}
                          </span>
                        </div>

                        <h3 className="mt-3 text-lg font-black tracking-[-0.02em] text-slate-900">
                          {t.descricao || "Transação"}
                        </h3>

                        <p className="mt-1 text-sm leading-6 text-slate-600">
                          Movimentação registrada no extrato financeiro da sua conta.
                        </p>
                      </div>

                      <div className="shrink-0">
                        <div
                          className={`rounded-2xl px-4 py-3 text-right ${
                            isCredito
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          <p className="text-xs font-extrabold uppercase tracking-wide">
                            Valor
                          </p>
                          <p className="mt-1 text-xl font-black tracking-[-0.02em]">
                            {isCredito ? "+" : "-"} {formatarMoeda(t.valor)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}