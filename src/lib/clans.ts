// Clãs do VTES, com uma cor para o selo no perfil. O símbolo oficial vem de /public/vtes; sem ele, o selo usa as iniciais.
export const CLANS: { name: string; color: string }[] = [
  { name: "Banu Haqim", color: "#7a1f1f" },
  { name: "Brujah", color: "#b5651d" },
  { name: "Gangrel", color: "#5b7a3a" },
  { name: "Hecata", color: "#4a5a6a" },
  { name: "Lasombra", color: "#3a2a5a" },
  { name: "Malkavian", color: "#6a3a8a" },
  { name: "Ministry", color: "#8a6a1a" },
  { name: "Nosferatu", color: "#4a5a3a" },
  { name: "Ravnos", color: "#9a3a3a" },
  { name: "Salubri", color: "#2a6a7a" },
  { name: "Toreador", color: "#a03a6a" },
  { name: "Tremere", color: "#7a1a3a" },
  { name: "Tzimisce", color: "#5a2a2a" },
  { name: "Ventrue", color: "#2a4a8a" },
  { name: "Gargoyle", color: "#5a5a5a" },
  { name: "Kiasyd", color: "#3a5a7a" },
  { name: "Caitiff", color: "#6a6a6a" },
  { name: "Pander", color: "#5a4a3a" },
];

export const clanColor = (name: string | null | undefined) => CLANS.find((c) => c.name === name)?.color ?? "#6a1b5a";
export const clanMark = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
