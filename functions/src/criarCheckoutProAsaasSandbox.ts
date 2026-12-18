import { onCall, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import * as admin from "firebase-admin";
import { db } from "./firebase";

import { exigirProprioCorretor } from "./auth";
const ASAAS_API_KEY_SANDBOX = defineSecret("ASAAS_API_KEY_SANDBOX");

type FormaPagamentoPro = "avista" | "parcelado12x";

interface CriarCheckoutRequest {
  corretorId?: string;
  formaPagamento?: FormaPagamentoPro;
  cpfCnpj?: string;
  phone?: string;
  phoneNumber?: string;
  telefone?: string;
  address?: string;
  addressNumber?: string;
  complemento?: string;
  complement?: string;
  postalCode?: string;
  province?: string;
  bairro?: string;
  city?: number | string;
  cityCode?: number | string;
}

interface UsuarioFirestore {
  nome?: string;
  email?: string;
  ativo?: boolean;
  plano?: string;
  planoStatus?: string;
  planoExpiraEm?: string | FirebaseFirestore.Timestamp | null;
  cpfCnpj?: string;
  cpf?: string;
  cnpj?: string;
  phone?: string;
  phoneNumber?: string;
  telefone?: string;
  celular?: string;
  whatsapp?: string;
  address?: string;
  endereco?: string;
  rua?: string;
  addressNumber?: string;
  numero?: string;
  complement?: string;
  complemento?: string;
  postalCode?: string;
  cep?: string;
  province?: string;
  bairro?: string;
  city?: number | string;
  cityCode?: number | string;
  codigoIbgeCidade?: number | string;
}

function normalizarFormaPagamento(valor: unknown): FormaPagamentoPro {
  if (valor === "parcelado12x") return "parcelado12x";
  return "avista";
}

function somenteDigitos(valor: string): string {
  return valor.replace(/\D/g, "");
}

function obterCpfCnpjValido(params: {
  requestCpfCnpj?: string;
  usuario?: UsuarioFirestore | null;
}): string {
  const { requestCpfCnpj, usuario } = params;

  const candidatos = [
    requestCpfCnpj || "",
    usuario?.cpfCnpj || "",
    usuario?.cpf || "",
    usuario?.cnpj || "",
  ];

  for (const candidato of candidatos) {
    const digitos = somenteDigitos(candidato);
    if (digitos.length === 11 || digitos.length === 14) {
      return digitos;
    }
  }

  return "";
}

function obterTelefoneValido(params: {
  requestPhone?: string;
  requestPhoneNumber?: string;
  requestTelefone?: string;
  usuario?: UsuarioFirestore | null;
}): string {
  const { requestPhone, requestPhoneNumber, requestTelefone, usuario } = params;

  const candidatos = [
    requestPhone || "",
    requestPhoneNumber || "",
    requestTelefone || "",
    usuario?.phone || "",
    usuario?.phoneNumber || "",
    usuario?.telefone || "",
    usuario?.celular || "",
    usuario?.whatsapp || "",
  ];

  for (const candidato of candidatos) {
    const digitos = somenteDigitos(candidato);
    if (digitos.length >= 10 && digitos.length <= 13) {
      return digitos;
    }
  }

  return "";
}

function getPlanoEfetivo(usuario: UsuarioFirestore | null): string {
  if (!usuario) return "BASIC";

  const plano = (usuario.plano || "BASIC").toUpperCase();
  const planoStatus = (usuario.planoStatus || "").toUpperCase();
  const planoExpiraEm = usuario.planoExpiraEm;

  if (plano === "ADMIN") return "ADMIN";

  if (plano === "PRO" && planoStatus === "ATIVO" && planoExpiraEm) {
    const expira =
      typeof planoExpiraEm === "string"
        ? new Date(planoExpiraEm)
        : planoExpiraEm && "toDate" in planoExpiraEm
          ? planoExpiraEm.toDate()
          : null;

    if (expira && !Number.isNaN(expira.getTime()) && expira.getTime() > Date.now()) {
      return "PRO";
    }
  }

  return "BASIC";
}

function montarCallbackCheckout(checkoutBaseUrl: string) {
  return {
    successUrl: `${checkoutBaseUrl}?status=success`,
    expiredUrl: `${checkoutBaseUrl}?status=expired`,
    cancelUrl: `${checkoutBaseUrl}?status=cancel`,
  };
}

function obterTexto(...valores: Array<unknown>): string {
  for (const valor of valores) {
    if (typeof valor === "string" && valor.trim()) {
      return valor.trim();
    }
  }
  return "";
}

function obterCityCode(...valores: Array<unknown>): number | null {
  for (const valor of valores) {
    if (typeof valor === "number" && Number.isInteger(valor) && valor > 0) {
      return valor;
    }

    if (typeof valor === "string") {
      const digitos = somenteDigitos(valor);
      if (digitos) {
        const numero = Number(digitos);
        if (Number.isInteger(numero) && numero > 0) {
          return numero;
        }
      }
    }
  }

  return null;
}

function montarDadosEndereco(params: {
  data: CriarCheckoutRequest;
  usuario?: UsuarioFirestore | null;
}) {
  const { data, usuario } = params;

  const address = obterTexto(
    data.address,
    usuario?.address,
    usuario?.endereco,
    usuario?.rua
  );

  const addressNumber = obterTexto(
    data.addressNumber,
    usuario?.addressNumber,
    usuario?.numero
  );

  const complement = obterTexto(
    data.complement,
    data.complemento,
    usuario?.complement,
    usuario?.complemento
  );

  const postalCode = somenteDigitos(
    obterTexto(data.postalCode, usuario?.postalCode, usuario?.cep)
  );

  const province = obterTexto(
    data.province,
    data.bairro,
    usuario?.province,
    usuario?.bairro
  );

  const city = obterCityCode(
    data.city,
    data.cityCode,
    usuario?.city,
    usuario?.cityCode,
    usuario?.codigoIbgeCidade
  );

  return {
    address,
    addressNumber,
    complement,
    postalCode,
    province,
    city,
  };
}

function montarPayloadCheckout(params: {
  nome: string;
  email: string;
  cpfCnpj: string;
  phone: string;
  formaPagamento: FormaPagamentoPro;
  callbackBaseUrl: string;
  address: string;
  addressNumber: string;
  complement: string;
  postalCode: string;
  province: string;
  city: number;
}) {
  const {
    nome,
    email,
    cpfCnpj,
    phone,
    formaPagamento,
    callbackBaseUrl,
    address,
    addressNumber,
    complement,
    postalCode,
    province,
    city,
  } = params;

  const callback = montarCallbackCheckout(callbackBaseUrl);

  const customerData = {
    name: nome,
    cpfCnpj,
    email,
    phone,
    address,
    addressNumber,
    complement,
    postalCode,
    province,
    city,
  };

  if (formaPagamento === "parcelado12x") {
    return {
      billingTypes: ["CREDIT_CARD"],
      chargeTypes: ["DETACHED", "INSTALLMENT"],
      minutesToExpire: 60 * 24,
      callback,
      items: [
        {
          name: "Plano PRO Anual - ImoConnect",
          description:
            "Acesso anual ao Plano PRO do ImoConnect - cobrança parcelada em até 12x",
          quantity: 1,
          value: 1188,
        },
      ],
      installment: {
        maxInstallmentCount: 12,
      },
      customerData,
    };
  }

  return {
    billingTypes: ["CREDIT_CARD"],
    chargeTypes: ["DETACHED"],
    minutesToExpire: 60 * 24,
    callback,
    items: [
      {
        name: "Plano PRO Anual - ImoConnect",
        description:
          "Acesso anual ao Plano PRO do ImoConnect - pagamento à vista",
        quantity: 1,
        value: 990,
      },
    ],
    customerData,
  };
}

function resolverCheckoutUrl(responseData: any, checkoutId: string): string {
  return (
    responseData?.link ||
    responseData?.checkoutUrl ||
    responseData?.url ||
    responseData?.invoiceUrl ||
    responseData?.paymentLink ||
    `https://sandbox.asaas.com/checkoutSession/show/${checkoutId}`
  );
}

export const criarCheckoutProAsaasSandbox = onCall(
  {
    region: "us-central1",
    secrets: [ASAAS_API_KEY_SANDBOX],
  },
  async (request) => {
    exigirProprioCorretor(request, request.data?.corretorId);
    const data = (request.data || {}) as CriarCheckoutRequest;
    const corretorId = (data.corretorId || "").trim();
    const formaPagamento = normalizarFormaPagamento(data.formaPagamento);

    if (!corretorId) {
      throw new HttpsError("invalid-argument", "corretorId é obrigatório.");
    }

    const usuarioRef = db.collection("usuarios").doc(corretorId);
    const usuarioSnap = await usuarioRef.get();

    if (!usuarioSnap.exists) {
      throw new HttpsError("not-found", "Corretor não encontrado.");
    }

    const usuario = usuarioSnap.data() as UsuarioFirestore;

    if (usuario.ativo === false) {
      throw new HttpsError(
        "failed-precondition",
        "Seu cadastro está inativo no momento."
      );
    }

    const planoEfetivo = getPlanoEfetivo(usuario);

    if (planoEfetivo === "PRO" || planoEfetivo === "ADMIN") {
      throw new HttpsError(
        "failed-precondition",
        "Seu plano já está ativo. Não é necessário gerar novo checkout agora."
      );
    }

    const nome = (usuario.nome || "").trim();
    const email = (usuario.email || "").trim();
    const cpfCnpj = obterCpfCnpjValido({
      requestCpfCnpj: data.cpfCnpj,
      usuario,
    });
    const phone = obterTelefoneValido({
      requestPhone: data.phone,
      requestPhoneNumber: data.phoneNumber,
      requestTelefone: data.telefone,
      usuario,
    });

    const endereco = montarDadosEndereco({
      data,
      usuario,
    });

    if (!nome) {
      throw new HttpsError(
        "failed-precondition",
        "O corretor precisa ter nome cadastrado para gerar o checkout."
      );
    }

    if (!email) {
      throw new HttpsError(
        "failed-precondition",
        "O corretor precisa ter e-mail cadastrado para gerar o checkout."
      );
    }

    if (!cpfCnpj) {
      throw new HttpsError(
        "failed-precondition",
        "É necessário informar um CPF ou CNPJ válido para gerar o checkout."
      );
    }

    if (!phone) {
      throw new HttpsError(
        "failed-precondition",
        "É necessário informar um telefone válido para gerar o checkout."
      );
    }

    if (!endereco.address) {
      throw new HttpsError(
        "failed-precondition",
        "É necessário informar o endereço para gerar o checkout."
      );
    }

    if (!endereco.addressNumber) {
      throw new HttpsError(
        "failed-precondition",
        "É necessário informar o número do endereço para gerar o checkout."
      );
    }

    if (!endereco.postalCode || endereco.postalCode.length !== 8) {
      throw new HttpsError(
        "failed-precondition",
        "É necessário informar um CEP válido com 8 dígitos para gerar o checkout."
      );
    }

    if (!endereco.province) {
      throw new HttpsError(
        "failed-precondition",
        "É necessário informar o bairro para gerar o checkout."
      );
    }

    if (!endereco.city) {
      throw new HttpsError(
        "failed-precondition",
        "É necessário informar o código IBGE da cidade para gerar o checkout."
      );
    }

    const accessToken = ASAAS_API_KEY_SANDBOX.value();

    if (!accessToken) {
      throw new HttpsError(
        "internal",
        "Secret do Asaas Sandbox não encontrado na execução da function."
      );
    }

    const callbackBaseUrl = "https://imoconnect.vercel.app";

    const payload = montarPayloadCheckout({
      nome,
      email,
      cpfCnpj,
      phone,
      formaPagamento,
      callbackBaseUrl,
      address: endereco.address,
      addressNumber: endereco.addressNumber,
      complement: endereco.complement,
      postalCode: endereco.postalCode,
      province: endereco.province,
      city: endereco.city,
    });

    const response = await fetch("https://api-sandbox.asaas.com/v3/checkouts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        access_token: accessToken,
        "User-Agent": "ImoConnect/1.0 (Firebase Functions; sandbox)",
      },
      body: JSON.stringify(payload),
    });

    const responseData = await response.json();

    if (!response.ok) {
      console.error("Erro Asaas Sandbox ao criar checkout:", responseData);

      throw new HttpsError(
        "internal",
        responseData?.errors?.[0]?.description ||
          "Falha ao criar checkout no Asaas Sandbox."
      );
    }

    const checkoutId = responseData?.id;

    if (!checkoutId) {
      console.error("Resposta inesperada do Asaas Sandbox:", responseData);

      throw new HttpsError(
        "internal",
        "O Asaas Sandbox não retornou o id do checkout."
      );
    }

    const checkoutUrl = resolverCheckoutUrl(responseData, checkoutId);

    const registroRef = db.collection("asaasCheckoutSandbox").doc(checkoutId);

    await registroRef.set({
      checkoutId,
      checkoutUrl,
      corretorId,
      corretorNome: nome,
      corretorEmail: email,
      corretorCpfCnpj: cpfCnpj,
      corretorTelefone: phone,
      endereco,
      formaPagamento,
      ambiente: "sandbox",
      callbackBaseUrl,
      valorPrincipal: formaPagamento === "parcelado12x" ? 1188 : 990,
      parcelaConfigurada: formaPagamento === "parcelado12x" ? "12x de 99,00" : null,
      meiosPagamentoCheckout: ["CREDIT_CARD"],
      statusInterno: "CHECKOUT_CRIADO",
      asaasResponse: responseData,
      criadoEm: admin.firestore.FieldValue.serverTimestamp(),
      atualizadoEm: admin.firestore.FieldValue.serverTimestamp(),
    });

    await usuarioRef.set(
      {
        ultimoCheckoutProSandboxId: checkoutId,
        ultimoCheckoutProSandboxUrl: checkoutUrl,
        ultimoCheckoutProSandboxFormaPagamento: formaPagamento,
        ultimoCheckoutProSandboxEm: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    return {
      success: true,
      ambiente: "sandbox",
      checkoutId,
      checkoutUrl,
      formaPagamento,
      valorExibicao:
        formaPagamento === "parcelado12x" ? "12x de R$ 99,00" : "R$ 990,00 à vista",
      meioPagamentoDisponivel: "cartão de crédito",
      asaasResponse: responseData,
      message: "Checkout Sandbox criado com sucesso.",
    };
  }
);