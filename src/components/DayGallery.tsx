import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { addDayPhoto, deleteDayPhoto } from "@/app/actions/retro";
import { ActionForm } from "@/components/ActionForm";
import { ImageField } from "@/components/ImageField";

/** Galeria da noite: fotos do dia de jogo, que vão para a retrospectiva. */
export async function DayGallery({ gameDayId, me }: { gameDayId: number; me: { id: number; isOrganizer: boolean } }) {
  const db = await getDb();
  const photos = await db.select().from(schema.dayPhotos).where(eq(schema.dayPhotos.gameDayId, gameDayId)).orderBy(desc(schema.dayPhotos.createdAt));
  return (
    <section className="card gl">
      <h2>Galeria da noite</h2>
      <p className="faint">As fotos desta noite entram na retrospectiva do ano.</p>
      {photos.length > 0 && (
        <div className="gl-grid">
          {photos.map((p) => (
            <figure key={p.id}>
              <a href={`/api/imagens/${p.uploadId}`} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/imagens/${p.uploadId}`} alt={p.caption || "Foto da noite"} loading="lazy" />
              </a>
              {p.caption && <figcaption>{p.caption}</figcaption>}
              {(p.playerId === me.id || me.isOrganizer) && (
                <form action={deleteDayPhoto}>
                  <input type="hidden" name="id" value={p.id} />
                  <button type="submit" className="linklike danger">Apagar</button>
                </form>
              )}
            </figure>
          ))}
        </div>
      )}
      <ActionForm action={addDayPhoto} submitLabel="Guardar foto">
        <input type="hidden" name="gameDayId" value={gameDayId} />
        <ImageField />
        <input name="caption" maxLength={140} placeholder="Legenda (opcional)" />
      </ActionForm>
    </section>
  );
}
