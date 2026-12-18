import { ReactNode, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";

interface ProtectedRouteProps {
  children: ReactNode;
}

export default function ProtectedRoute({ children }: ProtectedRouteProps) {
  const [estado, setEstado] = useState<"carregando" | "logado" | "deslogado">(
    "carregando"
  );

  useEffect(() => {
    return onAuthStateChanged(auth, (usuario) => {
      setEstado(usuario ? "logado" : "deslogado");
    });
  }, []);

  if (estado === "carregando") {
    return null;
  }

  if (estado === "deslogado" || !localStorage.getItem("corretor")) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
