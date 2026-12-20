import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { type NavItem, TopNav } from "@/components/TopNav";
import { Avatar } from "@/components/Avatar";
import { photoVersions } from "@/lib/queries";
import { currentPlayer } from "@/lib/session";
import { Cinzel, Cormorant_Garamond, Inter } from "next/font/google";
import "./globals.css";

const sans = Inter({ subsets: ["latin"], display: "swap", variable: "--font-sans" });
const gothic = Cinzel({ subsets: ["latin"], display: "swap", variable: "--font-gothic" });
const book = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "500"], style: ["normal", "italic"], display: "swap", variable: "--font-book" });

export const metadata: Metadata = {
  title: "Powerbase NL",
  description: "Leaderboard do playgroup de V:TES",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const player = await currentPlayer();
  const photoVersion = player ? (await photoVersions([player.id])).get(player.id) : undefined;
  const nav: NavItem[] = [{ href: "/leaderboard", label: "Leaderboard" }];
  if (player) nav.push({ href: "/meus-jogos", label: "Meus jogos" }, { href: "/meus-decks", label: "Meus decks" });
  if (player?.isOrganizer) nav.push({ href: "/organizador/dias", label: "Dias de jogo" }, { href: "/organizador/jogadores", label: "Jogadores" });
  return (
    <html lang="pt-BR" className={`${sans.variable} ${gothic.variable} ${book.variable}`}>
      <body>
        <header className="top">
          <Link href="/leaderboard" className="top-brand">
            <span className="pb-mark" aria-hidden />
            <span className="name">POWERBASE NL</span>
          </Link>
          <TopNav items={nav} />
          <div className="top-user">
            {player ? (
              <>
                <Link href="/minha-conta" className="me" title="Minha conta">
                  <span>{player.veknId ? `VEKN ${player.veknId}` : player.name}</span>
                  <Avatar playerId={player.id} name={player.name} version={photoVersion} />
                </Link>
                <form action={logout}>
                  <button type="submit">Sair</button>
                </form>
              </>
            ) : (
              <Link href="/entrar" className="enter">Entrar</Link>
            )}
          </div>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
