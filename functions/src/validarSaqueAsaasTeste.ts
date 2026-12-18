import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";

const ASAAS_SAQUE_TESTE_TOKEN = defineSecret("ASAAS_SAQUE_TESTE_TOKEN");

function obterHeaderToken(headers: Record<string, unknown>): string {
  const valor = headers["asaas-access-token"];

  if (Array.isArray(valor)) {
    return typeof valor[0] === "string" ? valor[0].trim() : "";
  }

  return typeof valor === "string" ? valor.trim() : "";
}

export const validarSaqueAsaasTeste = onRequest(
  {
    region: "us-central1",
    secrets: [ASAAS_SAQUE_TESTE_TOKEN],
    vpcConnector: "imoconnect-serverless-con",
    vpcConnectorEgressSettings: "ALL_TRAFFIC",
  },
  async (req, res) => {
    res.set("Access-Control-Allow-Origin", "*");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.set("Access-Control-Allow-Headers", "Content-Type, asaas-access-token");

    if (req.method === "OPTIONS") {
      res.status(204).send("");
      return;
    }

    if (req.method !== "POST") {
      res.status(405).json({
        success: false,
        message: "Método não permitido. Use POST.",
      });
      return;
    }

    const tokenEsperado = ASAAS_SAQUE_TESTE_TOKEN.value();
    const tokenRecebido = obterHeaderToken(
      req.headers as Record<string, unknown>
    );

    if (!tokenEsperado) {
      res.status(500).json({
        success: false,
        message: "Secret do teste não configurado.",
      });
      return;
    }

    if (!tokenRecebido || tokenRecebido !== tokenEsperado) {
      res.status(401).json({
        success: false,
        message: "Token inválido.",
      });
      return;
    }

    console.log("[validarSaqueAsaasTeste] Webhook recebido com sucesso.");
    console.log(
      "[validarSaqueAsaasTeste] Body:",
      JSON.stringify(req.body || {})
    );

    res.status(200).json({
      success: true,
      autorizado: true,
      message: "Validação de saque recebida com sucesso.",
    });
  }
);