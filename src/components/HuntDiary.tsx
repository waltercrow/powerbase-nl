import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { saveTableNote } from "@/app/actions/retro";
import { ActionForm } from "@/components/ActionForm";

/** Diário de caçada: a frase do jogador sobre a mesa que acabou de jogar. */
export async function HuntDiary({ gameDayId, round, tableNumber, playerId }: { gameDayId: number; round: number; tableNumber: number; playerId: number }) {
  const db = await getDb();
  const [mine] = await db
    .select()
    .from(schema.tableNotes)
    .where(and(eq(schema.tableNotes.gameDayId, gameDayId), eq(schema.tableNotes.round, round), eq(schema.tableNotes.tableNumber, tableNumber), eq(schema.tableNotes.playerId, playerId)));
  return (
    <section className="card hd">
      <h3>Diário de caçada</h3>
      <p className="faint">Uma frase sobre esta mesa. Ela aparece na retrospectiva do ano.</p>
      <ActionForm action={saveTableNote} submitLabel={mine ? "Atualizar frase" : "Guardar frase"}>
        <input type="hidden" name="gameDayId" value={gameDayId} />
        <input type="hidden" name="round" value={round} />
        <input type="hidden" name="tableNumber" value={tableNumber} />
        <input name="text" defaultValue={mine?.text ?? ""} maxLength={200} placeholder="Ex.: O Govern na hora certa virou o jogo." />
      </ActionForm>
    </section>
  );
}
