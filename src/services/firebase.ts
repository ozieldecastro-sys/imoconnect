import { initializeApp, getApps, getApp } from "firebase/app";
import { getFunctions } from "firebase/functions";

const firebaseConfig = {
  apiKey: "AIzaSyDC0gbvmEqnq4dnNlao_wMj8re1FRs4m3Y",
  authDomain: "imoconnect-9d71c.firebaseapp.com",
  projectId: "imoconnect-9d71c",
  storageBucket: "imoconnect-9d71c.firebasestorage.app",
  messagingSenderId: "808329915206",
  appId: "1:808329915206:web:acd4079f720273c2651347",
};

// 🔥 CORREÇÃO PRINCIPAL AQUI
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

export const functions = getFunctions(app);