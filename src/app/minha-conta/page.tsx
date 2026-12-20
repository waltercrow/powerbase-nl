import { setOwnVeknId } from "@/app/actions/players";
import { ActionForm } from "@/components/ActionForm";
import { requirePlayer } from "@/lib/auth";

export default async function MinhaContaPage() {
  const player = await requirePlayer();
  return (
    <>
      <h1>Minha conta</h1>
      <p>{player.name}{player.isOrganizer && " · organizador"}</p>
      {player.veknId ? (
        <p>VEKN ID: <strong>{player.veknId}</strong>{player.archonUid && " · vinculado ao Archon"}</p>
      ) : (
        <div className="card">
          <p>Ainda sem VEKN ID. Crie sua conta na VEKN (archon.vekn.net) e informe o número aqui.</p>
          <ActionForm action={setOwnVeknId} submitLabel="Salvar VEKN ID">
            <label>VEKN ID <input name="veknId" inputMode="numeric" required /></label>
          </ActionForm>
        </div>
      )}
    </>
  );
}
