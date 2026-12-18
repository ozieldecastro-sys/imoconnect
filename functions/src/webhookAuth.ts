import { defineSecret } from "firebase-functions/params";

export const WHATSAPP_WEBHOOK_TOKEN = defineSecret("WHATSAPP_WEBHOOK_TOKEN");

/**
 * Confere o token compartilhado dos webhooks de WhatsApp/enquete.
 * Aceita o header "x-webhook-token" ou o parametro "?token=" na URL
 * configurada no provedor. Sem token configurado, recusa (fail closed).
 */
export function webhookAutorizado(req: any): boolean {
  const esperado = WHATSAPP_WEBHOOK_TOKEN.value();
  if (!esperado) return false;

  const recebido =
    req.headers?.["x-webhook-token"] || req.query?.token || "";

  return String(recebido) === esperado;
}
