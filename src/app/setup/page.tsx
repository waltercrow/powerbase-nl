import { count, eq } from "drizzle-orm";
import { setupFirstOrganizer } from "@/app/actions/auth";
import { ActionForm } from "@/components/ActionForm";
import { getDb, schema } from "@/db";
import { currentPlayer } from "@/lib/session";

export default async function SetupPage() {
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.players).where(eq(schema.players.isOrganizer, true));
  // Logo depois de criar, o próprio organizador continua vendo o formulário (com o código gerado).
  const justCreated = n > 0 && (await currentPlayer())?.isOrganizer;
  if ((n > 0 && !justCreated) || !process.env.SETUP_TOKEN) {
    return <p>A configuração inicial não está disponível.</p>;
  }
  return (
    <>
      <h1>Configuração inicial</h1>
      {justCreated ? (
        <p>Organizador já criado. Guarde o código abaixo; esta página não aceita outro cadastro.</p>
      ) : (
        <p>Cria o primeiro organizador. Depois disso, esta página deixa de funcionar.</p>
      )}
      <ActionForm action={setupFirstOrganizer} submitLabel="Criar organizador">
        <label>Seu nome <input name="name" required /></label>
        <label>Seu VEKN ID (opcional) <input name="veknId" inputMode="numeric" /></label>
        <label>Token de configuração (SETUP_TOKEN) <input name="token" type="password" required /></label>
      </ActionForm>
    </>
  );
}
