import { onRequest } from "firebase-functions/v2/https";
import fetch from "node-fetch";
import { admin } from "./firebase";

export const criarCheckoutProAsaas = onRequest(
  {
    secrets: ["ASAAS_API_KEY"],
  },
  async (req, res) => {
    try {
      if (req.method !== "POST") {
        res.status(405).json({
          error: "Use POST",
        });
        return;
      }

      const apiKey = process.env.ASAAS_API_KEY;

      if (!apiKey) {
        res.status(500).json({
          error: "API KEY não configurada",
        });
        return;
      }

      const corpoBruto =
        typeof req.body === "string"
          ? JSON.parse(req.body)
          : req.body;
      const body = corpoBruto?.data || corpoBruto;

      // Somente corretor logado cria checkout, e apenas para si mesmo.
      const cabecalhoAuth = String(req.headers.authorization || "");
      const idToken = cabecalhoAuth.startsWith("Bearer ")
        ? cabecalhoAuth.slice(7)
        : "";

      if (!idToken) {
        res.status(401).json({ error: "Nao autorizado" });
        return;
      }

      let claims: any;
      try {
        claims = await admin.auth().verifyIdToken(idToken);
      } catch {
        res.status(401).json({ error: "Nao autorizado" });
        return;
      }

      if (
        body?.corretorId &&
        String(body.corretorId) !== String(claims.corretorId || "") &&
        claims.admin !== true
      ) {
        res.status(403).json({ error: "Nao autorizado" });
        return;
      }

      console.log(
        "BODY RECEBIDO:",
        JSON.stringify(body, null, 2)
      );

      const customerData = body?.customerData;

      if (!customerData) {
        res.status(400).json({
          error: "customerData não enviado",
          bodyRecebido: body,
        });
        return;
      }

      const customerResponse = await fetch(
        "https://api.asaas.com/v3/customers",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            access_token: apiKey,
          },
          body: JSON.stringify(customerData),
        }
      );

      const customer = await customerResponse.json();

      console.log("CLIENTE ASAAS:", customer);

      if (!customer.id) {
        res.status(500).json({
          error: "Erro ao criar cliente",
          detalhes: customer,
        });
        return;
      }

      const paymentResponse = await fetch(
        "https://api.asaas.com/v3/payments",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            access_token: apiKey,
          },
          body: JSON.stringify({
            customer: customer.id,
            billingType: "UNDEFINED",
            value: 49.9,
            dueDate: new Date().toISOString().split("T")[0],
          }),
        }
      );

      const payment = await paymentResponse.json();

      console.log("PAGAMENTO ASAAS:", payment);

      res.status(200).json({
        checkoutUrl: payment.invoiceUrl,
        payment,
      });
    } catch (error: any) {
      console.error("ERRO CHECKOUT:", error);

      res.status(500).json({
        error: error?.message || "Erro interno",
      });
    }
  }
);