import { asc, desc } from "drizzle-orm";
import { AuditList } from "@/components/AuditList";
import { getDb, schema } from "@/db";
import { requireOrganizer } from "@/lib/auth";
import { auditRows } from "@/lib/auditQueries";

export const metadata = { title: "Registro de ações · Powerbase NL" };

const KINDS = [
  { key: "", label: "Tudo" },
  { key: "mesa", label: "Mesas" },
  { key: "partida", label: "Sorteios" },
  { key: "dia", label: "Dias de jogo" },
  { key: "jogador", label: "Jogadores" },
  { key: "conquista", label: "Conquistas" },
  { key: "conta", label: "Contas" },
  { key: "bug", label: "Problemas reportados" },
];

export default async function RegistroPage({ searchParams }: { searchParams: Promise<{ tipo?: string; quem?: string; dia?: string }> }) {
  await requireOrganizer();
  const sp = await searchParams;
  const kind = KINDS.find((k) => k.key === sp.tipo)?.key ?? "";
  const db = await getDb();
  const [players, days, rows] = await Promise.all([
    db.select({ id: schema.players.id, name: schema.players.name }).from(schema.players).orderBy(asc(schema.players.name)),
    db.select({ id: schema.gameDays.id, date: schema.gameDays.date, kind: schema.gameDays.kind, tournamentName: schema.gameDays.tournamentName }).from(schema.gameDays).orderBy(desc(schema.gameDays.date)).limit(40),
    auditRows({ kind: kind || undefined, actorId: Number(sp.quem) || undefined, gameDayId: Number(sp.dia) || undefined }),
  ]);
  return (
    <>
      <h1>Registro de ações</h1>
      <p className="muted">Quem fez o quê: sorteios, relógio, eliminações, VP, resultados, cadastro e conquistas. Mostra as 200 mais recentes do filtro.</p>
      <form className="au-filters" method="get">
        <select name="tipo" defaultValue={kind} aria-label="Tipo">
          {KINDS.map((k) => (
            <option key={k.key} value={k.key}>{k.label}</option>
          ))}
        </select>
        <select name="quem" defaultValue={sp.quem ?? ""} aria-label="Quem">
          <option value="">Qualquer pessoa</option>
          {players.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <select name="dia" defaultValue={sp.dia ?? ""} aria-label="Dia de jogo">
          <option value="">Qualquer dia</option>
          {days.map((d) => (
            <option key={d.id} value={d.id}>{d.date.split("-").reverse().join("/")}{d.kind === "torneio" ? ` · ${d.tournamentName}` : ""}</option>
          ))}
        </select>
        <button type="submit">Filtrar</button>
      </form>
      <section className="panel">
        <AuditList rows={rows} />
      </section>
    </>
  );
}
