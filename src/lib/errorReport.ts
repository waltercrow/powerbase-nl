import type { ErrorEvent } from "@sentry/nextjs";

const PROJECT_DSN = "https://b32ecc3c0b7f38581db4eb72dc7f22c0@o4512657639342080.ingest.us.sentry.io/4512680964784128";

/** Endereço do projeto no Sentry. Não é segredo: só serve para enviar erros. No computador de quem programa, nada é enviado. */
export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN ?? (process.env.NODE_ENV === "production" ? PROJECT_DSN : "");

/** Links de acesso e de check-in levam a chave no endereço, então só o caminho segue. */
const path = (url: string) => url.replace(/[?#].*$/, "");

/** Tira do aviso o que pode identificar alguém: endereço completo, cookies, cabeçalhos e valores enviados ao banco. */
export function scrub(event: ErrorEvent): ErrorEvent {
  delete event.user;
  delete event.breadcrumbs;
  delete event.extra;
  if (event.request) event.request = { method: event.request.method, url: event.request.url && path(event.request.url) };
  for (const e of event.exception?.values ?? []) {
    if (e.value) e.value = e.value.replace(/\bparams:[\s\S]*/, "params: (oculto)").replace(/[^\s@"'<>]+@[^\s@"'<>]+/g, "(e-mail)");
  }
  return event;
}

export const sentryOptions = {
  dsn: SENTRY_DSN,
  tracesSampleRate: 0,
  maxBreadcrumbs: 0,
  dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false, databaseQueryData: false, stackFrameVariables: false },
  beforeSend: scrub,
};
