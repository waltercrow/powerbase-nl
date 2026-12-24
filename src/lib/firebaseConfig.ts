export type FirebaseConfig = { apiKey: string; authDomain: string; projectId: string; appId?: string };

/**
 * Projeto do Firebase que cuida do login com Google e com e-mail e senha.
 * Estes dados são públicos (vão para o navegador de todo mundo): quem protege é a lista de domínios autorizados do projeto.
 */
const PROJECT: FirebaseConfig | null = {
  apiKey: "AIzaSyD2JeNj4GdqeodRmWoZ2q3MeL7fH0VdIfc",
  authDomain: "powerbase-nl.firebaseapp.com",
  projectId: "powerbase-nl",
  appId: "1:1015574644394:web:827470ed4f6cfe0568b2d3",
};

const fromEnv = process.env.NEXT_PUBLIC_FIREBASE_CONFIG;
/** Sem projeto, os botões do Firebase não aparecem. */
export const firebaseConfig: FirebaseConfig | null = fromEnv ? (JSON.parse(fromEnv) as FirebaseConfig) : PROJECT;

/** Simulador local, só para desenvolvimento. */
export const firebaseEmulator = process.env.NODE_ENV === "production" ? undefined : process.env.NEXT_PUBLIC_FIREBASE_EMULATOR;
