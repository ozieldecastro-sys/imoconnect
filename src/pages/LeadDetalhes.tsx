import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { httpsCallable } from "firebase/functions";
import { functions } from "../firebase";
import { Lead, Corretor, HistoricoAcao } from "../types";
import { Box, Typography, Button, TextField, Card, CardContent, Chip } from "@mui/material";
import { useQualificarLeadIA } from "../hooks/useQualificarLeadIA";

export default function LeadDetalhes() {
  const navigate = useNavigate();
  const { id } = useParams();

  const [lead, setLead] = useState<Lead | null>(null);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(Date.now());
  const [corretor, setCorretor] = useState<Corretor | null>(null);
  const [salvandoAcao, setSalvandoAcao] = useState(false);
  const [tipoAcao, setTipoAcao] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [proximoContato, setProximoContato] = useState("");

  const { qualificar, qualificando, resultado, erro } = useQualificarLeadIA();

  useEffect(() => {
    const stored = localStorage.getItem("corretor");
    if (stored) {
      try {
        setCorretor(JSON.parse(stored));
      } catch {
        setCorretor(null);
      }
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!id) {
      navigate("/");
      return;
    }
    carregarLead();
  }, [id, navigate]);

  async function carregarLead() {
    if (!id) return;
    try {
      setLoading(true);
      const obterLead = httpsCallable(functions, "obterLeadPorId");
      const res = await obterLead({ leadId: id });
      setLead(res.data as Lead);
    } catch (error) {
      console.error("Erro ao carregar lead:", error);
      alert("Erro ao carregar detalhes do lead");
      navigate("/");
    } finally {
      setLoading(false);
    }
  }

  async function salvarAcao(tipo: string, observacoes: string, proximoContato?: Date) {
    if (!lead?.id || !corretor?.id) return;

    try {
      setSalvandoAcao(true);

      const registrarAcao = httpsCallable(functions, "registrarAcaoLead");
      await registrarAcao({
        leadId: lead.id,
        tipo,
        observacoes,
        proximoContato: proximoContato ? proximoContato.toISOString() : null,
      });

      setTipoAcao("");
      setObservacoes("");
      setProximoContato("");
      await carregarLead();
    } catch (error) {
      console.error("Erro ao salvar ação:", error);
      alert("Erro ao salvar ação");
    } finally {
      setSalvandoAcao(false);
    }
  }

  function handleSalvarAcao() {
    if (!tipoAcao.trim() || !observacoes.trim()) {
      alert("Preencha tipo e observações");
      return;
    }
    const proxContato = proximoContato ? new Date(proximoContato) : undefined;
    salvarAcao(tipoAcao, observacoes, proxContato);
  }

  function getBadgeStyle(status: string) {
    const cores: Record<string, { bg: string; color: string }> = {
      novo: { bg: "#dbeafe", color: "#1e40af" },
      contatado: { bg: "#fef3c7", color: "#92400e" },
      qualificado: { bg: "#d1fae5", color: "#065f46" },
      negociacao: { bg: "#fce7f3", color: "#831843" },
      convertido: { bg: "#d1fae5", color: "#065f46" },
      perdido: { bg: "#fee2e2", color: "#991b1b" },
    };
    return cores[status] || { bg: "#f1f5f9", color: "#334155" };
  }

  function formatarTempo(timestamp: any) {
    if (!timestamp) return "—";
    const date = timestamp.toDate
      ? timestamp.toDate()
      : timestamp._seconds
        ? new Date(timestamp._seconds * 1000)
        : new Date(timestamp);
    const diff = nowMs - date.getTime();
    const minutos = Math.floor(diff / 60000);
    if (minutos < 60) return `${minutos}min atrás`;
    const horas = Math.floor(minutos / 60);
    if (horas < 24) return `${horas}h atrás`;
    const dias = Math.floor(horas / 24);
    return `${dias}d atrás`;
  }

  if (loading) {
    return (
      <Box sx={{ maxWidth: 1200, margin: "0 auto", padding: "40px 20px", textAlign: "center" }}>
        <Typography variant="h6" color="text.secondary">Carregando...</Typography>
      </Box>
    );
  }

  if (!lead) {
    return (
      <Box sx={{ maxWidth: 1200, margin: "0 auto", padding: "40px 20px", textAlign: "center" }}>
        <Typography variant="h6" color="error">Lead não encontrado</Typography>
      </Box>
    );
  }

  const badgeStyle = getBadgeStyle(lead.status);
  return (
    <Box sx={{ maxWidth: 1200, margin: "0 auto", padding: "20px" }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 3, flexWrap: "wrap", gap: 2 }}>
        <Button
          onClick={() => navigate("/")}
          sx={{
            px: 2,
            py: 1,
            background: "#f1f5f9",
            color: "#334155",
            fontWeight: 600,
            borderRadius: "6px",
            "&:hover": { background: "#e2e8f0" },
          }}
        >
          ← Voltar
        </Button>

        <Button
          onClick={() => lead?.id && qualificar(lead.id)}
          disabled={qualificando || !lead?.id}
          sx={{
            px: 2,
            py: 1,
            background: qualificando ? "#94a3b8" : "#10b981",
            color: "#fff",
            fontWeight: 600,
            borderRadius: "6px",
            "&:hover": { background: qualificando ? "#94a3b8" : "#059669" },
            "&:disabled": { cursor: "not-allowed" },
          }}
        >
          {qualificando ? "⏳ Qualificando..." : "🤖 Qualificar com IA"}
        </Button>
      </Box>

      {erro && (
        <Card sx={{ mb: 2, background: "#fee2e2", border: "1px solid #fecaca" }}>
          <CardContent>
            <Typography color="error" fontWeight={600}>❌ Erro:</Typography>
            <Typography color="error" fontSize={14}>{erro}</Typography>
          </CardContent>
        </Card>
      )}

      {resultado && (
        <Card sx={{ mb: 3, background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)", color: "#fff" }}>
          <CardContent>
            <Box sx={{ textAlign: "center", mb: 2 }}>
              <Box sx={{ 
                width: 120, 
                height: 120, 
                borderRadius: "50%", 
                background: "rgba(255,255,255,0.2)", 
                display: "flex", 
                alignItems: "center", 
                justifyContent: "center", 
                margin: "0 auto", 
                fontSize: 36, 
                fontWeight: 700, 
                border: "4px solid rgba(255,255,255,0.3)" 
              }}>
                {resultado.score}
              </Box>
              <Typography variant="h6" sx={{ mt: 2, fontWeight: 700 }}>{resultado.categoria}</Typography>
            </Box>

            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: 2, mt: 3 }}>
              <Box sx={{ background: "rgba(255,255,255,0.1)", borderRadius: 2, p: 2 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5, opacity: 0.9 }}>✨ Motivações</Typography>
                <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0 }}>
                  {resultado.motivacoes.map((m, i) => (
                    <Typography component="li" key={i} fontSize={14} sx={{ mb: 0.5, lineHeight: 1.6 }}>
                      • {m}
                    </Typography>
                  ))}
                </Box>
              </Box>

              <Box sx={{ background: "rgba(255,255,255,0.1)", borderRadius: 2, p: 2 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5, opacity: 0.9 }}>⚠️ Objeções</Typography>
                <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0 }}>
                  {resultado.objecoes.map((o, i) => (
                    <Typography component="li" key={i} fontSize={14} sx={{ mb: 0.5, lineHeight: 1.6 }}>
                      • {o}
                    </Typography>
                  ))}
                </Box>
              </Box>

              <Box sx={{ background: "rgba(255,255,255,0.1)", borderRadius: 2, p: 2 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5, opacity: 0.9 }}>💡 Recomendações</Typography>
                <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0 }}>
                  {resultado.recomendacoes.map((r, i) => (
                    <Typography component="li" key={i} fontSize={14} sx={{ mb: 0.5, lineHeight: 1.6 }}>
                      • {r}
                    </Typography>
                  ))}
                </Box>
              </Box>
            </Box>
          </CardContent>
        </Card>
      )}

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", mb: 2 }}>
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 700, color: "#1e293b", mb: 1 }}>
                {lead.nome}
              </Typography>
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 1 }}>
                <Chip 
                  label={lead.status}
                  size="small"
                  sx={{ 
                    background: badgeStyle.bg, 
                    color: badgeStyle.color, 
                    fontWeight: 600,
                    textTransform: "capitalize"
                  }}
                />
                {lead.origem && (
                  <Chip 
                    label={lead.origem}
                    size="small"
                    variant="outlined"
                    sx={{ fontWeight: 500 }}
                  />
                )}
              </Box>
            </Box>
          </Box>

          <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 2 }}>
            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                📧 Email
              </Typography>
              <Typography variant="body2" sx={{ mt: 0.5 }}>
                {lead.email || "—"}
              </Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                📱 Telefone
              </Typography>
              <Typography variant="body2" sx={{ mt: 0.5 }}>
                {lead.telefone || "—"}
              </Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                🏠 Interesse
              </Typography>
              <Typography variant="body2" sx={{ mt: 0.5 }}>
                {lead.interesse || "—"}
              </Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                📅 Criado em
              </Typography>
              <Typography variant="body2" sx={{ mt: 0.5 }}>
                {lead.criadoEm ? new Date(lead.criadoEm.toDate()).toLocaleDateString("pt-BR") : "—"}
              </Typography>
            </Box>
          </Box>
        </CardContent>
      </Card>

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" sx={{ fontWeight: 700, color: "#1e293b", mb: 2, display: "flex", alignItems: "center", gap: 1 }}>
            ➕ Nova Ação
          </Typography>
          
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <TextField
              label="Tipo de Ação"
              placeholder="Ex: Ligação, WhatsApp, Reunião..."
              value={tipoAcao}
              onChange={(e) => setTipoAcao(e.target.value)}
              fullWidth
              size="small"
            />
            
            <TextField
              label="Observações"
              placeholder="Descreva o que aconteceu..."
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              multiline
              rows={3}
              fullWidth
              size="small"
            />
            
            <TextField
              label="Próximo Contato (opcional)"
              type="datetime-local"
              value={proximoContato}
              onChange={(e) => setProximoContato(e.target.value)}
              fullWidth
              size="small"
              InputLabelProps={{ shrink: true }}
            />

            <Button
              onClick={handleSalvarAcao}
              disabled={salvandoAcao}
              sx={{
                px: 2.5,
                py: 1,
                background: "#10b981",
                color: "#fff",
                fontWeight: 600,
                borderRadius: "6px",
                "&:hover": { background: "#059669" },
                "&:disabled": { background: "#94a3b8", cursor: "not-allowed" },
              }}
            >
              {salvandoAcao ? "Salvando..." : "Salvar Ação"}
            </Button>
          </Box>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h6" sx={{ fontWeight: 700, color: "#1e293b", mb: 2, display: "flex", alignItems: "center", gap: 1 }}>
            📋 Histórico de Ações
          </Typography>

          {!lead.historico || lead.historico.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ textAlign: "center", py: 3 }}>
              Nenhuma ação registrada ainda
            </Typography>
          ) : (
            <Box sx={{ position: "relative", pl: 4, "&::before": { content: '""', position: "absolute", left: 10, top: 0, bottom: 0, width: 2, background: "#e2e8f0" } }}>
              {lead.historico.map((acao) => (
                <Box
                  key={acao.id}
                  sx={{
                    position: "relative",
                    pb: 3,
                    "&::before": {
                      content: '""',
                      position: "absolute",
                      left: -27,
                      top: 4,
                      width: 12,
                      height: 12,
                      borderRadius: "50%",
                      background: "#10b981",
                      border: "3px solid #fff",
                      boxShadow: "0 0 0 2px #e2e8f0",
                    },
                  }}
                >
                  <Box sx={{ background: "#f8fafc", p: 2, borderRadius: 2, border: "1px solid #e2e8f0" }}>
                    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 600, color: "#1e293b" }}>
                        {acao.tipo}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {formatarTempo(acao.data)}
                      </Typography>
                    </Box>
                    <Typography variant="body2" sx={{ color: "#475569", lineHeight: 1.5, mb: 0.5 }}>
                      {acao.observacoes}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      por {acao.corretorNome}
                    </Typography>
                  </Box>
                </Box>
              ))}
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}