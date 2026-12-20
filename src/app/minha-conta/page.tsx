import Link from "next/link";
import { asc, gte } from "drizzle-orm";
import { logout } from "@/app/actions/auth";
import { setOwnVeknId } from "@/app/actions/players";
import { ActionForm } from "@/components/ActionForm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";
import { todayIso } from "@/lib/dates";
import { initials } from "@/lib/initials";
import { missingDeckCount, photoVersions, playerDecks, playerHistory } from "@/lib/queries";
import { OwnCode } from "./OwnCode";
import { PhotoUpload } from "./PhotoUpload";

const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

export default async function MinhaContaPage() {
  const player = await requirePlayer();
  const db = await getDb();
  const [photos, missing, decks, history, [next]] = await Promise.all([
    photoVersions([player.id]),
    missingDeckCount(player.id),
    playerDecks(player.id),
    playerHistory(player.id),
    db.select().from(schema.gameDays).where(gte(schema.gameDays.date, todayIso())).orderBy(asc(schema.gameDays.date)).limit(1),
  ]);
  const version = photos.get(player.id);
  const since = history.length ? history[history.length - 1].date.slice(0, 4) : String(player.createdAt.getFullYear());

  return (
    <div className="mc">
      <div className="lb-head">
        <div>
          <h1>Minha conta</h1>
          <p className="lb-sub">Sua foto, seu VEKN ID e o código que você usa para entrar.</p>
        </div>
        <Link className="btn-ghost" href={`/jogadores/${player.id}`}>Ver meu perfil público →</Link>
      </div>

      <section className="panel mc-hero">
        <PhotoUpload current={version ? `/api/fotos/${player.id}?v=${version}` : null} initials={initials(player.name)} />
        <div className="mc-id">
          <h2>{player.name}</h2>
          <p>
            {player.isOrganizer && <span className="chip gold">Organizador</span>}
            <span className="dim">No playgroup desde {since}</span>
          </p>
        </div>
      </section>

      <div className="mc-grid">
        <section className="panel">
          <h3>VEKN ID</h3>
          {player.veknId ? (
            <>
              <p className="mc-big">{player.veknId}</p>
              <p className="faint">
                {player.archonUid ? "Vinculado ao Archon. " : ""}Para corrigir o número, fale com o organizador.
              </p>
            </>
          ) : (
            <>
              <p className="faint">
                Ainda sem VEKN ID. Crie sua conta em{" "}
                <a href="https://archon.vekn.net" target="_blank" rel="noreferrer">archon.vekn.net</a> e informe o número aqui.
              </p>
              <ActionForm action={setOwnVeknId} submitLabel="Salvar VEKN ID" className="mc-vekn">
                <input name="veknId" inputMode="numeric" required placeholder="ex.: 3200322" aria-label="VEKN ID" />
              </ActionForm>
            </>
          )}
        </section>

        <section className="panel">
          <h3>Código de acesso</h3>
          <p className="faint">
            Você entra no site com o código que recebeu do organizador. Se outra pessoa souber dele, ou se você quiser trocar, gere um novo.
          </p>
          <OwnCode />
        </section>

        <section className="panel mc-links">
          <h3>Atalhos</h3>
          <Link href="/meus-jogos">
            <strong>Meus jogos</strong>
            <small>{missing > 0 ? `${missing} ${missing === 1 ? "dia" : "dias"} sem deck informado` : `${history.length} ${history.length === 1 ? "dia jogado" : "dias jogados"}`}</small>
            {missing > 0 && <span className="mc-dot" />}
          </Link>
          <Link href="/meus-decks">
            <strong>Meus decks</strong>
            <small>{decks.length ? `${decks.length} ${decks.length === 1 ? "deck" : "decks"}` : "nenhum deck importado"}</small>
          </Link>
          <Link href="/calendario">
            <strong>Calendário</strong>
            <small>{next ? `Próximo jogo: ${longDate(next.date)}${next.location ? ` · ${next.location}` : ""}` : "Nenhum dia de jogo marcado"}</small>
          </Link>
        </section>
      </div>

      <form action={logout} className="mc-logout">
        <button type="submit" className="secondary">Sair da conta</button>
      </form>
    </div>
  );
}
