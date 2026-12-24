import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { recoveryCodesLeft } from "@/lib/access";
import { requirePlayer } from "@/lib/auth";
import { maskEmail } from "@/lib/emailCode";
import { sessionSecret } from "@/lib/env";
import { unseal } from "@/lib/secrets";
import { mailAccount } from "@/lib/mail";
import { AccessKeys } from "./AccessKeys";

export const metadata = { title: "Como você entra · Powerbase NL" };

const day = (d: Date) => d.toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Sao_Paulo" });

export default async function AcessoPage({ searchParams }: { searchParams: Promise<{ motivo?: string }> }) {
  const player = await requirePlayer();
  const { motivo } = await searchParams;
  const db = await getDb();
  const mail = await mailAccount();
  const [keys, left, password] = await Promise.all([
    db.select().from(schema.passkeys).where(eq(schema.passkeys.playerId, player.id)).orderBy(asc(schema.passkeys.createdAt)),
    recoveryCodesLeft(player.id),
    db.select({ totp: schema.passwordLogins.totpSecret }).from(schema.passwordLogins).where(eq(schema.passwordLogins.playerId, player.id)),
  ]);
  return (
    <div className="pk">
      <div className="lb-head">
        <div>
          <h1>Como você entra</h1>
          <p className="lb-sub">Escolha a chave de acesso, uma senha com segundo fator, ou as duas. Nenhuma depende do organizador.</p>
        </div>
      </div>
      {motivo === "organizador" && keys.length + password.length === 0 && (
        <p className="msg warn">Para abrir as telas de organizador, proteja sua conta primeiro: crie a chave de acesso ou uma senha.</p>
      )}
      <AccessKeys
        keys={keys.map((k) => ({ id: k.id, label: k.label, created: day(k.createdAt), used: k.lastUsedAt ? day(k.lastUsedAt) : null }))}
        codesLeft={left}
        factor={password[0] ? (password[0].totp ? "app" : "email") : null}
        mail={mail != null}
        siteMail={player.isOrganizer && mail ? maskEmail(mail.user) : null}
        email={player.email ? maskEmail(unseal(player.email, sessionSecret())) : null}
        organizer={player.isOrganizer}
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
