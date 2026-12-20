import { redirect } from "next/navigation";
import { archonConfig } from "@/lib/env";
import { randomQuote } from "@/lib/quotes";
import { currentPlayer } from "@/lib/session";
import { GuestLogin } from "./GuestLogin";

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
  const quote = randomQuote();

  return (
    <div className="login">
      <section className="login-hero">
        <div className="login-brand">
          <DropIcon />
          POWERBASE NL
        </div>
        <div className="login-pitch">
          <h1>
            O sangue acaba.
            <br />O ranking <em>permanece</em>.
          </h1>
          <p>Leaderboard de V:TES. VPs, GWs e Decklists no padrão de torneios VEKN.</p>
          <div className="ornament" aria-hidden>
            <AnkhIcon />
          </div>
          <blockquote className="nod">
            <p>{quote.text}</p>
            <cite>
              {quote.author}
              {quote.clan && `, ${quote.clan}`}
            </cite>
          </blockquote>
        </div>
      </section>

      <section className="login-side">
        <div className="login-box">
          <h2>Entrar</h2>
          {archon ? (
            <>
              <p className="sub">Use sua conta da VEKN. Você não precisa criar senha aqui.</p>
              {erro && <p className="msg error">{ERRORS[erro] ?? "Não foi possível entrar."}</p>}
              <a className="btn-vekn" href="/api/auth/archon/start">
                <CheckIcon />
                Entrar com VEKN ID
              </a>
              <p className="note">
                Você será levado ao Archon (archon.vekn.net) para confirmar o acesso e voltará para cá já
                identificado. Pedimos só seu nome, país e VEKN ID.
              </p>
              <div className="login-or">ainda sem VEKN ID?</div>
              <GuestLogin title="Entrar como convidado" hint="Use o código que o organizador te passou" startOpen={false} />
              <p className="foot">Quando você tirar seu VEKN ID, seu histórico de convidado é vinculado à conta.</p>
            </>
          ) : (
            <>
              <p className="sub">Use o código de acesso que o organizador te passou. Você não precisa criar senha aqui.</p>
              {erro && <p className="msg error">{ERRORS[erro] ?? "Não foi possível entrar."}</p>}
              <GuestLogin title="Entrar com código" hint="Perdeu o código? Peça um novo ao organizador." startOpen />
              <p className="foot">Em breve dá para entrar direto com seu VEKN ID.</p>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function DropIcon() {
  return (
    <svg width="18" height="24" viewBox="0 0 18 24" aria-hidden>
      <path fill="currentColor" d="M9 0C9 0 0 10.5 0 15.5A9 8.5 0 0 0 18 15.5C18 10.5 9 0 9 0Z" />
    </svg>
  );
}

function AnkhIcon() {
  return (
    <svg width="18" height="28" viewBox="0 0 18 28" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <ellipse cx="9" cy="6.5" rx="4.6" ry="5.6" />
      <path d="M1 13.5H17M9 12.2V27" strokeLinecap="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden>
      <circle cx="10" cy="10" r="8.25" stroke="currentColor" strokeWidth="1.5" />
      <path d="M6.5 10.2l2.3 2.3 4.7-4.9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
