import type { MetadataRoute } from "next";

/** Permite instalar o site como app no celular (atalho na tela inicial, abre sem a barra do navegador). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Powerbase NL",
    short_name: "Powerbase",
    description: "Leaderboard, calendário e decks do playgroup de V:TES",
    start_url: "/leaderboard",
    display: "standalone",
    background_color: "#0d0b0e",
    theme_color: "#3a0308",
    lang: "pt-BR",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
