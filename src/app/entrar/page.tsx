import { redirect } from "next/navigation";
import { loginWithCode } from "@/app/actions/auth";
import { ActionForm } from "@/components/ActionForm";
import { archonConfig } from "@/lib/env";
import { currentPlayer } from "@/lib/session";

const ERRORS: Record<string, string> = {
  "nao-cadastrado": "Seu VEKN ID ainda não está cadastrado no playgroup. Peça ao organizador para cadastrar você.",
  "falha-archon": "Não deu para concluir o login com o Archon. Tente de novo.",
  "estado-invalido": "O login expirou ou foi interrompido. Tente de novo.",
  negado: "Você cancelou o acesso no Archon.",
};

export default async function EntrarPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  if (await currentPlayer()) redirect("/meus-jogos");
  const { erro } = await searchParams;
  const archon = archonConfig();
  return (
    <>
      <h1>Entrar</h1>
      {erro && <p className="msg error">{ERRORS[erro] ?? "Não foi possível entrar."}</p>}
      {archon && (
        <div className="card">
          <p>Use sua conta da VEKN. Você vai ao Archon confirmar o acesso e volta já identificado.</p>
          <a href="/api/auth/archon/start"><button type="button">Entrar com VEKN ID</button></a>
        </div>
      )}
      <div className="card">
        <p>{archon ? "Ou use" : "Use"} o código de acesso que o organizador te passou.</p>
        <ActionForm action={loginWithCode} submitLabel="Entrar">
          <label>
            Código de acesso
            <input name="code" autoComplete="one-time-code" placeholder="XXXXX-XXXXX" required />
          </label>
        </ActionForm>
      </div>
    </>
  );
}
