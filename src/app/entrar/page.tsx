import { redirect } from "next/navigation";
import { archonConfig } from "@/lib/env";
import { loginStats } from "@/lib/queries";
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
  const year = new Date().getFullYear();
  const stats = await loginStats(year);

  return (
    <div className="login">
      <BloodDrip />
      <section className="login-hero">
        <div className="login-brand">
          <DropIcon />
          POWERBASE NL
        </div>
        <div className="login-pitch">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="vtes" src="/vtes-logo.png" alt="Vampire: The Eternal Struggle" width={634} height={179} />
          <h1>
            A mesa decide.
            <br />O ranking <em>lembra</em>.
          </h1>
          <p>
            Leaderboard anual do playgroup de V:TES. VPs, GWs e decklists de cada noite de jogo, no padrão dos
            torneios VEKN.
          </p>
          <div className="ornament" aria-hidden>
            <AnkhIcon />
          </div>
        </div>
        <div className="login-stats">
          <div>
            <strong>{stats.days}</strong>
            <span>dias de jogo em {year}</span>
          </div>
          <div>
            <strong>{stats.players}</strong>
            <span>jogadores ativos</span>
          </div>
          <div>
            <strong>{stats.decks}</strong>
            <span>decklists registradas</span>
          </div>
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

function BloodDrip() {
  return (
    <svg className="login-drip" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden>
      <path fill="currentColor" d="M0 0 H1440 V8 H1396 C1390 8 1390 28 1390 38 A10 10 0 0 1 1370 38 C1370 28 1370 8 1364 8 H1302 C1296 8 1296 8 1296 14 A6 6 0 0 1 1284 14 C1284 8 1284 8 1278 8 H1225 C1219 8 1219 55 1219 64 A9 9 0 0 1 1201 64 C1201 55 1201 8 1195 8 H1133 C1127 8 1127 15 1127 22 A7 7 0 0 1 1113 22 C1113 15 1113 8 1107 8 H1027 C1021 8 1021 79 1021 90 A11 11 0 0 1 999 90 C999 79 999 8 993 8 H942 C936 8 936 12 936 18 A6 6 0 0 1 924 18 C924 12 924 8 918 8 H874 C868 8 868 38 868 46 A8 8 0 0 1 852 46 C852 38 852 8 846 8 H771 C765 8 765 7 765 12 A5 5 0 0 1 755 12 C755 7 755 8 749 8 H706 C700 8 700 62 700 72 A10 10 0 0 1 680 72 C680 62 680 8 674 8 H603 C597 8 597 19 597 26 A7 7 0 0 1 583 26 C583 19 583 8 577 8 H518 C512 8 512 92 512 104 A12 12 0 0 1 488 104 C488 92 488 8 482 8 H432 C426 8 426 14 426 20 A6 6 0 0 1 414 20 C414 14 414 8 408 8 H365 C359 8 359 45 359 54 A9 9 0 0 1 341 54 C341 45 341 8 335 8 H272 C266 8 266 10 266 16 A6 6 0 0 1 254 16 C254 10 254 8 248 8 H186 C180 8 180 70 180 80 A10 10 0 0 1 160 80 C160 70 160 8 154 8 H103 C97 8 97 23 97 30 A7 7 0 0 1 83 30 C83 23 83 8 77 8 H41 C35 8 35 7 35 12 A5 5 0 0 1 25 12 C25 7 25 8 19 8 H0 Z" />
    </svg>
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
