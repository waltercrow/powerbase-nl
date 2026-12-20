import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { Avatar } from "@/components/Avatar";
import { getDb, schema } from "@/db";
import { parsePeriod } from "@/lib/period";
import { photoVersions, resultRowsForPeriod } from "@/lib/queries";
import { computeStandings } from "@/lib/ranking";

export default async function JogadoresPage() {
  const db = await getDb();
  const period = parsePeriod(undefined);
  const [players, rows, photos] = await Promise.all([
    db.select().from(schema.players).where(eq(schema.players.active, true)).orderBy(asc(schema.players.name)),
    resultRowsForPeriod(period),
    photoVersions(),
  ]);
  const standing = new Map(computeStandings(rows).map((s) => [s.playerId, s]));

  return (
    <>
      <div className="lb-head">
        <div>
          <h1>Jogadores</h1>
          <p className="lb-sub">{players.length} jogadores no playgroup · números da {period.label.toLowerCase()}</p>
        </div>
      </div>
      <div className="player-grid">
        {players.map((p) => {
          const s = standing.get(p.id);
          return (
            <Link key={p.id} href={`/jogadores/${p.id}`} className="player-card">
              <Avatar playerId={p.id} name={p.name} version={photos.get(p.id)} size={56} />
              <div className="who">
                <strong>{p.name}</strong>
                <small>{p.veknId ? `VEKN ${p.veknId}` : "Convidado"}</small>
              </div>
              <div className="pc-stats">
                {s ? (
                  <>
                    <span><b>{s.position}º</b> no ranking</span>
                    <span><b>{s.gw}</b> GW · <b>{s.tables}</b> mesas</span>
                  </>
                ) : (
                  <span className="faint">Sem jogos na temporada</span>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
