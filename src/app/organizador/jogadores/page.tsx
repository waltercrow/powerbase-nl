import { asc } from "drizzle-orm";
import { createPlayer, makeLoginLink, regenerateCode, updatePlayer } from "@/app/actions/players";
import { ActionForm } from "@/components/ActionForm";
import { getDb, schema } from "@/db";
import { requireOrganizer } from "@/lib/auth";

export default async function JogadoresPage() {
  await requireOrganizer();
  const db = await getDb();
  const players = await db.select().from(schema.players).orderBy(asc(schema.players.name));

  return (
    <>
      <h1>Jogadores</h1>
      <div className="card">
        <h3>Cadastrar jogador</h3>
        <ActionForm action={createPlayer} submitLabel="Cadastrar e gerar código">
          <div className="row">
            <label>Nome <input name="name" required /></label>
            <label>VEKN ID (se já tiver) <input name="veknId" inputMode="numeric" /></label>
            <label><input type="checkbox" name="isOrganizer" /> Organizador</label>
          </div>
        </ActionForm>
      </div>

      <h2>Cadastrados ({players.length})</h2>
      {players.map((p) => (
        <details className="card" key={p.id}>
          <summary>
            <strong>{p.name}</strong> {p.veknId ? `· VEKN ${p.veknId}` : <span className="muted">· sem VEKN ID</span>}
            {p.isOrganizer && " · organizador"}
            {p.archonUid && " · Archon vinculado"}
            {!p.active && <span className="muted"> · inativo</span>}
            {p.deletionRequestedAt && <span className="error"> · pediu exclusão da conta</span>}
          </summary>
          <ActionForm action={updatePlayer} submitLabel="Salvar">
            <input type="hidden" name="id" value={p.id} />
            <div className="row">
              <label>Nome <input name="name" defaultValue={p.name} required /></label>
              <label>VEKN ID <input name="veknId" defaultValue={p.veknId ?? ""} inputMode="numeric" /></label>
              <label><input type="checkbox" name="isOrganizer" defaultChecked={p.isOrganizer} /> Organizador</label>
              <label><input type="checkbox" name="active" defaultChecked={p.active} /> Ativo</label>
            </div>
          </ActionForm>
          <ActionForm action={regenerateCode} submitLabel="Gerar novo código de acesso">
            <input type="hidden" name="id" value={p.id} />
          </ActionForm>
          <ActionForm action={makeLoginLink} submitLabel="Gerar link de acesso (7 dias)">
            <input type="hidden" name="id" value={p.id} />
          </ActionForm>
        </details>
      ))}
    </>
  );
}
