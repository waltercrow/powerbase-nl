import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { markNotificationsRead } from "@/app/actions/account";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { Dropdown, MobileMenu, type NavItem, TopNav } from "@/components/TopNav";
import { Avatar } from "@/components/Avatar";
import { SiteTour, type TourStep } from "@/components/SiteTour";
import { todayIso } from "@/lib/dates";
import { MARKET_NAME } from "@/lib/market";
import { pendingDeckChangeCount, photoVersions } from "@/lib/queries";
import { ensureDeckReminder, ensureGameDayReminders } from "@/lib/reminders";
import { isRetroSeason } from "@/lib/retro";
import { purgeExpiredDeletions } from "@/lib/deletion";
import { syncPlayerDecks } from "@/lib/deckSync";
import { after } from "next/server";
import { currentPlayer } from "@/lib/session";
import { unreadWhispers } from "@/lib/communityData";
import { retroContribOpen } from "@/lib/settings";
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
  ];
  if (player) nav.splice(1, 0, { href: "/jogar", label: "Jogar" });
  if (isRetroSeason()) nav.push({ href: "/retrospectiva", label: "Retrospectiva" });
  if (player) nav.splice(4, 0, { href: "/market-square", label: MARKET_NAME });
  const whispers = player ? await unreadWhispers(player.id).catch(() => 0) : 0;
  if (player) nav.splice(5, 0, { href: "/elysium", label: whispers ? `Elysium (${whispers})` : "Elysium" });
  // Telas pessoais ficam no menu da foto (e na gaveta do celular), para o cabeçalho caber inteiro.
  const mine: NavItem[] = player
    ? [
        { href: "/meus-jogos", label: "Meus jogos" },
        { href: "/meus-decks", label: "Meus decks" },
        { href: "/minhas-estatisticas", label: "Minhas estatísticas" },
        { href: "/minha-conta", label: "Minha conta" },
        { href: "/grimorio", label: "Grimório (buscar cartas)" },
        { href: "/colecao", label: "Minha coleção" },
        { href: "/emprestimo", label: "Decks de empréstimo" },
        { href: "/torneios/campeoes", label: "Decks campeões" },
        { href: "/aprender", label: "Aprender a jogar" },
        // Bloco da retrospectiva: aparece para os jogadores quando o organizador abre nas configurações.
        ...(!player.isOrganizer && (await retroContribOpen(player))
          ? [
              { href: "/retrospectiva/votacao", label: "Prêmios do Sabá (votação)" },
              { href: "/retrospectiva/capsula", label: "Cápsula do tempo" },
            ]
          : []),
        { href: "/leaderboard?tour=1", label: "Fazer o tour do site" },
      ]
    : [];
  const pendingChanges = player?.isOrganizer ? await pendingDeckChangeCount() : 0;
  await purgeExpiredDeletions().catch(() => {});
  if (player) await ensureGameDayReminders(player.id, todayIso()).catch(() => {});
  if (player) await ensureDeckReminder(player.id, todayIso()).catch(() => {});
  // Atualiza os decks do jogador na origem (VDB...) depois de mandar a página, no máximo a cada 6 horas.
  if (player) after(() => syncPlayerDecks(player.id).catch(() => {}));
  const db = await getDb();
  const notes = player
    ? await db.select().from(schema.notifications).where(eq(schema.notifications.playerId, player.id)).orderBy(desc(schema.notifications.createdAt)).limit(6)
    : [];
  const unread = player
    ? (await db.select({ id: schema.notifications.id }).from(schema.notifications).where(and(eq(schema.notifications.playerId, player.id), isNull(schema.notifications.readAt)))).length
    : 0;
  const organizer: NavItem[] = player?.isOrganizer
    ? [
        { href: "/organizador/dias", label: "Dias de jogo, mesas e resultados" },
        { href: "/organizador/campeonatos", label: "Campeonatos e espólios" },
        { href: "/organizador/configuracoes", label: "Configurações" },
        { href: "/organizador/jogadores", label: "Cadastro de jogadores" },
        { href: "/organizador/conquistas", label: "Conquistas" },
        { href: "/organizador/registro", label: "Registro de ações" },
        { href: "/organizador/zerar", label: "Apagar dados de teste" },
        { href: "/organizador/pedidos", label: pendingChanges ? `Trocas de deck (${pendingChanges})` : "Trocas de deck" },
        ...(isRetroSeason() ? [] : [{ href: "/retrospectiva", label: "Prévia da retrospectiva" }]),
        { href: "/retrospectiva/votacao", label: "Prêmios do Sabá (votação)" },
        { href: "/retrospectiva/capsula", label: "Cápsula do tempo" },
      ]
    : [];
  const tour: TourStep[] = player
    ? [
        { href: "/leaderboard", place: "nav", title: "Leaderboard", text: "A classificação da temporada. O VP e as vitórias (GW) de cada dia de jogo somam aqui. Dá para ver por mês ou pelo ano inteiro." },
        { href: "/jogar", place: "nav", title: "Jogar", text: "A mesa do jogo: abra uma mesa, toque no + de cada lugar para sentar os jogadores e use o relógio. No fim, encerre e mande para o organizador validar." },
        { href: "/elysium", place: "nav", title: "Elysium", text: "A comunidade: o mural de recados, o Conclave (fórum com categorias e imagens) e os Sussurros, as conversas privadas." },
        { href: "/calendario", place: "nav", title: "Calendário", text: "Os próximos dias de jogo. Marque a sua disponibilidade para o organizador saber quantas mesas montar." },
        { href: "/market-square", place: "nav", title: MARKET_NAME, text: "Peça cartas emprestadas, ofereça as que você tem sobrando e veja a mesa e o lugar em que vai sentar no próximo jogo." },
        { href: "/jogadores", place: "nav", title: "Jogadores", text: "O perfil de cada um do grupo: decks, conquistas e histórico de jogos." },
        { href: "/aprender", place: "me", title: "Aprender", text: "O curso de V:TES do zero: como ler as cartas, as fases do turno, combate, regras e uma cola para imprimir." },
        ...(isRetroSeason() ? [{ href: "/retrospectiva", place: "nav" as const, title: "Retrospectiva", text: "O resumo do seu ano no playgroup, aberto na segunda quinzena de dezembro." }] : []),
        { href: "/meus-jogos", place: "me", title: "Meus jogos", text: "Os dias em que você jogou, com mesas e VP. Depois de cada jogo, informe aqui o deck que usou." },
        { href: "/meus-decks", place: "me", title: "Meus decks", text: "As suas listas de deck. Importe pelo link do VDB, Amaranth ou VTES Decks e use Simular partida para testar a mão antes de jogar." },
        { href: "/minha-conta", place: "me", title: "Minha conta", text: "Sua foto, avisos, preferências, aparência do site e o vínculo com a sua conta VEKN." },
        ...(player.isOrganizer
          ? [{ href: "/organizador/dias", place: "org" as const, title: "Dias de jogo", text: "Para o organizador: crie o dia, sorteie as mesas com o d30, abra a tela da mesa com o relógio e lance os resultados." }]
          : []),
      ]
    : [];
  return (
    <html lang="pt-BR" suppressHydrationWarning className={`${sans.variable} ${gothic.variable} ${book.variable} ${displayClass}`}>
      {theme === "auto" && (
        <head>
          {/* Dia e noite: segue o tema do aparelho, antes de pintar a página. */}
          <script
            dangerouslySetInnerHTML={{
              __html:
                "(function(){var m=matchMedia('(prefers-color-scheme: light)');function a(){document.documentElement.classList.toggle('theme-light',m.matches)}a();m.addEventListener('change',a)})()",
            }}
          />
        </head>
      )}
      <body>
        <header className="top">
          <Link href="/leaderboard" className="top-brand">
            <span className="pb-mark" aria-hidden />
            <span className="name">POWERBASE NL</span>
            <span className="beta-tag" title="O site está em teste. Achou um problema? Reporte em Minha conta.">beta</span>
          </Link>
          <TopNav items={nav} organizer={organizer} />
          <div className="top-user">
            {player && (
              <Link href="/grimorio" className="top-search" aria-label="Grimório: buscar cartas" title="Grimório: buscar cartas">
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden><path fill="currentColor" d="M10 4a6 6 0 1 0 3.47 10.89l4.82 4.82 1.41-1.41-4.82-4.82A6 6 0 0 0 10 4Zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z" /></svg>
              </Link>
            )}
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
                <div className="me-head">
                  <strong>{player.name}</strong>
                  {player.veknId && <small>VEKN {player.veknId}</small>}
                </div>
                {mine.map((i) => (
                  <Link key={i.href} href={i.href}>{i.label}</Link>
                ))}
                <form action={logout}>
                  <button type="submit">Sair</button>
                </form>
              </Dropdown>
            ) : (
              <Link href="/entrar" className="enter">Entrar</Link>
            )}
            <MobileMenu
              groups={[
                { title: "Navegar", items: nav },
                { title: "Minha área", items: mine },
                { title: "Organizador", items: organizer },
              ]}
              logout={player ? logout : undefined}
            />
          </div>
        </header>
        <main>{children}</main>
        {player && <SiteTour steps={tour} firstName={player.name.split(" ")[0]} />}
      </body>
    </html>
  );
}
