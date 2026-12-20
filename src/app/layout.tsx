import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { currentPlayer } from "@/lib/session";
import "./globals.css";

export const metadata: Metadata = {
  title: "Powerbase NL",
  description: "Leaderboard do playgroup de V:TES",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const player = await currentPlayer();
  return (
    <html lang="pt-BR">
      <body>
        <header className="top">
          <span className="brand">POWERBASE NL</span>
          <Link href="/leaderboard">Leaderboard</Link>
          {player && <Link href="/meus-jogos">Meus jogos</Link>}
          {player && <Link href="/meus-decks">Meus decks</Link>}
          {player?.isOrganizer && <Link href="/organizador/dias">Dias de jogo</Link>}
          {player?.isOrganizer && <Link href="/organizador/jogadores">Jogadores</Link>}
          {player ? (
            <>
              <Link href="/minha-conta">{player.name}</Link>
              <form action={logout}>
                <button className="secondary" type="submit">Sair</button>
              </form>
            </>
          ) : (
            <Link href="/entrar">Entrar</Link>
          )}
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
