import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { httpsCallable } from "firebase/functions";
import { functions } from "../firebase";

type FirestoreDateLike =
  | { toDate?: () => Date; toMillis?: () => number }
  | { seconds?: number; nanoseconds?: number }
  | { _seconds?: number; _nanoseconds?: number }
  | null
  | undefined;

type Lead = {
  id: string;
  nome?: string;
  telefone?: string;
  cidade?: string;
  bairro?: string;
  tipoInteresse?: string;
  tipoImovel?: string;
  nivelLead?: string;
  status?: string;
  statusCRM?: string;
  expiresAt?: FirestoreDateLike;
  assumedAt?: FirestoreDateLike;
};

type Corretor = {
  id: string;
  nome: string;
  plano?: string;
};

function getDateFromFirestore(value?: FirestoreDateLike): Date | null {
  if (!value) return null;

  if (typeof (value as any).toDate === "function") {
    return (value as any).toDate();
  }

  if (typeof (value as any).seconds === "number") {
    return new Date((value as any).seconds * 1000);
  }

  if (typeof (value as any)._seconds === "number") {
    return new Date((value as any)._seconds * 1000);
  }

  return null;
}

function formatDateTime(value?: FirestoreDateLike): string {
  const date = getDateFromFirestore(value);
  if (!date) return "—";
  return date.toLocaleString("pt-BR");
}

function getCountdownInfo(value?: FirestoreDateLike, nowMs?: number) {
  const date = getDateFromFirestore(value);

  if (!date) {
    return {
      texto: "—",
      status: "neutro" as const,
      diffMs: null,
    };
  }

  const agora = nowMs ?? Date.now();
  const diffMs = date.getTime() - agora;

  if (diffMs <= 0) {
    return {
      texto: "Exclusividade expirada",
      status: "expirado" as const,
      diffMs,
    };
  }

  const totalMinutos = Math.floor(diffMs / 60000);
  const dias = Math.floor(totalMinutos / 1440);
  const horas = Math.floor((totalMinutos % 1440) / 60);
  const minutos = totalMinutos % 60;

  let texto = "";

  if (dias > 0) {
    texto = `${dias}d ${horas}h`;
  } else {
    texto = `${horas}h ${minutos}m`;
  }

  if (diffMs <= 3 * 60 * 60 * 1000) {
    return { texto, status: "critico" as const, diffMs };
  }

  if (diffMs <= 24 * 60 * 60 * 1000) {
    return { texto, status: "atencao" as const, diffMs };
  }

  return { texto, status: "ok" as const, diffMs };
}

function getNivelLabel(nivel?: string) {
  switch ((nivel || "").toLowerCase()) {
    case "oportunidade":
      return "Lead em Oportunidade";
    case "qualificado":
    case "quente":
      return "Lead Quente";
    case "prioritario":
    case "prioritário":
    case "pronto":
      return "Lead Pronto";
    default:
      return "Lead";
  }
}

function getNivelStyle(nivel?: string) {
  switch ((nivel || "").toLowerCase()) {
    case "oportunidade":
      return {
        bg: "#eff6ff",
        color: "#1d4ed8",
        border: "1px solid #bfdbfe",
      };
    case "qualificado":
    case "quente":
      return {
        bg: "#fffbeb",
        color: "#b45309",
        border: "1px solid #fcd34d",
      };
    case "prioritario":
    case "prioritário":
    case "pronto":
      return {
        bg: "#fef2f2",
        color: "#b91c1c",
        border: "1px solid #fecaca",
      };
    default:
      return {
        bg: "#f8fafc",
        color: "#475569",
        border: "1px solid #e2e8f0",
      };
  }
}

function getStatusLabel(status?: string) {
  switch (status) {
    case "assumido":
      return "Assumido";
    case "reservado":
      return "Reservado";
    case "em_atendimento":
      return "Em atendimento";
    default:
      return status || "Sem status";
  }
}

function getStatusCRM(lead: Lead) {
  return (lead.statusCRM || "novo_atendimento").toLowerCase();
}

function getStatusCRMLabel(statusCRM?: string) {
  switch ((statusCRM || "").toLowerCase()) {
    case "novo_atendimento":
      return "Novo atendimento";
    case "em_contato":
      return "Em contato";
    case "visitou":
      return "Visitou imóvel";
    case "proposta":
      return "Proposta";
    case "fechado":
      return "Fechado";
    case "perdido":
      return "Perdido";
    default:
      return "Novo atendimento";
  }
}

