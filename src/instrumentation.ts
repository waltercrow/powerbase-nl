import type { Instrumentation } from "next";
import { SENTRY_DSN, sentryOptions } from "@/lib/errorReport";

/** Aviso de erros do servidor para o organizador, pelo Sentry. Desligado enquanto não houver NEXT_PUBLIC_SENTRY_DSN. */
export async function register() {
  if (!SENTRY_DSN || process.env.NEXT_RUNTIME !== "nodejs") return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.init(sentryOptions);
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!SENTRY_DSN || process.env.NEXT_RUNTIME !== "nodejs") return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(...args);
  await Sentry.flush(2000);
};
