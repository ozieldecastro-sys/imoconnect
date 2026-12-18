import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import * as admin from "firebase-admin";
import { db } from "./firebase";

const ASAAS_WEBHOOK_TOKEN_SANDBOX = defineSecret("ASAAS_WEBHOOK_TOKEN_SANDBOX");

type AsaasWebhookEvent =
  | "CHECKOUT_CREATED"
  | "CHECKOUT_CANCELED"
  | "CHECKOUT_EXPIRED"
  | "CHECKOUT_PAID"
  | string;

interface AsaasWebhookCheckoutItem {
  name?: string;
  description?: string;
  quantity?: number;
  value?: number;
}

interface AsaasWebhookCheckout {
  id?: string;
  link?: string | null;
  status?: string;
  minutesToExpire?: number;
  billingTypes?: string[];
  chargeTypes?: string[];
  callback?: {
    cancelUrl?: string;
    successUrl?: string;
    expiredUrl?: string;
  };
  items?: AsaasWebhookCheckoutItem[];
  customerData?: {
    email?: string;
    name?: string;
    cpfCnpj?: string;
    phoneNumber?: string;
    address?: string;
    addressNumber?: string;
    complement?: string;
    postalCode?: string;
    province?: string;
    cityId?: number;
    cityName?: string;
  };
}

interface AsaasWebhookBody {
  id?: string;
  event?: AsaasWebhookEvent;
  dateCreated?: string;
  checkout?: AsaasWebhookCheckout;
  payment?: Record<string, unknown>;
}

function addOneYearFromNow(): Date {
  const data = new Date();
  data.setFullYear(data.getFullYear() + 1);
  return data;
}

function normalizarTexto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

function obterHeaderToken(headers: Record<string, unknown>): string {
  const valor = headers["asaas-access-token"];
  if (Array.isArray(valor)) {
    return typeof valor[0] === "string" ? valor[0].trim() : "";
  }
  return typeof valor === "string" ? valor.trim() : "";
}

async function registrarEventoRecebido(params: {
  eventId: string;
  body: AsaasWebhookBody;
  headers: Record<string, unknown>;
}) {
  const { eventId, body, headers } = params;

  const eventoRef = db.collection("asaasWebhookSandboxEventos").doc(eventId);
  const eventoSnap = await eventoRef.get();

  if (eventoSnap.exists) {
    return {
      eventoRef,
      jaProcessado: true,
    };
  }

  await eventoRef.set({
    eventId,
    event: body.event || null,
    dateCreatedAsaas: body.dateCreated || null,
    checkoutId: body.checkout?.id || null,
    body,
    headersRecebidos: {
      "user-agent": headers["user-agent"] || null,
      "content-type": headers["content-type"] || null,
      "asaas-access-token": headers["asaas-access-token"] ? "RECEBIDO" : "AUSENTE",
    },
    statusProcessamento: "RECEBIDO",
    ambiente: "sandbox",
    recebidoEm: admin.firestore.FieldValue.serverTimestamp(),
    atualizadoEm: admin.firestore.FieldValue.serverTimestamp(),
  });

  return {
    eventoRef,
    jaProcessado: false,
  };
}

