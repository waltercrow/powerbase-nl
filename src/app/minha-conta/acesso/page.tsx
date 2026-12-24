import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { recoveryCodesLeft } from "@/lib/access";
import { requirePlayer } from "@/lib/auth";
import { AccessKeys } from "./AccessKeys";

export const metadata = { title: "Chave de acesso · Powerbase NL" };

const day = (d: Date) => d.toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Sao_Paulo" });

export default async function AcessoPage() {
  const player = await requirePlayer();
  const db = await getDb();
  const [keys, left] = await Promise.all([
    db.select().from(schema.passkeys).where(eq(schema.passkeys.playerId, player.id)).orderBy(asc(schema.passkeys.createdAt)),
    recoveryCodesLeft(player.id),
  ]);
  return (
    <div className="pk">
      <div className="lb-head">
        <div>
          <h1>Chave de acesso</h1>
          <p className="lb-sub">Entre com a digital, o rosto ou o PIN do aparelho, sem depender do organizador.</p>
        </div>
      </div>
      <AccessKeys
        keys={keys.map((k) => ({ id: k.id, label: k.label, created: day(k.createdAt), used: k.lastUsedAt ? day(k.lastUsedAt) : null }))}
        codesLeft={left}
      />
      <p className="pk-foot">
        <Link href="/meus-jogos">Ir para Meus jogos →</Link>
        <Link href="/minha-conta#dados">Voltar para Minha conta</Link>
      </p>
    </div>
  );
}
