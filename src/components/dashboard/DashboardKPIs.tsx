import type { CSSProperties } from "react";

type DashboardKPIsProps = {
  totalLeads: number;
  leadsDisponiveis: number;
  leadsQuentes: number;
  leadsProntos: number;
  saldoAtual: number;
  formatMoeda: (valor?: number | string) => string;
};

export default function DashboardKPIs({
  totalLeads,
  leadsDisponiveis,
  leadsQuentes,
  leadsProntos,
  saldoAtual,
  formatMoeda,
}: DashboardKPIsProps) {
  const styles = {
    kpiGrid: {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
      gap: 14,
      marginBottom: 18,
    } as CSSProperties,
    kpiCard: {
      backgroundColor: "#ffffff",
      borderRadius: 16,
      padding: "16px 18px",
      boxShadow: "0 10px 24px rgba(15, 23, 42, 0.06)",
      border: "1px solid #eef2f7",
    } as CSSProperties,
    kpiLabel: {
      fontSize: 13,
      color: "#64748b",
      marginBottom: 6,
      fontWeight: 600,
    } as CSSProperties,
    kpiValue: {
      fontSize: 24,
      fontWeight: 800,
      color: "#0f172a",
    } as CSSProperties,
  };

  return (
    <div style={styles.kpiGrid}>
      <div style={styles.kpiCard}>
        <div style={styles.kpiLabel}>Leads disponíveis</div>
        <div style={styles.kpiValue}>{leadsDisponiveis}</div>
      </div>

      <div style={styles.kpiCard}>
        <div style={styles.kpiLabel}>Leads quentes</div>
        <div style={styles.kpiValue}>{leadsQuentes}</div>
      </div>

      <div style={styles.kpiCard}>
        <div style={styles.kpiLabel}>Leads prontos</div>
        <div style={styles.kpiValue}>{leadsProntos}</div>
      </div>

      <div style={styles.kpiCard}>
        <div style={styles.kpiLabel}>Total de leads</div>
        <div style={styles.kpiValue}>{totalLeads}</div>
      </div>

      <div style={styles.kpiCard}>
        <div style={styles.kpiLabel}>Seu saldo</div>
        <div style={styles.kpiValue}>{formatMoeda(saldoAtual)}</div>
      </div>
    </div>
  );
}