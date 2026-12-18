import { HttpsError } from "firebase-functions/v2/https";

/**
 * Autorizacao das Cloud Functions.
 *
 * A identidade vem do Firebase Authentication (request.auth), nunca de um
 * corretorId enviado pelo cliente. No login, gravamos as claims:
 *   - corretorId: id do documento em "usuarios"
 *   - admin: true apenas para administradores
 */

export interface Identidade {
  uid: string;
  corretorId: string;
  admin: boolean;
}

export function exigirAutenticacao(request: any): Identidade {
  const auth = request?.auth;

  if (!auth?.uid) {
    throw new HttpsError(
      "unauthenticated",
      "Voce precisa estar logado para usar esta funcao."
    );
  }

  const corretorId = String(auth.token?.corretorId || "");

  if (!corretorId) {
    throw new HttpsError(
      "permission-denied",
      "Sua sessao nao esta vinculada a um corretor. Faca login novamente."
    );
  }

  return {
    uid: auth.uid,
    corretorId,
    admin: auth.token?.admin === true,
  };
}

/**
 * Exige login e, se o cliente informou um corretorId, garante que ele e o
 * proprio corretor logado (administradores podem agir por qualquer um).
 */
export function exigirProprioCorretor(
  request: any,
  corretorIdInformado?: unknown
): Identidade {
  const identidade = exigirAutenticacao(request);

  if (
    corretorIdInformado &&
    String(corretorIdInformado) !== identidade.corretorId &&
    !identidade.admin
  ) {
    throw new HttpsError(
      "permission-denied",
      "Voce nao pode executar esta acao por outro corretor."
    );
  }

  return identidade;
}

export function exigirAdmin(request: any): Identidade {
  const identidade = exigirAutenticacao(request);

  if (!identidade.admin) {
    throw new HttpsError(
      "permission-denied",
      "Esta acao e restrita a administradores."
    );
  }

  return identidade;
}
