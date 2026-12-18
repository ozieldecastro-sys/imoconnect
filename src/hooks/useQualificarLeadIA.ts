import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import { functions } from "../firebase";

interface ResultadoQualificacao {
  score: number;
  categoria: string;
  motivacoes: string[];
  objecoes: string[];
  recomendacoes: string[];
}

/**
 * Qualificacao com IA sempre pelo backend: a chave do Gemini fica no
 * servidor (secret), nunca no navegador.
 */
export function useQualificarLeadIA() {
  const [qualificando, setQualificando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoQualificacao | null>(null);
  const [erro, setErro] = useState("");

  async function qualificar(leadId: string) {
    setQualificando(true);
    setErro("");
    setResultado(null);

    try {
      const obterLead = httpsCallable(functions, "obterLeadPorId");
      const respostaLead: any = await obterLead({ leadId });
      const lead = respostaLead.data;

      if (!lead) {
        throw new Error("Lead não encontrado");
      }

      const qualificarFunction = httpsCallable(
        functions,
        "qualificarLeadComIA"
      );
      const resposta: any = await qualificarFunction({
        leadId,
        dados: lead,
      });

      const analise = resposta.data?.analise || {};

      setResultado({
        score: Number(analise.score || 0),
        categoria:
          analise.temperatura === "quente"
            ? "Lead Quente"
            : analise.temperatura === "morno"
              ? "Lead Morno"
              : "Lead Frio",
        motivacoes: analise.pontosFavoraveis || [],
        objecoes: analise.pontosAtencao || [],
        recomendacoes: analise.proximaAcao ? [analise.proximaAcao] : [],
      });
    } catch (error: any) {
      console.error("Erro ao qualificar lead com IA:", error);
      setErro(error.message || "Erro desconhecido ao qualificar lead");
    } finally {
      setQualificando(false);
    }
  }

  return { qualificar, qualificando, resultado, erro };
}
