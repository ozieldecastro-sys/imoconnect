// Regra oficial: exclusividade por plano (Basic 48h, Pro 96h).
export function calcularExpiracao(plano: string) {
  const agora = new Date();

  const horas = plano?.toUpperCase() === "PRO" ? 96 : 48;

  agora.setHours(agora.getHours() + horas);

  return agora;
}
