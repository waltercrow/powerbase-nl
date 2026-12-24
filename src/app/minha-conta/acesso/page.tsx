import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { recoveryCodesLeft } from "@/lib/access";
import { requirePlayer } from "@/lib/auth";
import { AccessKeys } from "./AccessKeys";

export const metadata = { title: "Como você entra · Powerbase NL" };

const day = (d: Date) => d.toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Sao_Paulo" });

export default async function AcessoPage() {
  const player = await requirePlayer();
  const db = await getDb();
  const [keys, left, password] = await Promise.all([
    db.select().from(schema.passkeys).where(eq(schema.passkeys.playerId, player.id)).orderBy(asc(schema.passkeys.createdAt)),
    recoveryCodesLeft(player.id),
    db.select({ id: schema.passwordLogins.playerId }).from(schema.passwordLogins).where(eq(schema.passwordLogins.playerId, player.id)),
  ]);
  return (
    <div className="pk">
      <div className="lb-head">
        <div>
          <h1>Como você entra</h1>
          <p className="lb-sub">Escolha a chave de acesso, a senha com autenticador, ou as duas. Nenhuma depende do organizador.</p>
        </div>
      </div>
      <AccessKeys
        keys={keys.map((k) => ({ id: k.id, label: k.label, created: day(k.createdAt), used: k.lastUsedAt ? day(k.lastUsedAt) : null }))}
        codesLeft={left}
        hasPassword={password.length > 0}
        username={player.veknId ?? player.name}
        personal={[player.name, player.veknId ?? ""]}
      />
      <p className="pk-foot">
        <Link href="/meus-jogos">Ir para Meus jogos →</Link>
        <Link href="/minha-conta#dados">Voltar para Minha conta</Link>
      </p>
    </div>
  );
}