function getStatusCRMStyle(statusCRM?: string) {
  switch ((statusCRM || "").toLowerCase()) {
    case "novo_atendimento":
      return {
        bg: "#eff6ff",
        color: "#1d4ed8",
        border: "1px solid #bfdbfe",
      };
    case "em_contato":
      return {
        bg: "#ecfeff",
        color: "#0f766e",
        border: "1px solid #a5f3fc",
      };
    case "visitou":
      return {
        bg: "#f5f3ff",
        color: "#7c3aed",
        border: "1px solid #ddd6fe",
      };
    case "proposta":
      return {
        bg: "#fffbeb",
        color: "#b45309",
        border: "1px solid #fcd34d",
      };
    case "fechado":
      return {
        bg: "#ecfdf5",
        color: "#047857",
        border: "1px solid #a7f3d0",
      };
    case "perdido":
      return {
        bg: "#fef2f2",
        color: "#b91c1c",
        border: "1px solid #fecaca",
      };
    default:
      return {
        bg: "#eff6ff",
        color: "#1d4ed8",
        border: "1px solid #bfdbfe",
      };
  }
}

function getCountdownStyle(status: "neutro" | "ok" | "atencao" | "critico" | "expirado") {
  switch (status) {
    case "ok":
      return {
        bg: "#eff6ff",
        color: "#1d4ed8",
        border: "1px solid #bfdbfe",
      };
    case "atencao":
      return {
        bg: "#fffbeb",
        color: "#b45309",
        border: "1px solid #fcd34d",
      };
    case "critico":
      return {
        bg: "#fff7ed",
        color: "#c2410c",
        border: "1px solid #fdba74",
      };
    case "expirado":
      return {
        bg: "#fef2f2",
        color: "#b91c1c",
        border: "1px solid #fecaca",
      };
    default:
      return {
        bg: "#f8fafc",
        color: "#475569",
        border: "1px solid #e2e8f0",
      };
  }
}

