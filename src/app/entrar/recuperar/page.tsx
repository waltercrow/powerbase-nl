import { cookies } from "next/headers";
import Link from "next/link";
import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { firebaseConfig } from "@/lib/firebaseConfig";
import { mailEnabled } from "@/lib/mail";
import { deviceHash } from "@/lib/recovery";
import { currentPlayer } from "@/lib/session";
import { FirebaseLogin } from "../FirebaseLogin";
import { DeviceAccess } from "./DeviceAccess";
import { RecoverAccess } from "./RecoverAccess";

export const metadata = { title: "Recuperar acesso · Powerbase NL" };

export default async function RecuperarPage() {
  const me = await currentPlayer();
  if (me) {
    return (
      <div className="pk">
        <div className="lb-head"><div><h1>Você já está na sua conta</h1></div></div>
        <section className="panel">
          <p>Este aparelho já entrou como {me.name}. Para não perder o acesso, crie a chave ou a senha e guarde os códigos de recuperação.</p>
          <p><Link className="btn-ghost" href="/minha-conta/acesso">Escolher como entrar</Link></p>
        </section>
      </div>
    );
  }
  const db = await getDb();
  const players = await db
    .select({ id: schema.players.id, name: schema.players.name })
    .from(schema.players)
    .where(and(eq(schema.players.active, true), eq(schema.players.isOrganizer, false)))
    .orderBy(asc(schema.players.name));
  const secret = (await cookies()).get("pb_access")?.value;
  const [waiting] = secret
    ? await db.select({ code: schema.accessRequests.matchCode, name: schema.accessRequests.name }).from(schema.accessRequests).where(eq(schema.accessRequests.deviceHash, deviceHash(secret)))
    : [];
  const mail = mailEnabled();
  return (
    <div className="pk">
      <div className="lb-head">
        <div>
          <h1>Recuperar ou pedir acesso</h1>
          <p className="lb-sub">{firebaseConfig || mail ? "Confirme o seu e-mail para voltar à sua conta ou entrar no grupo pela primeira vez." : "Volte para a sua conta ou entre no grupo pela primeira vez."}</p>
        </div>
      </div>
      {firebaseConfig ? (
        <section className="panel">
          <h3>Pelo seu e-mail</h3>
          <p>Serve qualquer um: Gmail, Outlook, Hotmail, Yahoo, iCloud ou outro.</p>
          <FirebaseLogin players={players} back="" />
        </section>
      ) : (
        mail && <RecoverAccess players={players} />
      )}
      <DeviceAccess players={players} mail={mail || firebaseConfig != null} waiting={waiting ?? null} />
      <p className="pk-foot">
        <span>Tem um código de recuperação? <Link href="/entrar">Use na tela de entrar</Link></span>
      </p>
    </div>
  );
}
