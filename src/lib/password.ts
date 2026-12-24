/** Critérios de senha segura. Sem "server-only": o formulário mostra os mesmos critérios enquanto a pessoa digita. */
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

const COMMON = [
  "senha", "password", "passw0rd", "qwerty", "asdfgh", "zxcvbn", "123456", "654321", "abcdef", "abc123", "111111", "000000",
  "admin", "letmein", "iloveyou", "teamo", "brasil", "flamengo", "corinthians", "palmeiras", "vampire", "vampiro", "jyhad", "vtes",
  "powerbase", "methuselah", "matusalem", "camarilla", "sabbat",
];

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export type PasswordRule = { label: string; ok: boolean };

/** Lista de critérios com o estado de cada um. `personal` são o nome e o VEKN ID do jogador. */
export function passwordRules(password: string, personal: string[] = []): PasswordRule[] {
  const text = plain(password.normalize("NFKC"));
  const mine = personal.flatMap((p) => plain(p).split(/\s+/)).filter((w) => w.length >= 3);
  // Tira o que é fácil de adivinhar: o que sobra precisa segurar a senha sozinho.
  const strip = (words: string[]) => words.reduce((s, w) => s.replaceAll(w, ""), text);
  const varied = new Set(text).size >= 6;
  return [
    { label: `Pelo menos ${PASSWORD_MIN} caracteres (uma frase serve)`, ok: password.length >= PASSWORD_MIN && password.length <= PASSWORD_MAX },
    { label: "Sem repetir sempre os mesmos caracteres", ok: varied },
    { label: "Sem depender de palavras ou sequências comuns, como senha ou 123456", ok: varied && strip(COMMON).length >= 8 },
    { label: "Sem depender do seu nome ou do VEKN ID", ok: text.length > 0 && strip(mine).length >= 8 },
  ];
}
