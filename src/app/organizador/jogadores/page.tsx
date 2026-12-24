import Link from "next/link";
import { asc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireOrganizer } from "@/lib/auth";
import { todayIso } from "@/lib/dates";
import { archonConfig, sessionSecret } from "@/lib/env";
import { mailEnabled } from "@/lib/mail";
import { unseal } from "@/lib/secrets";
import { AccessRequests, type AccessRequestRow } from "./AccessRequests";
import { photoVersions } from "@/lib/queries";
import { deletionDate } from "@/lib/deletion";
import { PlayersAdmin, type AdminPlayer } from "./PlayersAdmin";

export const metadata = { title: "Cadastro de jogadores · Powerbase NL" };

export default async function CadastroJogadoresPage() {
  const me = await requireOrganizer();
  const db = await getDb();
  const year = todayIso().slice(0, 4);
  const [players, rows, photos, keys, passwords] = await Promise.all([
    db.select().from(schema.players).orderBy(asc(schema.players.name)),
    db
      .select({ playerId: schema.results.playerId, date: schema.gameDays.date })
      .from(schema.results)
      .innerJoin(schema.gameDays, eq(schema.gameDays.id, schema.results.gameDayId)),
    photoVersions(),
    db.selectDistinct({ playerId: schema.passkeys.playerId }).from(schema.passkeys),
    db.select({ playerId: schema.passwordLogins.playerId }).from(schema.passwordLogins),
  ]);
  const requests = await db.select().from(schema.accessRequests).where(isNull(schema.accessRequests.approvedAt)).orderBy(asc(schema.accessRequests.createdAt));
  const stats = new Map<number, { days: number; last: string | null }>();
  for (const r of rows) {
    const s = stats.get(r.playerId) ?? { days: 0, last: null };
    if (r.date.startsWith(year)) s.days += 1;
    if (!s.last || r.date > s.last) s.last = r.date;
    stats.set(r.playerId, s);
  }
  const own = new Set([...keys, ...passwords].map((k) => k.playerId));
  const list: AdminPlayer[] = players.map((p) => ({
    id: p.id,
    name: p.name,
    veknId: p.veknId,
    isOrganizer: p.isOrganizer,
    active: p.active,
    archon: Boolean(p.archonUid),
    ownAccess: own.has(p.id),
    deletionRequestedAt: p.deletionRequestedAt ? p.deletionRequestedAt.toISOString().slice(0, 10) : null,
    deletionOn: p.deletionRequestedAt ? deletionDate(p.deletionRequestedAt).toISOString().slice(0, 10) : null,
    deleted: p.deletedAt != null,
    createdAt: p.createdAt.toISOString().slice(0, 10),
    daysThisYear: stats.get(p.id)?.days ?? 0,
    lastGame: stats.get(p.id)?.last ?? null,
    photo: photos.get(p.id),
  }));

  const pending: AccessRequestRow[] = requests.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email ? unseal(r.email, sessionSecret()) : null,
    matchCode: r.matchCode,
    isNew: r.playerId == null,
    hasAccess: r.playerId != null && (own.has(r.playerId) || players.some((p) => p.id === r.playerId && p.emailHash != null)),
    when: r.createdAt.toLocaleDateString("pt-BR", { day: "numeric", month: "short", timeZone: "America/Sao_Paulo" }),
  }));

  return (
    <>
      <div className="cj-head">
        <div>
          <h1>Cadastro de jogadores</h1>
          <p className="muted">
            Cadastre quem chega no grupo, mande o acesso pelo WhatsApp e mantenha a lista em dia. {list.filter((p) => p.active).length} ativos, {year}:{" "}
            {list.filter((p) => p.daysThisYear > 0).length} jogaram pelo menos um dia.
          </p>
        </div>
      </div>
      {!(await mailEnabled()) && (
        <Link href="/minha-conta/acesso#email-do-site" className="notice">
          <span>
            <strong>Ligue o e-mail do site.</strong> Com ele, cada jogador recupera o próprio acesso, sem depender de você.
          </span>
          <span className="arrow">→</span>
        </Link>
      )}
      <AccessRequests rows={pending} />
      <PlayersAdmin players={list} me={me.id} year={year} archon={archonConfig() != null} />
    </>
  );
}
