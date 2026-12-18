import type { CSSProperties } from "react";

type LeadFiltersProps = {
  filtroBusca: string;
  setFiltroBusca: (value: string) => void;
  filtroStatus: string;
  setFiltroStatus: (value: string) => void;
  filtroNivel: string;
  setFiltroNivel: (value: string) => void;
};

export default function LeadFilters({
  filtroBusca,
  setFiltroBusca,
  filtroStatus,
  setFiltroStatus,
  filtroNivel,
  setFiltroNivel,
}: LeadFiltersProps) {
  const styles = {
    wrapper: {
      backgroundColor: "#ffffff",
      borderRadius: 16,
      padding: 16,
      border: "1px solid #eef2f7",
      boxShadow: "0 10px 24px rgba(15, 23, 42, 0.05)",
      marginBottom: 18,
    } as CSSProperties,

    grid: {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
      gap: 12,
    } as CSSProperties,

    field: {
      display: "flex",
      flexDirection: "column",
      gap: 6,
    } as CSSProperties,

    label: {
      fontSize: 13,
      fontWeight: 700,
      color: "#334155",
    } as CSSProperties,

    input: {
      width: "100%",
      padding: "11px 12px",
      borderRadius: 12,
      border: "1px solid #cbd5e1",
      fontSize: 14,
      color: "#0f172a",
      outline: "none",
      boxSizing: "border-box",
      backgroundColor: "#ffffff",
    } as CSSProperties,
  };

  return (
    <div style={styles.wrapper}>
      <div style={styles.grid}>
        <div style={styles.field}>
          <label style={styles.label}>Buscar lead</label>
          <input
            style={styles.input}
            type="text"
            placeholder="Nome, bairro, cidade..."
            value={filtroBusca}
            onChange={(e) => setFiltroBusca(e.target.value)}
          />
        </div>

        <div style={styles.field}>
          <label style={styles.label}>Status</label>
          <select
            style={styles.input}
            value={filtroStatus}
            onChange={(e) => setFiltroStatus(e.target.value)}
          >
            <option value="">Todos</option>
            <option value="disponivel">Disponível</option>
            <option value="aguardando_enquete">Aguardando enquete</option>
            <option value="em_atendimento">Em atendimento</option>
            <option value="quarentena">Quarentena</option>
            <option value="sem_interesse">Sem interesse</option>
          </select>
        </div>

        <div style={styles.field}>
          <label style={styles.label}>Nível do lead</label>
          <select
            style={styles.input}
            value={filtroNivel}
            onChange={(e) => setFiltroNivel(e.target.value)}
          >
            <option value="">Todos</option>
            <option value="oportunidade">Lead em Oportunidade</option>
            <option value="qualificado">Lead Quente</option>
            <option value="prioritario">Lead Pronto</option>
          </select>
        </div>
      </div>
    </div>
  );
}