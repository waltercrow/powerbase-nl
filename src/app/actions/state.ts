export type ActionState = {
  error?: string;
  errors?: string[];
  message?: string;
  warnings?: string[];
  code?: string;
  /** Link para copiar (ex.: link de acesso). */
  link?: string;
};