function styles() {
  return {
    page: {
      minHeight: "100vh",
      background:
        "linear-gradient(180deg, #eaf2ff 0%, #f8fafc 220px, #f8fafc 100%)",
      padding: "24px 40px 44px 40px",
      fontFamily:
        'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      boxSizing: "border-box",
    } as CSSProperties,

    wrapper: {
      maxWidth: 1180,
      margin: "0 auto",
      width: "100%",
    } as CSSProperties,

    hero: {
      background:
        "linear-gradient(135deg, #0f172a 0%, #1e3a8a 58%, #2563eb 100%)",
      color: "#fff",
      borderRadius: 26,
      padding: 30,
      boxShadow: "0 22px 54px rgba(15, 23, 42, 0.22)",
      marginBottom: 22,
      position: "relative",
      overflow: "hidden",
    } as CSSProperties,

    heroGlow: {
      position: "absolute",
      top: -80,
      right: -80,
      width: 180,
      height: 180,
      borderRadius: "50%",
      background: "rgba(255,255,255,0.08)",
      filter: "blur(14px)",
      pointerEvents: "none",
    } as CSSProperties,

    heroTitle: {
      margin: 0,
      fontSize: 30,
      fontWeight: 900,
      letterSpacing: "-0.03em",
      lineHeight: 1.05,
      position: "relative",
      zIndex: 1,
    } as CSSProperties,

    heroSubtitle: {
      margin: "10px 0 0 0",
      color: "rgba(255,255,255,0.84)",
      lineHeight: 1.65,
      fontSize: 15,
      maxWidth: 760,
      position: "relative",
      zIndex: 1,
    } as CSSProperties,

    heroButtons: {
      display: "flex",
      gap: 10,
      flexWrap: "wrap",
      marginTop: 18,
      position: "relative",
      zIndex: 1,
    } as CSSProperties,

    buttonPrimary: {
      padding: "11px 16px",
      backgroundColor: "#ffffff",
      color: "#0f172a",
      border: "none",
      borderRadius: 12,
      cursor: "pointer",
      fontWeight: 800,
      fontSize: 14,
      boxShadow: "0 10px 20px rgba(15,23,42,0.15)",
    } as CSSProperties,

    buttonGhost: {
      padding: "11px 16px",
      backgroundColor: "rgba(255,255,255,0.14)",
      color: "#ffffff",
      border: "1px solid rgba(255,255,255,0.18)",
      borderRadius: 12,
      cursor: "pointer",
      fontWeight: 800,
      fontSize: 14,
    } as CSSProperties,

    kpiGrid: {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
      gap: 14,
      marginBottom: 22,
    } as CSSProperties,

    kpiCard: {
      backgroundColor: "#ffffff",
      borderRadius: 18,
      padding: 18,
      border: "1px solid #e2e8f0",
      boxShadow: "0 10px 28px rgba(15, 23, 42, 0.05)",
    } as CSSProperties,

    kpiLabel: {
      fontSize: 13,
      color: "#64748b",
      marginBottom: 8,
      fontWeight: 700,
    } as CSSProperties,

    kpiValue: {
      fontSize: 28,
      fontWeight: 900,
      color: "#0f172a",
      lineHeight: 1.1,
      letterSpacing: "-0.03em",
    } as CSSProperties,

    sectionTitle: {
      margin: "0 0 16px 0",
      fontSize: 24,
      color: "#0f172a",
      fontWeight: 900,
      letterSpacing: "-0.03em",
      lineHeight: 1.05,
    } as CSSProperties,

    pipelineGrid: {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
      gap: 12,
      marginBottom: 24,
    } as CSSProperties,

    pipelineCard: {
      backgroundColor: "#ffffff",
      borderRadius: 16,
      padding: 16,
      border: "1px solid #e2e8f0",
      boxShadow: "0 10px 28px rgba(15, 23, 42, 0.05)",
    } as CSSProperties,

    pipelineLabel: {
      fontSize: 13,
      color: "#64748b",
      fontWeight: 700,
      marginBottom: 8,
      lineHeight: 1.3,
    } as CSSProperties,

    pipelineValue: {
      fontSize: 24,
      fontWeight: 900,
      color: "#0f172a",
      letterSpacing: "-0.03em",
    } as CSSProperties,

    grid: {
      display: "grid",
      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
      gap: 18,
      alignItems: "start",
    } as CSSProperties,

    card: {
      backgroundColor: "#ffffff",
      borderRadius: 22,
      padding: 18,
      border: "1px solid #e2e8f0",
      boxShadow: "0 14px 34px rgba(15, 23, 42, 0.06)",
      display: "flex",
      flexDirection: "column",
      gap: 14,
      position: "relative",
      overflow: "hidden",
    } as CSSProperties,

    cardGlow: {
      position: "absolute",
      top: -54,
      right: -54,
      width: 120,
      height: 120,
      borderRadius: "50%",
      background: "rgba(37,99,235,0.04)",
      filter: "blur(16px)",
      pointerEvents: "none",
    } as CSSProperties,

    cardHeader: {
      display: "flex",
      justifyContent: "space-between",
      gap: 12,
      alignItems: "flex-start",
      flexWrap: "wrap",
      position: "relative",
      zIndex: 1,
    } as CSSProperties,

    name: {
      margin: 0,
      color: "#0f172a",
      fontSize: 20,
      fontWeight: 900,
      letterSpacing: "-0.03em",
      lineHeight: 1.05,
    } as CSSProperties,

    phone: {
      margin: "6px 0 0 0",
      color: "#64748b",
      fontSize: 14,
      fontWeight: 600,
      lineHeight: 1.4,
    } as CSSProperties,

    badgeRow: {
      display: "flex",
      gap: 8,
      flexWrap: "wrap",
      justifyContent: "flex-end",
    } as CSSProperties,

    badge: {
      padding: "7px 11px",
      borderRadius: 999,
      fontSize: 12,
      fontWeight: 800,
      whiteSpace: "nowrap",
      lineHeight: 1,
    } as CSSProperties,

    countdownBox: {
      borderRadius: 14,
      padding: "11px 12px",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 10,
      flexWrap: "wrap",
      position: "relative",
      zIndex: 1,
    } as CSSProperties,

    countdownLabel: {
      fontSize: 11,
      fontWeight: 900,
      textTransform: "uppercase",
      letterSpacing: "0.07em",
      lineHeight: 1.1,
    } as CSSProperties,

    countdownValue: {
      fontSize: 20,
      fontWeight: 900,
      letterSpacing: "-0.03em",
      lineHeight: 1,
    } as CSSProperties,

    countdownHint: {
      fontSize: 11,
      fontWeight: 700,
      lineHeight: 1.25,
    } as CSSProperties,

    infoGrid: {
      display: "grid",
      gridTemplateColumns: "1fr 1fr",
      gap: 10,
      position: "relative",
      zIndex: 1,
    } as CSSProperties,

    infoItem: {
      backgroundColor: "#f8fafc",
      border: "1px solid #e2e8f0",
      borderRadius: 12,
      padding: "10px 12px",
      display: "grid",
      gap: 4,
    } as CSSProperties,

    infoLabel: {
      fontSize: 11,
      color: "#64748b",
      fontWeight: 800,
      textTransform: "uppercase",
      letterSpacing: "0.05em",
      lineHeight: 1.15,
    } as CSSProperties,

    infoValue: {
      fontSize: 14,
      color: "#0f172a",
      fontWeight: 700,
      lineHeight: 1.35,
      wordBreak: "break-word",
    } as CSSProperties,

    footer: {
      display: "flex",
      gap: 10,
      flexWrap: "wrap",
      marginTop: 2,
      position: "relative",
      zIndex: 1,
    } as CSSProperties,

    actionPrimary: {
      padding: "12px 14px",
      backgroundColor: "#2563eb",
      color: "#ffffff",
      border: "none",
      borderRadius: 12,
      cursor: "pointer",
      fontWeight: 800,
      fontSize: 14,
      boxShadow: "0 10px 20px rgba(37,99,235,0.18)",
    } as CSSProperties,

    actionWhats: {
      padding: "12px 14px",
      backgroundColor: "#10b981",
      color: "#ffffff",
      border: "none",
      borderRadius: 12,
      cursor: "pointer",
      fontWeight: 800,
      fontSize: 14,
      boxShadow: "0 10px 20px rgba(16,185,129,0.18)",
    } as CSSProperties,

    actionLight: {
      padding: "12px 14px",
      backgroundColor: "#eef2ff",
      color: "#3730a3",
      border: "1px solid #c7d2fe",
      borderRadius: 12,
      cursor: "pointer",
      fontWeight: 800,
      fontSize: 14,
    } as CSSProperties,

    emptyState: {
      backgroundColor: "#ffffff",
      borderRadius: 20,
      padding: 28,
      border: "1px solid #e2e8f0",
      boxShadow: "0 10px 28px rgba(15, 23, 42, 0.05)",
      textAlign: "center",
      color: "#475569",
    } as CSSProperties,
  };
}

