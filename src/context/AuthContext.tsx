import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { signOut } from "firebase/auth";
import { auth } from "../firebase";

interface UsuarioSistema {
  id: string;
  nome: string;
  email: string;
  perfil?: string;
  plano?: string;
  tipoUsuario?: string;
  ativo?: boolean;
}

interface AuthContextType {
  user: UsuarioSistema | null;
  usuario: UsuarioSistema | null;
  loading: boolean;
  logout: () => void;
  atualizarUsuarioLocal: (dadosAtualizados: Partial<UsuarioSistema>) => void;
  definirUsuario: (usuario: UsuarioSistema | null) => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  usuario: null,
  loading: true,
  logout: () => {},
  atualizarUsuarioLocal: () => {},
  definirUsuario: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioSistema | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const usuarioLocal = localStorage.getItem("corretor");

    if (usuarioLocal) {
      try {
        const parsed = JSON.parse(usuarioLocal);
        setUsuario(parsed);
      } catch {
        setUsuario(null);
      }
    }

    setLoading(false);
  }, []);

  function logout() {
    signOut(auth).catch(() => {});
    localStorage.removeItem("corretor");
    setUsuario(null);
  }

  function atualizarUsuarioLocal(dadosAtualizados: Partial<UsuarioSistema>) {
    setUsuario((anterior) => {
      if (!anterior) return anterior;

      const usuarioAtualizado = {
        ...anterior,
        ...dadosAtualizados,
      };

      localStorage.setItem("corretor", JSON.stringify(usuarioAtualizado));
      return usuarioAtualizado;
    });
  }

  function definirUsuario(novoUsuario: UsuarioSistema | null) {
    if (!novoUsuario) {
      localStorage.removeItem("corretor");
      setUsuario(null);
      return;
    }

    localStorage.setItem("corretor", JSON.stringify(novoUsuario));
    setUsuario(novoUsuario);
  }

  return (
    <AuthContext.Provider
      value={{
        user: usuario,
        usuario,
        loading,
        logout,
        atualizarUsuarioLocal,
        definirUsuario,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}