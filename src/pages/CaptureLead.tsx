import { useEffect, useMemo, useState } from "react";
import { db, functions } from "../firebase";
import {
  collection,
  query,
  where,
  getDocs,
  DocumentData,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { useNavigate } from "react-router-dom";

type TipoLead = "compra" | "aluguel" | "venda" | "captacao_locacao";
type PrazoLead = "imediato" | "curto" | "planejando" | "pesquisando";
type CidadeLead = "Juazeiro" | "Petrolina" | "";

type SubtipoOption = {
  label: string;
  value: string;
};

type Option = {
  label: string;
  value: string;
};

const SUBTIPOS: Record<TipoLead, SubtipoOption[]> = {
  compra: [
    { label: "Casa", value: "casa_bairro" },
    { label: "Casa em condomínio", value: "casa_condominio" },
    { label: "Apartamento", value: "apartamento" },
    { label: "Terreno residencial", value: "terreno_residencial" },
    { label: "Terreno em condomínio", value: "terreno_condominio" },
    { label: "Sala comercial", value: "sala_comercial" },
    { label: "Ponto comercial", value: "ponto_comercial" },
    { label: "Galpão", value: "galpao" },
    { label: "Chácara", value: "chacara" },
    { label: "Fazenda", value: "fazenda" },
  ],
  aluguel: [
    { label: "Casa", value: "casa_aluguel" },
    { label: "Apartamento", value: "apartamento_aluguel" },
    { label: "Kitnet", value: "kitnet_aluguel" },
    { label: "Sala comercial", value: "sala_comercial_aluguel" },
    { label: "Galpão", value: "galpao_aluguel" },
  ],
  venda: [
    { label: "Casa", value: "casa_venda" },
    { label: "Apartamento", value: "apartamento_venda" },
    { label: "Terreno", value: "terreno_venda" },
    { label: "Sala comercial", value: "sala_comercial_venda" },
    { label: "Galpão", value: "galpao_venda" },
    { label: "Chácara", value: "chacara_venda" },
  ],
  captacao_locacao: [
    { label: "Casa para locação", value: "casa_locacao" },
    { label: "Apartamento para locação", value: "apartamento_locacao" },
    { label: "Kitnet para locação", value: "kitnet_locacao" },
    { label: "Sala comercial", value: "sala_comercial_locacao" },
    { label: "Galpão", value: "galpao_locacao" },
  ],
};

const FAIXA_VALOR_VENDA: Option[] = [
  { label: "Até R$ 150.000", value: "ate_150" },
  { label: "R$ 150.000 – 300.000", value: "150_300" },
  { label: "R$ 300.000 – 500.000", value: "300_500" },
  { label: "R$ 500.000 – 800.000", value: "500_800" },
  { label: "R$ 800.000 – 1.500.000", value: "800_1500" },
  { label: "Acima de R$ 1.500.000", value: "acima_1500" },
  { label: "Alto padrão", value: "alto_padrao" },
  { label: "Ainda não sei", value: "nao_sei" },
];

const FAIXA_VALOR_ALUGUEL: Option[] = [
  { label: "Até R$ 500", value: "ate_500" },
  { label: "R$ 500 – 1.000", value: "500_1000" },
  { label: "R$ 1.000 – 1.500", value: "1000_1500" },
  { label: "R$ 1.500 – 2.500", value: "1500_2500" },
  { label: "R$ 2.500 – 4.000", value: "2500_4000" },
  { label: "Acima de R$ 4.000", value: "acima_4000" },
  { label: "Alto padrão", value: "alto_padrao_aluguel" },
  { label: "Ainda não sei", value: "nao_sei" },
];

const FINALIDADE_OPTIONS: Option[] = [
  { label: "Morar", value: "morar" },
  { label: "Investir", value: "investir" },
  { label: "Abrir empresa", value: "empresa" },
  { label: "Construir", value: "construir" },
];

const FORMA_PAGAMENTO_OPTIONS: Option[] = [
  { label: "Financiamento", value: "financiamento" },
  { label: "À vista", value: "avista" },
  { label: "FGTS", value: "fgts" },
  { label: "Carta de crédito (consórcio)", value: "consorcio" },
  { label: "Permuta", value: "permuta" },
];

const QUARTOS_OPTIONS: Option[] = [
  { label: "1 quarto", value: "1" },
  { label: "2 quartos", value: "2" },
  { label: "3 quartos", value: "3" },
  { label: "4 quartos", value: "4" },
  { label: "5 ou mais", value: "5" },
];

const AREA_OPTIONS: Option[] = [
  { label: "Até 200 m²", value: "ate_200" },
  { label: "200 a 500 m²", value: "200_500" },
  { label: "500 a 1.000 m²", value: "500_1000" },
  { label: "1.000 a 5.000 m²", value: "1000_5000" },
  { label: "Acima de 5.000 m²", value: "acima_5000" },
];

const FAIXA_RENDA_OPTIONS: Option[] = [
  { label: "Até R$ 2.000", value: "ate_2000" },
  { label: "R$ 2.000 a R$ 4.000", value: "2000_4000" },
  { label: "R$ 4.000 a R$ 8.000", value: "4000_8000" },
  { label: "R$ 8.000 a R$ 15.000", value: "8000_15000" },
  { label: "Acima de R$ 15.000", value: "acima_15000" },
  { label: "Prefiro não informar", value: "nao_informar" },
];

const ENTRADA_OPTIONS: Option[] = [
  { label: "Não possui entrada no momento", value: "sem_entrada" },
  { label: "Até R$ 10.000", value: "ate_10000" },
  { label: "R$ 10.000 a R$ 30.000", value: "10000_30000" },
  { label: "R$ 30.000 a R$ 60.000", value: "30000_60000" },
  { label: "R$ 60.000 a R$ 100.000", value: "60000_100000" },
  { label: "Acima de R$ 100.000", value: "acima_100000" },
];

const MORADORES_OPTIONS: Option[] = [
  { label: "1 pessoa", value: "1" },
  { label: "2 pessoas", value: "2" },
  { label: "3 pessoas", value: "3" },
  { label: "4 pessoas", value: "4" },
  { label: "5 ou mais", value: "5_mais" },
];

const GARANTIA_LOCATICIA_OPTIONS: Option[] = [
  { label: "Fiador", value: "fiador" },
  { label: "Caução de 1 aluguel", value: "caucao_1x" },
  { label: "Caução de 2 aluguéis", value: "caucao_2x" },
  { label: "Caução de 3 aluguéis", value: "caucao_3x" },
  { label: "Seguro fiança", value: "seguro_fianca" },
  { label: "Título de capitalização", value: "titulo_capitalizacao" },
  { label: "Ainda não sei", value: "ainda_nao_sei" },
];

const MOTIVO_VENDA_OPTIONS: Option[] = [
  { label: "Preciso vender com urgência", value: "urgencia" },
  { label: "Mudança de cidade", value: "mudanca_cidade" },
  { label: "Troca por imóvel maior", value: "troca_maior" },
  { label: "Troca por imóvel menor", value: "troca_menor" },
  { label: "Investimento", value: "investimento" },
  { label: "Outro motivo", value: "outro" },
];

const VALOR_PRETENDIDO_ALUGUEL_OPTIONS: Option[] = [
  { label: "Até R$ 800", value: "ate_800" },
  { label: "R$ 800 a R$ 1.500", value: "800_1500" },
  { label: "R$ 1.500 a R$ 2.500", value: "1500_2500" },
  { label: "R$ 2.500 a R$ 4.000", value: "2500_4000" },
  { label: "Acima de R$ 4.000", value: "acima_4000" },
  { label: "Ainda vou definir", value: "ainda_vou_definir" },
];

function formatarTelefone(valor: string) {
  const numeros = valor.replace(/\D/g, "").slice(0, 11);

  if (numeros.length <= 2) return numeros;
  if (numeros.length <= 7) return `(${numeros.slice(0, 2)}) ${numeros.slice(2)}`;
  if (numeros.length <= 11) {
    return `(${numeros.slice(0, 2)}) ${numeros.slice(2, 7)}-${numeros.slice(7)}`;
  }

  return numeros;
}

export default function CaptureLead() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);

  const [tipo, setTipo] = useState<TipoLead | "">("");
  const [prazo, setPrazo] = useState<PrazoLead | "">("");
  const [subtipoImovel, setSubtipoImovel] = useState("");
  const [cidade, setCidade] = useState<CidadeLead>("");
  const [bairros, setBairros] = useState<string[]>([]);
  const [bairrosSelecionados, setBairrosSelecionados] = useState<string[]>([]);
  const [finalidade, setFinalidade] = useState("");
  const [faixaValor, setFaixaValor] = useState("");
  const [formaPagamento, setFormaPagamento] = useState("");
  const [quartos, setQuartos] = useState("");
  const [area, setArea] = useState("");
  const [faixaRenda, setFaixaRenda] = useState("");
  const [entrada, setEntrada] = useState("");
  const [possuiImovelFinanciado, setPossuiImovelFinanciado] = useState("");
  const [primeiroImovel, setPrimeiroImovel] = useState("");
  const [moradores, setMoradores] = useState("");
  const [possuiPets, setPossuiPets] = useState("");
  const [garantiaLocaticia, setGarantiaLocaticia] = useState("");
  const [motivoVenda, setMotivoVenda] = useState("");
  const [valorPretendido, setValorPretendido] = useState("");
  const [imovelQuitado, setImovelQuitado] = useState("");
  const [imovelOcupado, setImovelOcupado] = useState("");

  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [observacoes, setObservacoes] = useState("");

  useEffect(() => {
    if (cidade) {
      const q = query(
        collection(db, "bairros"),
        where("cidade", "==", cidade)
      );
      getDocs(q).then((snap) => {
        const listaBairros = snap.docs.map((doc) => {
          const data = doc.data() as DocumentData;
          return data.nome;
        });
        setBairros(listaBairros.sort());
      });
    } else {
      setBairros([]);
    }
  }, [cidade]);

  const subtiposDisponiveis = useMemo(() => {
    return tipo ? SUBTIPOS[tipo] : [];
  }, [tipo]);

  const faixaValorOptions = useMemo(() => {
    if (tipo === "compra" || tipo === "venda") return FAIXA_VALOR_VENDA;
    if (tipo === "aluguel" || tipo === "captacao_locacao")
      return FAIXA_VALOR_ALUGUEL;
    return [];
  }, [tipo]);

  function handleTipoBairroChange(bairro: string, checked: boolean) {
    setBairrosSelecionados((prev) =>
      checked ? [...prev, bairro] : prev.filter((b) => b !== bairro)
    );
  }

  async function handleSubmit() {
    setLoading(true);
    try {
      const leadData: any = {
        tipoInteresse: tipo,
        prazo,
        subtipoInteresse: subtipoImovel,
        cidade,
        bairro:
          bairrosSelecionados.length === 1
            ? bairrosSelecionados[0]
            : bairrosSelecionados.join(", "),
        finalidade,
        faixaValor,
        formaPagamento,
        quartos: quartos ? Number(quartos) : null,
        area,
        faixaRenda,
        entradaDisponivel: entrada,
        possuiImovelFinanciado,
        primeiroImovel,
        quantidadeMoradores: moradores,
        possuiPet: possuiPets,
        garantiaLocaticia,
        motivoVenda,
        valorPretendidoAluguel: valorPretendido,
        imovelQuitado,
        imovelOcupado,
        nome,
        telefone: telefone.replace(/\D/g, ""),
        observacoes,
      };

      // Criacao pela Cloud Function: ela valida, pontua, classifica
      // e grava na colecao oficial "leads".
      const criarLead = httpsCallable(functions, "criarLead");
      const respostaCriacao: any = await criarLead(leadData);
      const leadId = respostaCriacao.data?.leadId;
      console.log("✅ Lead criado com sucesso! ID:", leadId);

      // 2️⃣ Qualificar com IA automaticamente
      if (leadId) {
        try {
          console.log("🤖 Iniciando qualificação com IA...");
          const qualificarFunction = httpsCallable(functions, "qualificarLeadComIA");
          
          // ✅ CORRIGIDO: Passa os dados completos do lead
          const resultadoQualificacao = await qualificarFunction({
            leadId,
            dados: leadData
          });
          
          console.log("✅ Lead qualificado com IA:", resultadoQualificacao.data);
        } catch (erroQualificacao: any) {
          console.error("⚠️ Erro ao qualificar lead com IA:", erroQualificacao.message || erroQualificacao);
        }
      }

      alert("✅ Lead capturado com sucesso!");
      navigate("/");
    } catch (error: any) {
      console.error("❌ Erro ao capturar lead:", error);
      alert("Erro ao enviar: " + error.message);
    } finally {
      setLoading(false);
    }
  }

  function nextStep() {
    setStep((s) => s + 1);
  }

  function prevStep() {
    setStep((s) => Math.max(1, s - 1));
  }

  const totalSteps = 4;
  const progress = (step / totalSteps) * 100;

  return (
    <div style={{ padding: "20px", maxWidth: "600px", margin: "0 auto" }}>
      <div
        style={{
          height: "8px",
          background: "#eee",
          borderRadius: "4px",
          marginBottom: "20px",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            background: "#4CAF50",
            width: `${progress}%`,
            transition: "width 0.3s",
          }}
        />
      </div>

      <h2>Captura de Lead - Passo {step}</h2>

      {step === 1 && (
        <div>
          <h3>Tipo de Interesse</h3>
          <select
            value={tipo}
            onChange={(e) => setTipo(e.target.value as TipoLead)}
            style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
          >
            <option value="">Selecione</option>
            <option value="compra">Compra</option>
            <option value="aluguel">Aluguel</option>
            <option value="venda">Venda</option>
            <option value="captacao_locacao">Captação para Locação</option>
          </select>

          {tipo && (
            <>
              <h3>Prazo</h3>
              <select
                value={prazo}
                onChange={(e) => setPrazo(e.target.value as PrazoLead)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                <option value="imediato">Imediato (até 1 mês)</option>
                <option value="curto">Curto prazo (1-3 meses)</option>
                <option value="planejando">Planejando (3-6 meses)</option>
                <option value="pesquisando">Pesquisando (6+ meses)</option>
              </select>
            </>
          )}

          {prazo && (
            <>
              <h3>Subtipo do Imóvel</h3>
              <select
                value={subtipoImovel}
                onChange={(e) => setSubtipoImovel(e.target.value)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                {subtiposDisponiveis.map((sub) => (
                  <option key={sub.value} value={sub.value}>
                    {sub.label}
                  </option>
                ))}
              </select>
            </>
          )}

          {subtipoImovel && (
            <>
              <h3>Cidade</h3>
              <select
                value={cidade}
                onChange={(e) => setCidade(e.target.value as CidadeLead)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                <option value="Juazeiro">Juazeiro</option>
                <option value="Petrolina">Petrolina</option>
              </select>
            </>
          )}

          {cidade && bairros.length > 0 && (
            <>
              <h3>Bairros de Interesse</h3>
              <div style={{ maxHeight: "200px", overflowY: "auto", border: "1px solid #ccc", padding: "10px" }}>
                {bairros.map((b) => (
                  <label key={b} style={{ display: "block", marginBottom: "5px" }}>
                    <input
                      type="checkbox"
                      checked={bairrosSelecionados.includes(b)}
                      onChange={(e) => handleTipoBairroChange(b, e.target.checked)}
                    />{" "}
                    {b}
                  </label>
                ))}
              </div>
            </>
          )}

          {bairrosSelecionados.length > 0 && (
            <button
              onClick={nextStep}
              style={{ marginTop: "20px", padding: "10px 20px" }}
            >
              Próximo
            </button>
          )}
        </div>
      )}

      {step === 2 && (
        <div>
          <h3>Detalhes do Imóvel</h3>

          {(tipo === "compra" || tipo === "venda") && (
            <>
              <label>Finalidade:</label>
              <select
                value={finalidade}
                onChange={(e) => setFinalidade(e.target.value)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                {FINALIDADE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </>
          )}

          <label>Faixa de Valor:</label>
          <select
            value={faixaValor}
            onChange={(e) => setFaixaValor(e.target.value)}
            style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
          >
            <option value="">Selecione</option>
            {faixaValorOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {tipo === "compra" && (
            <>
              <label>Forma de Pagamento:</label>
              <select
                value={formaPagamento}
                onChange={(e) => setFormaPagamento(e.target.value)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                {FORMA_PAGAMENTO_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </>
          )}

          {(subtipoImovel.includes("casa") || subtipoImovel.includes("apartamento")) && (
            <>
              <label>Quartos:</label>
              <select
                value={quartos}
                onChange={(e) => setQuartos(e.target.value)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                {QUARTOS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </>
          )}

          {(subtipoImovel.includes("terreno") || subtipoImovel.includes("chacara") || subtipoImovel.includes("fazenda")) && (
            <>
              <label>Área:</label>
              <select
                value={area}
                onChange={(e) => setArea(e.target.value)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                {AREA_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </>
          )}

          <div style={{ display: "flex", gap: "10px", marginTop: "20px" }}>
            <button onClick={prevStep} style={{ padding: "10px 20px" }}>
              Voltar
            </button>
            <button onClick={nextStep} style={{ padding: "10px 20px" }}>
              Próximo
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div>
          <h3>Informações Complementares</h3>

          {tipo === "compra" && (
            <>
              <label>Faixa de Renda:</label>
              <select
                value={faixaRenda}
                onChange={(e) => setFaixaRenda(e.target.value)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                {FAIXA_RENDA_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <label>Entrada Disponível:</label>
              <select
                value={entrada}
                onChange={(e) => setEntrada(e.target.value)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                {ENTRADA_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <label>Possui imóvel financiado?</label>
              <select
                value={possuiImovelFinanciado}
                onChange={(e) => setPossuiImovelFinanciado(e.target.value)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                <option value="sim">Sim</option>
                <option value="nao">Não</option>
              </select>

              <label>É o primeiro imóvel?</label>
              <select
                value={primeiroImovel}
                onChange={(e) => setPrimeiroImovel(e.target.value)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                <option value="sim">Sim</option>
                <option value="nao">Não</option>
              </select>
            </>
          )}

          {tipo === "aluguel" && (
            <>
              <label>Quantidade de Moradores:</label>
              <select
                value={moradores}
                onChange={(e) => setMoradores(e.target.value)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                {MORADORES_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <label>Possui pets?</label>
              <select
                value={possuiPets}
                onChange={(e) => setPossuiPets(e.target.value)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                <option value="sim">Sim</option>
                <option value="nao">Não</option>
              </select>

              <label>Garantia Locatícia:</label>
              <select
                value={garantiaLocaticia}
                onChange={(e) => setGarantiaLocaticia(e.target.value)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                {GARANTIA_LOCATICIA_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </>
          )}

          {tipo === "venda" && (
            <>
              <label>Motivo da Venda:</label>
              <select
                value={motivoVenda}
                onChange={(e) => setMotivoVenda(e.target.value)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                {MOTIVO_VENDA_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <label>Imóvel Quitado?</label>
              <select
                value={imovelQuitado}
                onChange={(e) => setImovelQuitado(e.target.value)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                <option value="sim">Sim</option>
                <option value="nao">Não</option>
              </select>

              <label>Imóvel Ocupado?</label>
              <select
                value={imovelOcupado}
                onChange={(e) => setImovelOcupado(e.target.value)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                <option value="sim">Sim</option>
                <option value="nao">Não</option>
              </select>
            </>
          )}

          {tipo === "captacao_locacao" && (
            <>
              <label>Valor Pretendido de Aluguel:</label>
              <select
                value={valorPretendido}
                onChange={(e) => setValorPretendido(e.target.value)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                {VALOR_PRETENDIDO_ALUGUEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <label>Imóvel Ocupado?</label>
              <select
                value={imovelOcupado}
                onChange={(e) => setImovelOcupado(e.target.value)}
                style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
              >
                <option value="">Selecione</option>
                <option value="sim">Sim</option>
                <option value="nao">Não</option>
              </select>
            </>
          )}

          <div style={{ display: "flex", gap: "10px", marginTop: "20px" }}>
            <button onClick={prevStep} style={{ padding: "10px 20px" }}>
              Voltar
            </button>
            <button onClick={nextStep} style={{ padding: "10px 20px" }}>
              Próximo
            </button>
          </div>
        </div>
      )}

      {step === 4 && (
        <div>
          <h3>Contato</h3>

          <label>Nome:</label>
          <input
            type="text"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
          />

          <label>Telefone:</label>
          <input
            type="text"
            value={telefone}
            onChange={(e) => setTelefone(formatarTelefone(e.target.value))}
            placeholder="(00) 00000-0000"
            style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
          />

          <label>Observações:</label>
          <textarea
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
            rows={4}
            style={{ width: "100%", padding: "10px", marginBottom: "10px" }}
          />

          <div style={{ display: "flex", gap: "10px", marginTop: "20px" }}>
            <button onClick={prevStep} style={{ padding: "10px 20px" }}>
              Voltar
            </button>
            <button
              onClick={handleSubmit}
              disabled={loading || !nome || !telefone}
              style={{ padding: "10px 20px", background: "#4CAF50", color: "#fff", border: "none", cursor: loading ? "not-allowed" : "pointer" }}
            >
              {loading ? "Enviando..." : "Finalizar"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}