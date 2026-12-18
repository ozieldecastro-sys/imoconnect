import { useMemo, useState } from "react";
import { auth } from "../firebase";

type PlanoAtual = "BASIC" | "PRO" | "ADMIN";
type CheckoutStatus = "idle" | "loading" | "error";

type Corretor = {
  id?: string;
  nome?: string;
  email?: string;
  plano?: string;
  cpf?: string;
  telefone?: string;
  celular?: string;
};

function apenasNumeros(valor?: string) {
  return String(valor || "").replace(/\D/g, "");
}

export default function Planos() {
  const [status, setStatus] = useState<CheckoutStatus>("idle");

  const corretor = useMemo<Corretor | null>(() => {
    try {
      const raw = localStorage.getItem("corretor");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  const planoAtual: PlanoAtual = (() => {
    const p = String(corretor?.plano || "BASIC").toUpperCase();
    if (p === "PRO") return "PRO";
    if (p === "ADMIN") return "ADMIN";
    return "BASIC";
  })();

  async function iniciarCheckout() {
    if (!corretor?.id) {
      alert("Erro: corretor não identificado");
      return;
    }

    setStatus("loading");

    try {
      const idToken = await auth.currentUser?.getIdToken();

      const response = await fetch(
        "https://us-central1-imoconnect-9d71c.cloudfunctions.net/criarCheckoutProAsaas",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken || ""}`,
          },
          body: JSON.stringify({
            data: {
              corretorId: corretor.id,
              plano: "PRO_ANUAL",
              formaPagamento: "avista",
              customerData: {
                name: corretor.nome || "Corretor",
                email: corretor.email || "teste@email.com",
                cpfCnpj: apenasNumeros(corretor.cpf) || "62868776060",
                phone:
                  apenasNumeros(corretor.telefone) ||
                  apenasNumeros(corretor.celular) ||
                  "87999999999",
                address: "Rua Teste",
                addressNumber: "123",
                province: "Centro",
                city: "2611101",
                postalCode: "56300000",
              },
            },
          }),
        }
      );

      const data = await response.json();

      // 🔥 LOG COMPLETO PRA NÃO FICAR NO ESCURO
      console.log("RESPOSTA BACKEND:", data);

      if (!response.ok) {
        console.error("Erro HTTP:", response.status, data);
        throw new Error(
          data?.error?.description ||
          data?.error ||
          data?.message ||
          "Erro ao criar checkout"
        );
      }

      if (!data?.checkoutUrl) {
        console.error("Resposta inválida:", data);
        throw new Error("Checkout não retornou URL");
      }

      window.open(data.checkoutUrl, "_blank");
    } catch (err: any) {
      console.error("ERRO FINAL:", err);
      alert(err.message || "Erro ao gerar checkout");
      setStatus("error");
    }
  }

  const jaEhPro = planoAtual === "PRO" || planoAtual === "ADMIN";

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-8">
      <div className="mx-auto max-w-6xl">

        <button
          onClick={() => window.history.back()}
          className="mb-6 text-sm font-semibold text-slate-600"
        >
          ← Voltar
        </button>

        <div className="rounded-3xl bg-gradient-to-r from-slate-900 to-blue-900 p-8 text-white shadow-xl">
          <h1 className="text-3xl font-bold">
            Cresça com mais acesso e mais conversão
          </h1>

          <p className="mt-3 text-slate-200">
            O plano PRO coloca você na frente dos outros corretores.
          </p>

          <div className="mt-6">
            {!jaEhPro && (
              <button
                onClick={iniciarCheckout}
                className="rounded-2xl bg-white px-6 py-3 font-bold text-slate-900"
              >
                {status === "loading"
                  ? "Carregando..."
                  : "👑 Ativar PRO agora"}
              </button>
            )}

            {jaEhPro && (
              <div className="rounded-xl bg-emerald-500 px-5 py-3 font-bold">
                Você já é PRO
              </div>
            )}
          </div>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">

          <div className="rounded-3xl bg-white p-6 shadow">
            <h2 className="text-xl font-bold">Plano BASIC</h2>
            <ul className="mt-4 space-y-2 text-sm text-slate-600">
              <li>✔ Acesso a todas as categorias de lead</li>
              <li>✔ Até 1 lead ativo por vez</li>
              <li>✔ Exclusividade de 48h</li>
              <li>✔ Menor poder de conversão</li>
            </ul>
          </div>

          <div className="rounded-3xl bg-white p-6 shadow ring-2 ring-blue-600">
            <h2 className="text-xl font-bold">Plano PRO</h2>
            <ul className="mt-4 space-y-2 text-sm text-slate-600">
              <li>🔥 Leads Prontos, Quentes e Oportunidade</li>
              <li>🔥 96h de exclusividade</li>
              <li>🔥 Até 10 leads ativos simultaneamente</li>
              <li>🔥 Muito mais conversão</li>
            </ul>

            {!jaEhPro && (
              <button
                onClick={iniciarCheckout}
                className="mt-6 w-full rounded-2xl bg-blue-600 py-3 font-bold text-white"
              >
                Ativar PRO
              </button>
            )}
          </div>
        </div>

        {!jaEhPro && (
          <div className="mt-10 rounded-3xl bg-white p-6 text-center shadow">
            <h3 className="text-xl font-bold">
              Quem chega primeiro, fecha primeiro
            </h3>

            <p className="mt-2 text-slate-600">
              O PRO te coloca na frente da concorrência.
            </p>

            <button
              onClick={iniciarCheckout}
              className="mt-6 rounded-2xl bg-slate-900 px-6 py-3 font-bold text-white"
            >
              👑 Quero ser PRO
            </button>
          </div>
        )}
      </div>
    </div>
  );
}