import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { markNotificationsRead } from "@/app/actions/account";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { Dropdown, type NavItem, TopNav } from "@/components/TopNav";
import { Avatar } from "@/components/Avatar";
import { todayIso } from "@/lib/dates";
import { MARKET_NAME } from "@/lib/market";
import { pendingDeckChangeCount, photoVersions } from "@/lib/queries";
import { ensureGameDayReminders } from "@/lib/reminders";
import { isDecember } from "@/lib/retro";
import { currentPlayer } from "@/lib/session";
import { Cinzel, Cormorant_Garamond, Inter } from "next/font/google";
import "./globals.css";
import "./theme-light.css";

const sans = Inter({ subsets: ["latin"], display: "swap", variable: "--font-sans" });
const gothic = Cinzel({ subsets: ["latin"], display: "swap", variable: "--font-gothic" });
const book = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "500"], style: ["normal", "italic"], display: "swap", variable: "--font-book" });

export const metadata: Metadata = {
  title: "Powerbase NL",
  description: "Leaderboard do playgroup de V:TES",
  icons: { icon: "/icon-192.png", apple: "/apple-icon.png" },
  appleWebApp: { capable: true, title: "Powerbase", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#3a0308" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const player = await currentPlayer();
  const [theme, text] = ((await cookies()).get("pb_display")?.value ?? "escuro.normal").split(".");
  const displayClass = `${theme === "claro" ? "theme-light" : ""} ${text === "grande" ? "text-lg" : ""}`;
  const photoVersion = player ? (await photoVersions([player.id])).get(player.id) : undefined;
  const nav: NavItem[] = [
    { href: "/leaderboard", label: "Leaderboard" },
    { href: "/calendario", label: "Calendário" },
    { href: "/jogadores", label: "Jogadores" },
    { href: "/aprender", label: "Aprender" },
  ];
  if (isDecember()) nav.push({ href: "/retrospectiva", label: "Retrospectiva" });
  if (player) nav.splice(3, 0, { href: "/market-square", label: MARKET_NAME });
  if (player) nav.push({ href: "/meus-jogos", label: "Meus jogos" }, { href: "/meus-decks", label: "Meus decks" });
  const pendingChanges = player?.isOrganizer ? await pendingDeckChangeCount() : 0;
  if (player) await ensureGameDayReminders(player.id, todayIso()).catch(() => {});
  const db = await getDb();
  const notes = player
    ? await db.select().from(schema.notifications).where(eq(schema.notifications.playerId, player.id)).orderBy(desc(schema.notifications.createdAt)).limit(6)
    : [];
  const unread = player
    ? (await db.select({ id: schema.notifications.id }).from(schema.notifications).where(and(eq(schema.notifications.playerId, player.id), isNull(schema.notifications.readAt)))).length
    : 0;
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
    <html lang="pt-BR" className={`${sans.variable} ${gothic.variable} ${book.variable} ${displayClass}`}>
      <body>
        <header className="top">
          <Link href="/leaderboard" className="top-brand">
            <span className="pb-mark" aria-hidden />
            <span className="name">POWERBASE NL</span>
          </Link>
          <TopNav items={nav} organizer={organizer} />
          <div className="top-user">
            {player && (
              <Dropdown
                align="right"
                className="bell"
                summary={
                  <span className="bell-btn" aria-label={unread ? `${unread} avisos novos` : "Avisos"}>
                    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z" /></svg>
                    {unread > 0 && <b>{unread > 9 ? "9+" : unread}</b>}
                  </span>
                }
              >
                <div className="bell-head">
                  <strong>Avisos</strong>
                  {unread > 0 && (
                    <form action={markNotificationsRead}>
                      <button type="submit">Marcar como lidos</button>
                    </form>
                  )}
                </div>
                {notes.length === 0 ? (
                  <p className="bell-empty">Nenhum aviso ainda.</p>
                ) : (
                  notes.map((n) => (
                    <Link key={n.id} href={n.href || "/minha-conta#avisos"} className={`bell-item ${n.readAt ? "" : "new"}`}>
                      {n.text}
                    </Link>
                  ))
                )}
                <Link href="/minha-conta#avisos" className="bell-all">Ver todos na Minha conta</Link>
              </Dropdown>
            )}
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
