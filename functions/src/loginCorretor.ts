import { onCall, HttpsError } from "firebase-functions/v2/https";
import { db, admin } from "./firebase";

interface LoginData {
  email: string;
  senha: string;
}

export const loginCorretor = onCall(
  { region: "us-central1" },
  async (request) => {
    try {
      const { data } = request;
      const { email, senha } = (data || {}) as LoginData;

      if (!email || !senha) {
        throw new HttpsError(
          "invalid-argument",
          "Email e senha são obrigatórios."
        );
      }

      const querySnapshot = await db
        .collection("usuarios")
        .where("email", "==", email)
        .limit(1)
        .get();

      if (querySnapshot.empty) {
        throw new HttpsError(
          "not-found",
          "Usuário não cadastrado no sistema."
        );
      }

      const usuarioLegado = querySnapshot.docs[0].data() || {};

      if (!usuarioLegado.senha) {
        throw new HttpsError(
          "unauthenticated",
          "Conta ja migrada. Entre com email e senha normalmente."
        );
      }

      if (usuarioLegado.senha !== senha) {
        throw new HttpsError("unauthenticated", "Email ou senha incorretos.");
      }

      const docSnap = querySnapshot.docs[0];
      const usuarioRef = db.collection("usuarios").doc(docSnap.id);
      const usuario = docSnap.data() || {};

      if (usuario.ativo === false) {
        throw new HttpsError(
          "permission-denied",
          "Usuário inativo no sistema."
        );
      }

      const tipoUsuario = (usuario.tipoUsuario || "corretor")
        .toString()
        .toLowerCase();

      let plano =
        tipoUsuario === "admin"
          ? "ADMIN"
          : (usuario.plano || "BASIC").toString().toUpperCase();

      let planoStatus = (usuario.planoStatus || "ativo").toString().toLowerCase();
      let planoIniciadoEm = usuario.planoIniciadoEm || null;
      let planoExpiraEm = usuario.planoExpiraEm || null;
      let planoOrigem = usuario.planoOrigem || null;

      if (tipoUsuario !== "admin" && plano === "PRO" && planoExpiraEm) {
        const agora = admin.firestore.Timestamp.now();
        const expirou =
          typeof planoExpiraEm.toMillis === "function" &&
          planoExpiraEm.toMillis() <= agora.toMillis();

        if (expirou) {
          await usuarioRef.update({
            plano: "BASIC",
            planoStatus: "vencido",
            atualizadoEm: agora,
          });

          plano = "BASIC";
          planoStatus = "vencido";
        }
      }

      // Migracao para o Firebase Authentication: cria/vincula a conta,
      // grava as claims de identidade e apaga a senha em texto puro.
      let authUser;
      try {
        authUser = await admin.auth().getUserByEmail(email);
        await admin.auth().updateUser(authUser.uid, { password: senha });
      } catch (erro: any) {
        if (erro?.code !== "auth/user-not-found") throw erro;
        authUser = await admin.auth().createUser({
          email,
          password: senha,
          displayName: usuario.nome || undefined,
        });
      }

      await admin.auth().setCustomUserClaims(authUser.uid, {
        corretorId: docSnap.id,
        admin: tipoUsuario === "admin",
      });

      await usuarioRef.update({
        authUid: authUser.uid,
        senha: admin.firestore.FieldValue.delete(),
        atualizadoEm: admin.firestore.Timestamp.now(),
      });

      const customToken = await admin
        .auth()
        .createCustomToken(authUser.uid, {
          corretorId: docSnap.id,
          admin: tipoUsuario === "admin",
        });

      return {
        sucesso: true,
        customToken,
        message: "Login realizado com sucesso",
        corretor: {
          id: docSnap.id,
          nome: usuario.nome || "",
          email: usuario.email || email,
          ativo: usuario.ativo !== false,
          plano,
          tipoUsuario,
          planoStatus,
          planoIniciadoEm,
          planoExpiraEm,
          planoOrigem,
        },
      };
    } catch (error: any) {
      console.error("❌ ERRO loginCorretor:", error);

      if (error instanceof HttpsError) {
        throw error;
      }

      throw new HttpsError(
        "internal",
        error?.message || "Erro desconhecido."
      );
    }
  }
);