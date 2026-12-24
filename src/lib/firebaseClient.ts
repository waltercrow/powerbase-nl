"use client";

import { FirebaseError, initializeApp } from "firebase/app";
import {
  browserPopupRedirectResolver,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  initializeAuth,
  inMemoryPersistence,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  type Auth,
} from "firebase/auth";
import { firebaseConfig, firebaseEmulator } from "./firebaseConfig";

let auth: Auth | null = null;

function getAuth() {
  if (auth) return auth;
  // A sessão é do site: o Firebase só prova quem é e não fica guardado no aparelho.
  auth = initializeAuth(initializeApp(firebaseConfig!), { persistence: inMemoryPersistence, popupRedirectResolver: browserPopupRedirectResolver });
  auth.languageCode = "pt-BR";
  if (firebaseEmulator) connectAuthEmulator(auth, firebaseEmulator, { disableWarnings: true });
  return auth;
}

export async function googleToken() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return (await signInWithPopup(getAuth(), provider)).user.getIdToken();
}

/** Devolve o token, ou nulo se o e-mail ainda não foi confirmado (e manda o link). */
export async function passwordToken(email: string, password: string, create: boolean) {
  const { user } = await (create ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(getAuth(), email, password);
  if (user.emailVerified) return user.getIdToken();
  await sendEmailVerification(user);
  return null;
}

/** Depois de a pessoa abrir o link do e-mail. */
export async function verifiedToken() {
  const user = getAuth().currentUser;
  await user?.reload();
  return user?.emailVerified ? user.getIdToken(true) : null;
}

export const resetPassword = (email: string) => sendPasswordResetEmail(getAuth(), email);

const MESSAGES: Record<string, string> = {
  "auth/popup-closed-by-user": "A janela do Google foi fechada antes de terminar.",
  "auth/cancelled-popup-request": "A janela do Google foi fechada antes de terminar.",
  "auth/popup-blocked": "O navegador bloqueou a janela do Google. Permita pop-ups neste site e tente de novo.",
  "auth/invalid-credential": "E-mail ou senha não conferem. Se você ainda não tem senha, toque em Criar senha.",
  "auth/wrong-password": "E-mail ou senha não conferem.",
  "auth/user-not-found": "E-mail ou senha não conferem.",
  "auth/email-already-in-use": "Esse e-mail já tem login. Entre com o Google ou toque em Esqueci a senha.",
  "auth/operation-not-allowed": "O login com e-mail e senha ainda não está ligado. Entre com o Google.",
  "auth/invalid-email": "Confira o e-mail digitado.",
  "auth/weak-password": "Escolha uma senha mais forte.",
  "auth/too-many-requests": "Muitas tentativas. Espere alguns minutos.",
  "auth/network-request-failed": "Sem conexão com o Google. Tente de novo.",
};

export function explainFirebase(e: unknown) {
  return (e instanceof FirebaseError && MESSAGES[e.code]) || "Não deu para entrar por aqui. Se abriu pelo WhatsApp ou Instagram, escolha “Abrir no navegador” e tente de novo.";
}
