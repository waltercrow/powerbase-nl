import { setOwnVeknId } from "@/app/actions/players";
import { ActionForm } from "@/components/ActionForm";
import { requirePlayer } from "@/lib/auth";
import { initials } from "@/lib/initials";
import { photoVersions } from "@/lib/queries";
import { PhotoUpload } from "./PhotoUpload";

export default async function MinhaContaPage() {
  const player = await requirePlayer();
  const version = (await photoVersions([player.id])).get(player.id);
  return (
    <>
      <h1>Minha conta</h1>
      <div className="card">
        <PhotoUpload current={version ? `/api/fotos/${player.id}?v=${version}` : null} initials={initials(player.name)} />
      </div>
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
