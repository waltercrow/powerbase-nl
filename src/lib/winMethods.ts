/** Como o campeão venceu a mesa. */
export const WIN_METHODS = [
  { key: "bleed", label: "Bleed", hint: "tirou o pool das presas" },
  { key: "combate", label: "Combate", hint: "venceu na porrada" },
  { key: "voto", label: "Voto", hint: "política e referendos" },
  { key: "tempo", label: "Tempo", hint: "o relógio acabou" },
  { key: "outro", label: "Outro", hint: "combo, deck out ou outro jeito" },
] as const;
export type WinMethod = (typeof WIN_METHODS)[number]["key"];
export const winMethodLabel = (k: string | null | undefined) => WIN_METHODS.find((m) => m.key === k)?.label ?? null;