export default function MeusLeads() {
  const css = styles();
  const navigate = useNavigate();

  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [corretor, setCorretor] = useState<Corretor | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const intervalo = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);

    return () => window.clearInterval(intervalo);
  }, []);

  useEffect(() => {
    const stored = localStorage.getItem("corretor");

    if (!stored) {
      navigate("/login");
      return;
    }

    try {
      const parsed = JSON.parse(stored);
      setCorretor(parsed);
    } catch {
      navigate("/login");
    }
  }, [navigate]);

  useEffect(() => {
    async function carregar() {
      if (!corretor?.id) return;

      try {
        setLoading(true);

        const buscarMeusLeads = httpsCallable(functions, "buscarMeusLeads");
        const response: any = await buscarMeusLeads({
          corretorId: corretor.id,
        });

        setLeads(Array.isArray(response.data) ? response.data : []);
      } catch (error) {
        console.error("Erro ao carregar meus leads:", error);
        alert("Erro ao carregar seus leads. Veja o console.");
      } finally {
        setLoading(false);
      }
    }

    carregar();
  }, [corretor]);

  function abrirWhatsApp(telefone?: string) {
    if (!telefone) {
      alert("Telefone não encontrado para este lead.");
      return;
    }

    const telefoneLimpo = String(telefone).replace(/\D/g, "");

    if (!telefoneLimpo) {
      alert("Telefone inválido.");
      return;
    }

    window.open(`https://wa.me/55${telefoneLimpo}`, "_blank");
  }

  function ligarParaLead(telefone?: string) {
    if (!telefone) {
      alert("Telefone não encontrado para este lead.");
      return;
    }

    const telefoneLimpo = String(telefone).replace(/\D/g, "");

    if (!telefoneLimpo) {
      alert("Telefone inválido.");
      return;
    }

    window.open(`tel:${telefoneLimpo}`, "_self");
  }

  const metricas = useMemo(() => {
    const total = leads.length;

    const vencendo = leads.filter((lead) => {
      const info = getCountdownInfo(lead.expiresAt, nowMs);
      return info.status === "atencao" || info.status === "critico";
    }).length;

    const criticos = leads.filter((lead) => {
      const info = getCountdownInfo(lead.expiresAt, nowMs);
      return info.status === "critico";
    }).length;

    const emAtendimento = leads.filter((lead) => {
      const statusCRM = getStatusCRM(lead);
      return (
        statusCRM === "novo_atendimento" ||
        statusCRM === "em_contato" ||
        statusCRM === "visitou" ||
        statusCRM === "proposta"
      );
    }).length;

    return {
      total,
      vencendo,
      criticos,
      emAtendimento,
    };
  }, [leads, nowMs]);

  const pipeline = useMemo(() => {
    return {
      novo_atendimento: leads.filter(
        (lead) => getStatusCRM(lead) === "novo_atendimento"
      ).length,
      em_contato: leads.filter(
        (lead) => getStatusCRM(lead) === "em_contato"
      ).length,
      visitou: leads.filter((lead) => getStatusCRM(lead) === "visitou").length,
      proposta: leads.filter((lead) => getStatusCRM(lead) === "proposta").length,
      fechado: leads.filter((lead) => getStatusCRM(lead) === "fechado").length,
      perdido: leads.filter((lead) => getStatusCRM(lead) === "perdido").length,
    };
  }, [leads]);

  if (loading) {
    return (
      <div style={css.page}>
        <div style={css.wrapper}>
          <div style={css.emptyState}>Carregando meus leads...</div>
        </div>
      </div>
    );
  }

  return (
    <div style={css.page}>
      <div style={css.wrapper}>
        <section style={css.hero}>
          <div style={css.heroGlow} />

          <h1 style={css.heroTitle}>Minha carteira de atendimento</h1>
          <p style={css.heroSubtitle}>
            Aqui você acompanha seus leads ativos, enxerga o estágio do CRM e
            identifica com clareza quais atendimentos exigem ação rápida por causa
            do prazo de exclusividade.
          </p>

          <div style={css.heroButtons}>
            <button style={css.buttonPrimary} onClick={() => navigate("/")}>
              Voltar para oportunidades
            </button>

            <button style={css.buttonGhost} onClick={() => navigate("/extrato")}>
              Ver extrato
            </button>
          </div>
        </section>

        <section style={css.kpiGrid}>
          <div style={css.kpiCard}>
            <div style={css.kpiLabel}>Leads sob sua responsabilidade</div>
            <div style={css.kpiValue}>{metricas.total}</div>
          </div>

          <div style={css.kpiCard}>
            <div style={css.kpiLabel}>Em operação</div>
            <div style={css.kpiValue}>{metricas.emAtendimento}</div>
          </div>

          <div style={css.kpiCard}>
            <div style={css.kpiLabel}>Vencendo em até 24h</div>
            <div style={css.kpiValue}>{metricas.vencendo}</div>
          </div>

          <div style={css.kpiCard}>
            <div style={css.kpiLabel}>Críticos em até 3h</div>
            <div style={css.kpiValue}>{metricas.criticos}</div>
          </div>
        </section>

        <h2 style={css.sectionTitle}>Funil operacional</h2>

        <section style={css.pipelineGrid}>
          <div style={css.pipelineCard}>
            <div style={css.pipelineLabel}>Novo atendimento</div>
            <div style={css.pipelineValue}>{pipeline.novo_atendimento}</div>
          </div>

          <div style={css.pipelineCard}>
            <div style={css.pipelineLabel}>Em contato</div>
            <div style={css.pipelineValue}>{pipeline.em_contato}</div>
          </div>

          <div style={css.pipelineCard}>
            <div style={css.pipelineLabel}>Visitou imóvel</div>
            <div style={css.pipelineValue}>{pipeline.visitou}</div>
          </div>

          <div style={css.pipelineCard}>
            <div style={css.pipelineLabel}>Proposta</div>
            <div style={css.pipelineValue}>{pipeline.proposta}</div>
          </div>

          <div style={css.pipelineCard}>
            <div style={css.pipelineLabel}>Fechado</div>
            <div style={css.pipelineValue}>{pipeline.fechado}</div>
          </div>

          <div style={css.pipelineCard}>
            <div style={css.pipelineLabel}>Perdido</div>
            <div style={css.pipelineValue}>{pipeline.perdido}</div>
          </div>
        </section>

        <h2 style={css.sectionTitle}>Carteira ativa</h2>

        {leads.length === 0 ? (
          <div style={css.emptyState}>
            <p
              style={{
                margin: 0,
                fontSize: 17,
                fontWeight: 700,
                color: "#0f172a",
              }}
            >
              Você ainda não possui leads assumidos.
            </p>
            <p style={{ margin: "8px 0 0 0" }}>
              Assim que assumir um lead no painel principal, ele aparecerá aqui.
            </p>
          </div>
        ) : (
          <div style={css.grid}>
            {leads.map((lead) => {
              const nivelStyle = getNivelStyle(lead.nivelLead);
              const statusCRM = getStatusCRM(lead);
              const statusCRMStyle = getStatusCRMStyle(statusCRM);
              const countdown = getCountdownInfo(lead.expiresAt, nowMs);
              const countdownStyle = getCountdownStyle(countdown.status);

              const textoApoio =
                countdown.status === "expirado"
                  ? "Esse lead precisa de verificação imediata."
                  : countdown.status === "critico"
                  ? "Prazo crítico. Priorize este atendimento."
                  : countdown.status === "atencao"
                  ? "Acompanhe este lead para não perder exclusividade."
                  : "Prazo sob controle no momento.";

              return (
                <div key={lead.id} style={css.card}>
                  <div style={css.cardGlow} />

                  <div style={css.cardHeader}>
                    <div>
                      <h3 style={css.name}>{lead.nome || "—"}</h3>
                      <p style={css.phone}>{lead.telefone || "—"}</p>
                    </div>

                    <div style={css.badgeRow}>
                      <span
                        style={{
                          ...css.badge,
                          backgroundColor: nivelStyle.bg,
                          color: nivelStyle.color,
                          border: nivelStyle.border,
                        }}
                      >
                        {getNivelLabel(lead.nivelLead)}
                      </span>

                      <span
                        style={{
                          ...css.badge,
                          backgroundColor: "#eff6ff",
                          color: "#1d4ed8",
                          border: "1px solid #bfdbfe",
                        }}
                      >
                        {getStatusLabel(lead.status)}
                      </span>

                      <span
                        style={{
                          ...css.badge,
                          backgroundColor: statusCRMStyle.bg,
                          color: statusCRMStyle.color,
                          border: statusCRMStyle.border,
                        }}
                      >
                        {getStatusCRMLabel(statusCRM)}
                      </span>
                    </div>
                  </div>

                  <div
                    style={{
                      ...css.countdownBox,
                      backgroundColor: countdownStyle.bg,
                      color: countdownStyle.color,
                      border: countdownStyle.border,
                    }}
                  >
                    <div>
                      <div style={css.countdownLabel}>Exclusividade restante</div>
                      <div style={css.countdownHint}>{textoApoio}</div>
                    </div>

                    <div style={css.countdownValue}>{countdown.texto}</div>
                  </div>

                  <div style={css.infoGrid}>
                    <div style={css.infoItem}>
                      <div style={css.infoLabel}>Cidade</div>
                      <div style={css.infoValue}>{lead.cidade || "—"}</div>
                    </div>

                    <div style={css.infoItem}>
                      <div style={css.infoLabel}>Bairro</div>
                      <div style={css.infoValue}>{lead.bairro || "—"}</div>
                    </div>

                    <div style={css.infoItem}>
                      <div style={css.infoLabel}>Tipo de interesse</div>
                      <div style={css.infoValue}>{lead.tipoInteresse || "—"}</div>
                    </div>

                    <div style={css.infoItem}>
                      <div style={css.infoLabel}>Tipo do imóvel</div>
                      <div style={css.infoValue}>{lead.tipoImovel || "—"}</div>
                    </div>

                    <div style={css.infoItem}>
                      <div style={css.infoLabel}>Assumido em</div>
                      <div style={css.infoValue}>{formatDateTime(lead.assumedAt)}</div>
                    </div>

                    <div style={css.infoItem}>
                      <div style={css.infoLabel}>Expira em</div>
                      <div style={css.infoValue}>{formatDateTime(lead.expiresAt)}</div>
                    </div>
                  </div>

                  <div style={css.footer}>
                    <button
                      style={css.actionWhats}
                      onClick={() => abrirWhatsApp(lead.telefone)}
                    >
                      WhatsApp
                    </button>

                    <button
                      style={css.actionLight}
                      onClick={() => ligarParaLead(lead.telefone)}
                    >
                      Ligar
                    </button>

                    <button
                      style={css.actionLight}
                      onClick={() => navigate(`/lead/${lead.id}`)}
                    >
                      Registrar contato
                    </button>

                    <button
                      style={css.actionPrimary}
                      onClick={() => navigate(`/lead/${lead.id}`)}
                    >
                      Ver detalhes completos
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}