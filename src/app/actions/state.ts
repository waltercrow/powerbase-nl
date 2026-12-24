export type ActionState = {
  error?: string;
  errors?: string[];
  message?: string;
  warnings?: string[];
  code?: string;
  /** Link para copiar (ex.: link de acesso). */
  link?: string;
};

/** Resposta das ações de acesso. `confirm` pede para a pessoa provar quem é antes de seguir. */
export type AccessResult = { ok?: true; error?: string; confirm?: true; codes?: string[]; need?: SecondFactor; sentTo?: string };

/** Segundo fator da senha. Em `need`, a senha está certa e falta o código. */
export type SecondFactor = "app" | "email";
