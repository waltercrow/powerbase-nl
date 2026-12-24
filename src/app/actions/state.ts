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
export type AccessResult = { ok?: true; error?: string; confirm?: true; codes?: string[] };
