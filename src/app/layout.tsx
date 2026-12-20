import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { Dropdown, type NavItem, TopNav } from "@/components/TopNav";
import { Avatar } from "@/components/Avatar";
import { pendingDeckChangeCount, photoVersions } from "@/lib/queries";
import { isDecember } from "@/lib/retro";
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
  const nav: NavItem[] = [
    { href: "/leaderboard", label: "Leaderboard" },
    { href: "/calendario", label: "Calendário" },
    { href: "/jogadores", label: "Jogadores" },
  ];
  if (isDecember()) nav.push({ href: "/retrospectiva", label: "Retrospectiva" });
  if (player) nav.push({ href: "/meus-jogos", label: "Meus jogos" }, { href: "/meus-decks", label: "Meus decks" });
  const pendingChanges = player?.isOrganizer ? await pendingDeckChangeCount() : 0;
  const organizer: NavItem[] = player?.isOrganizer
    ? [
        { href: "/organizador/dias", label: "Resultados dos dias de jogo" },
        { href: "/organizador/jogadores", label: "Cadastro de jogadores" },
        { href: "/organizador/conquistas", label: "Conquistas" },
        { href: "/organizador/pedidos", label: pendingChanges ? `Trocas de deck (${pendingChanges})` : "Trocas de deck" },
        ...(isDecember() ? [] : [{ href: "/retrospectiva", label: "Prévia da retrospectiva" }]),
      ]
    : [];
  return (
    <html lang="pt-BR" className={`${sans.variable} ${gothic.variable} ${book.variable}`}>
      <body>
        <header className="top">
          <Link href="/leaderboard" className="top-brand">
            <span className="pb-mark" aria-hidden />
            <span className="name">POWERBASE NL</span>
          </Link>
          <TopNav items={nav} organizer={organizer} />
          <div className="top-user">
            {player ? (
              <Dropdown
                align="right"
                className="me"
                summary={
                  <>
                    <span>{player.veknId ? `VEKN ${player.veknId}` : player.name}</span>
                    <Avatar playerId={player.id} name={player.name} version={photoVersion} />
                  </>
                }
              >
                <Link href="/minha-conta">Minha conta</Link>
                <Link href={`/jogadores/${player.id}`}>Meu perfil</Link>
                <form action={logout}>
                  <button type="submit">Sair</button>
                </form>
              </Dropdown>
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
