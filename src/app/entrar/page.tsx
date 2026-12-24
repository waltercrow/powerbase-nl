import Link from "next/link";
import { redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ORGANIZER_CONTACT } from "@/lib/contact";
import { archonConfig } from "@/lib/env";
import { randomQuote } from "@/lib/quotes";
import { currentPlayer } from "@/lib/session";
import { firebaseConfig } from "@/lib/firebaseConfig";
import { FirebaseLogin } from "./FirebaseLogin";
import { PasswordLogin } from "./PasswordLogin";
import { PasskeyLogin } from "./PasskeyLogin";
import { GuestLogin } from "./GuestLogin";

const ERRORS: Record<string, string> = {
  "nao-cadastrado": `Seu VEKN ID ainda não está ligado a um cadastro do playgroup. Entre com o código que você recebeu e vincule em Minha conta, ou procure ${ORGANIZER_CONTACT}.`,
  "falha-archon": "Não deu para concluir o login com o Archon. Tente de novo.",
  "estado-invalido": "O login expirou ou foi interrompido. Tente de novo.",
  link: "Esse link de acesso expirou ou não vale mais. Se você já criou a chave ou a senha, entre com ela ou com um código de recuperação.",
  negado: "Você cancelou o acesso no Archon.",
  exclusao: "Pedido de exclusão registrado. Se você não entrar no site nos próximos 30 dias, sua conta é excluída. Se entrar de novo, o pedido é cancelado.",
};

/** Para quem confirma um e-mail que ainda não está em nenhuma conta dizer quem é. */
async function playerOptions() {
  const db = await getDb();
  return db
    .select({ id: schema.players.id, name: schema.players.name })
    .from(schema.players)
    .where(and(eq(schema.players.active, true), eq(schema.players.isOrganizer, false)))
    .orderBy(asc(schema.players.name));
}

export default async function EntrarPage({ searchParams }: { searchParams: Promise<{ erro?: string; volta?: string }> }) {
  const { erro, volta } = await searchParams;
  const back = volta && /^\/(?!\/)[\w\-/?=&%.]*$/.test(volta) ? volta.slice(0, 300) : "";
  if (await currentPlayer()) redirect(back || "/meus-jogos");
  const archon = archonConfig();
  const quote = randomQuote();
  const firebase = firebaseConfig && (
    <>
      <FirebaseLogin back={back} players={await playerOptions()} />
      <div className="login-or">ou</div>
    </>
  );

  return (
    <div className="login">
      <section className="login-hero">
        <div className="login-brand">
          <span className="pb-mark" aria-hidden />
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
              {firebase}
              <PasskeyLogin back={back} />
              <div className="login-or">ou</div>
              <a className="btn-vekn" href="/api/auth/archon/start">
                <CheckIcon />
                Entrar com VEKN ID
              </a>
              <p className="note">
                Você será levado ao Archon (archon.vekn.net) para confirmar o acesso e voltará para cá já
                identificado. Pedimos só seu nome, país e VEKN ID.
              </p>
              <div className="login-or">ainda sem VEKN ID?</div>
              <GuestLogin back={back} title="Entrar como convidado" hint="Use o código do organizador ou um de recuperação" startOpen={false} />
              <PasswordLogin back={back} />
              <p className="foot">Quando você tirar seu VEKN ID, seu histórico de convidado é vinculado à conta.</p>
            </>
          ) : (
            <>
              <p className="sub">Com a chave de acesso ou a sua senha, você entra sem depender de ninguém.</p>
              {erro && <p className="msg error">{ERRORS[erro] ?? "Não foi possível entrar."}</p>}
              {firebase}
              <PasskeyLogin back={back} />
              <div className="login-or">ou</div>
              <GuestLogin back={back} title="Entrar com código" hint="O código do organizador ou um de recuperação" startOpen />
              <PasswordLogin back={back} />
              <p className="foot">Em breve dá para entrar direto com seu VEKN ID.</p>
            </>
          )}
          <p className="login-recover">
            Perdeu o acesso ou é novo no grupo? <Link href="/entrar/recuperar">Recuperar ou pedir acesso</Link>
          </p>
        </div>
      </section>
    </div>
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