async function atualizarEventoComoIgnorado(
  eventoRef: FirebaseFirestore.DocumentReference,
  motivo: string
) {
  await eventoRef.set(
    {
      statusProcessamento: "IGNORADO",
      motivoIgnorado: motivo,
      atualizadoEm: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
}

async function atualizarEventoComoErro(
  eventoRef: FirebaseFirestore.DocumentReference,
  erro: unknown
) {
  await eventoRef.set(
    {
      statusProcessamento: "ERRO",
      erro: erro instanceof Error ? erro.message : String(erro),
      atualizadoEm: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
}

async function atualizarEventoComoProcessado(
  eventoRef: FirebaseFirestore.DocumentReference,
  dadosExtras?: Record<string, unknown>
) {
  await eventoRef.set(
    {
      statusProcessamento: "PROCESSADO",
      processadoEm: admin.firestore.FieldValue.serverTimestamp(),
      atualizadoEm: admin.firestore.FieldValue.serverTimestamp(),
      ...(dadosExtras || {}),
    },
    { merge: true }
  );
}

export const receberWebhookAsaasSandbox = onRequest(
  {
    region: "us-central1",
    secrets: [ASAAS_WEBHOOK_TOKEN_SANDBOX],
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

    const tokenEsperado = ASAAS_WEBHOOK_TOKEN_SANDBOX.value();
    const tokenRecebido = obterHeaderToken(req.headers as Record<string, unknown>);

    if (!tokenEsperado) {
      console.error("[Asaas Sandbox Webhook] Secret ASAAS_WEBHOOK_TOKEN_SANDBOX ausente.");
      res.status(500).json({
        success: false,
        message: "Secret do webhook sandbox não configurado.",
      });
      return;
    }

    if (!tokenRecebido || tokenRecebido !== tokenEsperado) {
      console.error("[Asaas Sandbox Webhook] Token inválido ou ausente.");
      res.status(401).json({
        success: false,
        message: "Webhook não autorizado.",
      });
      return;
    }

    const body = (req.body || {}) as AsaasWebhookBody;
    const eventId = normalizarTexto(body.id);
    const eventName = normalizarTexto(body.event);
    const checkoutId = normalizarTexto(body.checkout?.id);

    if (!eventId) {
      res.status(400).json({
        success: false,
        message: "Webhook sem id do evento.",
      });
      return;
    }

    const { eventoRef, jaProcessado } = await registrarEventoRecebido({
      eventId,
      body,
      headers: req.headers as Record<string, unknown>,
    });

    if (jaProcessado) {
      res.status(200).json({
        success: true,
        duplicado: true,
        message: "Evento já processado anteriormente.",
      });
      return;
    }

    try {
      if (!eventName) {
        await atualizarEventoComoIgnorado(eventoRef, "Evento sem nome.");
        res.status(200).json({
          success: true,
          ignorado: true,
          message: "Evento sem nome recebido e ignorado.",
        });
        return;
      }

      if (!checkoutId) {
        await atualizarEventoComoIgnorado(eventoRef, "Evento sem checkout.id.");
        res.status(200).json({
          success: true,
          ignorado: true,
          message: "Evento sem checkout.id recebido e ignorado.",
        });
        return;
      }

      const checkoutRef = db.collection("asaasCheckoutSandbox").doc(checkoutId);
      const checkoutSnap = await checkoutRef.get();

      if (!checkoutSnap.exists) {
        await atualizarEventoComoIgnorado(
          eventoRef,
          `Checkout ${checkoutId} não encontrado na coleção asaasCheckoutSandbox.`
        );

        res.status(200).json({
          success: true,
          ignorado: true,
          message: "Checkout não encontrado no Firestore. Evento registrado para auditoria.",
        });
        return;
      }

      const checkoutData = checkoutSnap.data() || {};
      const corretorId = normalizarTexto(checkoutData.corretorId);
      const usuarioRef = corretorId ? db.collection("usuarios").doc(corretorId) : null;

      await checkoutRef.set(
        {
          ultimoWebhookEventId: eventId,
          ultimoWebhookEventName: eventName,
          ultimoWebhookRecebidoEm: admin.firestore.FieldValue.serverTimestamp(),
          statusWebhookAsaas: eventName,
          checkoutStatusAsaas: body.checkout?.status || null,
          asaasCheckoutSnapshot: body.checkout || null,
          atualizadoEm: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      if (eventName === "CHECKOUT_CREATED") {
        await checkoutRef.set(
          {
            statusInterno: "CHECKOUT_CRIADO",
            atualizadoEm: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        await atualizarEventoComoProcessado(eventoRef, {
          corretorId: corretorId || null,
          checkoutId,
        });

        res.status(200).json({
          success: true,
          message: "Evento CHECKOUT_CREATED registrado com sucesso.",
        });
        return;
      }

      if (eventName === "CHECKOUT_CANCELED") {
        await checkoutRef.set(
          {
            statusInterno: "CHECKOUT_CANCELADO",
            canceladoEm: admin.firestore.FieldValue.serverTimestamp(),
            atualizadoEm: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        await atualizarEventoComoProcessado(eventoRef, {
          corretorId: corretorId || null,
          checkoutId,
        });

        res.status(200).json({
          success: true,
          message: "Evento CHECKOUT_CANCELED registrado com sucesso.",
        });
        return;
      }

      if (eventName === "CHECKOUT_EXPIRED") {
        await checkoutRef.set(
          {
            statusInterno: "CHECKOUT_EXPIRADO",
            expiradoEm: admin.firestore.FieldValue.serverTimestamp(),
            atualizadoEm: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        await atualizarEventoComoProcessado(eventoRef, {
          corretorId: corretorId || null,
          checkoutId,
        });

        res.status(200).json({
          success: true,
          message: "Evento CHECKOUT_EXPIRED registrado com sucesso.",
        });
        return;
      }

      if (eventName === "CHECKOUT_PAID") {
        if (!corretorId || !usuarioRef) {
          await atualizarEventoComoIgnorado(
            eventoRef,
            `Checkout ${checkoutId} sem corretorId vinculado.`
          );

          res.status(200).json({
            success: true,
            ignorado: true,
            message: "Checkout pago sem corretor vinculado. Evento salvo para auditoria.",
          });
          return;
        }

        const agora = admin.firestore.Timestamp.now();
        const expiraEmDate = addOneYearFromNow();
        const expiraEm = admin.firestore.Timestamp.fromDate(expiraEmDate);

        const batch = db.batch();

        batch.set(
          checkoutRef,
          {
            statusInterno: "PAGO",
            pagoEm: agora,
            planoLiberadoEm: agora,
            planoExpiraEm: expiraEm,
            atualizadoEm: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        batch.set(
          usuarioRef,
          {
            plano: "PRO",
            planoStatus: "ATIVO",
            planoAtivadoEm: agora,
            planoExpiraEm: expiraEm,
            planoOrigem: "ASAAS_SANDBOX_WEBHOOK",
            ultimoPagamentoPlanoEm: agora,
            ultimoCheckoutProSandboxId: checkoutId,
            ultimoCheckoutProSandboxStatus: "PAGO",
            atualizadoEm: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        const historicoPlanoRef = usuarioRef.collection("historicoPlano").doc();
        batch.set(historicoPlanoRef, {
          tipo: "UPGRADE_PRO_CONFIRMADO",
          origem: "ASAAS_SANDBOX_WEBHOOK",
          checkoutId,
          eventId,
          eventName,
          ambiente: "sandbox",
          planoAnterior: checkoutData.planoAnterior || "BASIC",
          planoNovo: "PRO",
          planoStatusNovo: "ATIVO",
          pagoEm: agora,
          expiraEm,
          criadoEm: admin.firestore.FieldValue.serverTimestamp(),
        });

        batch.set(
          eventoRef,
          {
            statusProcessamento: "PROCESSADO",
            processadoEm: admin.firestore.FieldValue.serverTimestamp(),
            corretorId,
            checkoutId,
            planoAtivado: true,
            planoNovo: "PRO",
            atualizadoEm: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        await batch.commit();

        res.status(200).json({
          success: true,
          message: "Pagamento confirmado e plano PRO ativado com sucesso.",
          corretorId,
          checkoutId,
        });
        return;
      }

      await atualizarEventoComoIgnorado(
        eventoRef,
        `Evento ${eventName} não faz parte do fluxo tratado nesta etapa.`
      );

      res.status(200).json({
        success: true,
        ignorado: true,
        message: `Evento ${eventName} recebido e ignorado.`,
      });
    } catch (erro) {
      console.error("[Asaas Sandbox Webhook] Erro ao processar evento:", erro);
      await atualizarEventoComoErro(eventoRef, erro);

      res.status(500).json({
        success: false,
        message: erro instanceof Error ? erro.message : "Erro interno ao processar webhook.",
      });
    }
  }
);