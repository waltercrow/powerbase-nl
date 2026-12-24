import { SENTRY_DSN, sentryOptions } from "@/lib/errorReport";

/** Aviso de erros do navegador, carregado à parte para não atrasar a abertura do site. */
if (SENTRY_DSN) import("@sentry/nextjs").then((Sentry) => Sentry.init(sentryOptions)).catch(() => {});
