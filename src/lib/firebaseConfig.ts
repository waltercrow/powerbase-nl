export type FirebaseConfig = { apiKey: string; authDomain: string; projectId: string; appId?: string };

/**
 * Projeto do Firebase que cuida do login com Google e com e-mail e senha.
 * Estes dados são públicos (vão para o navegador de todo mundo): quem protege é a lista de domínios autorizados do projeto.
 */
const PROJECT: FirebaseConfig | null = null;

const fromEnv = process.env.NEXT_PUBLIC_FIREBASE_CONFIG;
/** Sem projeto, os botões do Firebase não aparecem. */
export const firebaseConfig: FirebaseConfig | null = fromEnv ? (JSON.parse(fromEnv) as FirebaseConfig) : PROJECT;

/** Simulador local, só para desenvolvimento. */
export const firebaseEmulator = process.env.NODE_ENV === "production" ? undefined : process.env.NEXT_PUBLIC_FIREBASE_EMULATOR;
