"use client";

import { startTransition, useActionState, useMemo, useState, type FormEvent } from "react";
import { createPlayer, deletePlayer, logoutEverywhere, makeLoginLink, regenerateCode, updatePlayer } from "@/app/actions/players";
import type { ActionState } from "@/app/actions/state";
import { Avatar } from "@/components/Avatar";
import { shortDate } from "@/lib/dates";

export type AdminPlayer = {
  id: number;
  name: string;
  veknId: string | null;
  isOrganizer: boolean;
  active: boolean;
  archon: boolean;
  /** Já criou chave de acesso ou senha: entra e recupera a conta sozinho. */
  ownAccess: boolean;
  deletionRequestedAt: string | null;
  deletionOn: string | null;
  deleted: boolean;
  createdAt: string;
  daysThisYear: number;
  lastGame: string | null;
  photo?: number;
};

const FILTERS = [
  { key: "ativos", label: "Ativos", test: (p: AdminPlayer) => p.active },
  { key: "sem-vekn", label: "Sem VEKN ID", test: (p: AdminPlayer) => p.active && !p.veknId },
  { key: "sem-chave", label: "Só com código", test: (p: AdminPlayer) => p.active && !p.ownAccess },
  { key: "parados", label: "Sem jogar no ano", test: (p: AdminPlayer) => p.active && p.daysThisYear === 0 },
  { key: "organizadores", label: "Organizadores", test: (p: AdminPlayer) => p.isOrganizer },
  { key: "inativos", label: "Inativos", test: (p: AdminPlayer) => !p.active && !p.deleted },
  { key: "excluidos", label: "Excluídos", test: (p: AdminPlayer) => p.deleted },
  { key: "exclusao", label: "Pediram exclusão", test: (p: AdminPlayer) => p.deletionRequestedAt != null },
] as const;
type FilterKey = (typeof FILTERS)[number]["key"];

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const first = (name: string) => name.split(" ")[0];
const fmtDay = (d: string) => `${shortDate(d)} ${d.slice(0, 4)}`;

/** Envia o formulário sem o reset automático do React 19 (o que foi digitado continua lá se der erro). */
function useForm(action: (prev: ActionState, fd: FormData) => Promise<ActionState>) {
  const [state, run, pending] = useActionState(action, {} as ActionState);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => run(fd));
  };
  return { state, onSubmit, pending };
}

function Msg({ state }: { state: ActionState }) {
  if (state.error) return <p className="msg error" role="alert">{state.error}</p>;
  if (state.message) return <p className="msg ok" aria-live="polite">{state.message}</p>;
  return null;
}

/** Mensagem pronta para o WhatsApp, com o código ou o link de acesso. */
function Share({ name, code, link, vekn }: { name: string; code?: string; link?: string; vekn?: boolean }) {
  const [copied, setCopied] = useState(false);
  const site = typeof window === "undefined" ? "" : window.location.origin;
  const text = vekn && code
    ? `Olá, ${first(name)}! Seu cadastro no Powerbase NL está pronto. Entre em ${site}/entrar e toque em "Entrar com VEKN ID", com a sua conta do Archon. Se der algum problema, use o código ${code}.`
    : link
    ? `Olá, ${first(name)}! Toque neste link para entrar no Powerbase NL (vale por 7 dias) e crie sua chave de acesso ou senha: ${link} Se abrir dentro do WhatsApp, escolha "Abrir no navegador".`
    : `Olá, ${first(name)}! Seu acesso ao Powerbase NL: entre em ${site}/entrar e use o código ${code}. Guarde o código, ele não aparece de novo.`;
  return (
    <div className="cj-share">
      {code && (
        <p className="cj-code">
          Código de acesso <strong>{code}</strong>
        </p>
      )}
      <textarea readOnly value={text} rows={3} aria-label="Mensagem para o jogador" onFocus={(e) => e.currentTarget.select()} />
      <div className="cj-share-actions">
        <button
          type="button"
          className="secondary"
          onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}
        >
          {copied ? "Copiado" : "Copiar mensagem"}
        </button>
        <a className="btn-ghost cj-wa" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
          Abrir no WhatsApp
        </a>
      </div>
      <small className="faint">{code ? "O código não aparece de novo. Se o jogador perder, gere outro." : "O link não muda o código do jogador."}</small>
    </div>
  );
}

function NewPlayer({ players, archon }: { players: AdminPlayer[]; archon: boolean }) {
  const { state, onSubmit, pending } = useForm(createPlayer);
  const [name, setName] = useState("");
  const [vekn, setVekn] = useState("");
  const similar = useMemo(() => {
    const n = norm(name);
    if (n.length < 3) return [];
    const parts = n.split(/\s+/).filter((x) => x.length >= 3);
    return players.filter((p) => parts.some((x) => norm(p.name).split(/\s+/).includes(x))).slice(0, 3);
  }, [name, players]);
  const veknDup = vekn.trim() ? players.find((p) => p.veknId === vekn.trim()) : undefined;
  const created = state.code ? state.message?.replace(/ cadastrado\.$/, "") : undefined;
  const [sentVekn, setSentVekn] = useState(false);

  return (
    <section className="panel cj-new">
      <h3>Cadastrar jogador</h3>
      <form onSubmit={(e) => { setSentVekn(Boolean(vekn.trim())); onSubmit(e); }}>
        {archon && <p className="faint cj-tip">Com o VEKN ID já preenchido, o jogador entra com a conta do Archon e fica vinculado na hora. Sem VEKN ID, ele entra com o código e você coloca o ID depois, aqui na lista.</p>}
        <div className="cj-fields">
          <label>
            Nome e sobrenome
            <input name="name" required value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          </label>
          <label>
            <span>VEKN ID <small className="faint">(se já tiver)</small></span>
            <input name="veknId" inputMode="numeric" value={vekn} onChange={(e) => setVekn(e.target.value)} autoComplete="off" />
          </label>
          <label className="cj-check">
            <input type="checkbox" name="isOrganizer" /> Também é organizador
          </label>
          <button type="submit" disabled={pending}>{pending ? "Cadastrando..." : "Cadastrar e gerar código"}</button>
        </div>
        {similar.length > 0 && !state.code && (
          <p className="msg warn">Já existe {similar.map((p) => p.name + (p.active ? "" : " (inativo)")).join(", ")}. Confira se não é a mesma pessoa.</p>
        )}
        {veknDup && <p className="msg error">Esse VEKN ID já é de {veknDup.name}.</p>}
        {state.error && <p className="msg error" role="alert">{state.error}</p>}
      </form>
      {state.code && created && (
        <>
          <p className="msg ok">{created} foi cadastrado. Mande o acesso:</p>
          <Share name={created} code={state.code} vekn={archon && sentVekn} />
        </>
      )}
    </section>
  );
}

function AccessTools({ p }: { p: AdminPlayer }) {
  const code = useForm(regenerateCode);
  const link = useForm(makeLoginLink);
  const out = useForm(logoutEverywhere);
  const [confirmCode, setConfirmCode] = useState(false);
  return (
    <div className="cj-access">
      <h4>Acesso</h4>
      <p className="faint">{p.ownAccess ? `${first(p.name)} já tem acesso próprio e códigos de recuperação. Só gere um link se perdeu tudo.` : "O link é o jeito mais fácil: o jogador toca, entra e cria a chave ou a senha dele. O código novo substitui o antigo."}</p>
      <div className="cj-access-actions">
        <form onSubmit={link.onSubmit}>
          <input type="hidden" name="id" value={p.id} />
          <button type="submit" disabled={link.pending || !p.active}>Gerar link de acesso (7 dias)</button>
        </form>
        {p.ownAccess ? null : !confirmCode ? (
          <button type="button" className="secondary" onClick={() => setConfirmCode(true)}>Gerar novo código</button>
        ) : (
          <form onSubmit={(e) => { code.onSubmit(e); setConfirmCode(false); }} className="cj-confirm">
            <input type="hidden" name="id" value={p.id} />
            <span>O código atual de {first(p.name)} deixa de valer.</span>
            <button type="submit" disabled={code.pending}>Gerar mesmo assim</button>
            <button type="button" className="secondary" onClick={() => setConfirmCode(false)}>Cancelar</button>
          </form>
        )}
        <form onSubmit={out.onSubmit}>
          <input type="hidden" name="id" value={p.id} />
          <button type="submit" className="secondary" disabled={out.pending}>Desconectar de todos os aparelhos</button>
        </form>
      </div>
      {link.state.link && <Share name={p.name} link={link.state.link} />}
      {link.state.error && <Msg state={link.state} />}
      {code.state.code && <Share name={p.name} code={code.state.code} />}
      <Msg state={out.state} />
    </div>
  );
}

function DeletePlayer({ p }: { p: AdminPlayer }) {
  const { state, onSubmit, pending } = useForm(deletePlayer);
  if (state.message) return <p className="msg ok">{state.message}</p>;
  return (
    <details className="cj-delete">
      <summary className="linklike danger">Apagar este jogador</summary>
      <form onSubmit={onSubmit}>
        <input type="hidden" name="id" value={p.id} />
        <p className="faint">
          Para cadastro feito por engano ou repetido. Apaga a conta de {first(p.name)} com resultados, decks, conquistas e avisos. Não dá para desfazer.
          Se só perdeu a mensagem com o código, use "Gerar novo código" acima.
        </p>
        <label>
          Justificativa (vai para o registro de ações)
          <textarea name="reason" required minLength={5} maxLength={300} rows={2} placeholder="ex.: cadastrei duas vezes, a conta certa é a outra" />
        </label>
        <label className="cj-check">
          <input type="checkbox" name="confirm" required /> Confirmo que quero apagar {p.name}
        </label>
        <button type="submit" className="danger" disabled={pending}>{pending ? "Apagando..." : "Apagar jogador"}</button>
        <Msg state={state} />
      </form>
    </details>
  );
}

function EditPlayer({ p, me }: { p: AdminPlayer; me: number }) {
  const { state, onSubmit, pending } = useForm(updatePlayer);
  return (
    <div className="cj-edit">
      <form onSubmit={onSubmit}>
        <h4>Dados</h4>
        <input type="hidden" name="id" value={p.id} />
        <div className="cj-fields">
          <label>
            Nome
            <input name="name" defaultValue={p.name} required />
          </label>
          <label>
            VEKN ID
            <input name="veknId" defaultValue={p.veknId ?? ""} inputMode="numeric" />
          </label>
          <label className="cj-check">
            <input type="checkbox" name="isOrganizer" defaultChecked={p.isOrganizer} disabled={p.id === me} /> Organizador
            {p.id === me && <input type="hidden" name="isOrganizer" value="on" />}
          </label>
          <label className="cj-check">
            <input type="checkbox" name="active" defaultChecked={p.active} disabled={p.id === me} /> Ativo
            {p.id === me && <input type="hidden" name="active" value="on" />}
          </label>
          <button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar"}</button>
        </div>
        <p className="faint">Inativo some das listas de presença e do sorteio, mas o histórico e o leaderboard continuam.</p>
        <Msg state={state} />
      </form>
      <AccessTools p={p} />
      {p.id !== me && <DeletePlayer p={p} />}
      {p.deletionRequestedAt && (
        <p className="msg warn">
          {first(p.name)} pediu para excluir a conta em {fmtDay(p.deletionRequestedAt)}. Se não entrar no site até {p.deletionOn ? fmtDay(p.deletionOn) : "30 dias depois"}, a conta é excluída sozinha: saem os dados pessoais e os resultados ficam anônimos. Se entrar antes, o pedido é cancelado.
        </p>
      )}
    </div>
  );
}

export function PlayersAdmin({ players, me, year, archon }: { players: AdminPlayer[]; me: number; year: string; archon: boolean }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<FilterKey>("ativos");
  const [open, setOpen] = useState<number | null>(null);
  const filters = FILTERS.filter((f) => (f.key !== "exclusao" && f.key !== "excluidos") || players.some(f.test));
  const test = FILTERS.find((f) => f.key === filter)!.test;
  const shown = players.filter((p) => (q ? norm(p.name).includes(norm(q)) || (p.veknId ?? "").includes(q.trim()) : test(p)));

  return (
    <>
      <NewPlayer players={players} archon={archon} />

      <section className="cj-list">
        <div className="cj-tools">
          <input type="search" placeholder="Buscar por nome ou VEKN ID" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar jogador" />
          <nav className="cj-filters" aria-label="Filtrar">
            {filters.map((f) => (
              <button key={f.key} type="button" className={!q && filter === f.key ? "on" : undefined} onClick={() => { setFilter(f.key); setQ(""); }}>
                {f.label} <span>{players.filter(f.test).length}</span>
              </button>
            ))}
          </nav>
        </div>

        {shown.length === 0 ? (
          <p className="lb-empty">Ninguém aqui.</p>
        ) : (
          <ul className="cj-rows">
            {shown.map((p) => (
              <li key={p.id} className={`${open === p.id ? "open" : ""}${p.active ? "" : " off"}`}>
                <button type="button" className="cj-row" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)}>
                  <Avatar playerId={p.id} name={p.name} version={p.photo} size={38} />
                  <span className="cj-who">
                    <b>{p.name}{p.id === me ? " (você)" : ""}</b>
                    <small>
                      {p.veknId ? `VEKN ${p.veknId}` : "sem VEKN ID"}
                      {p.lastGame ? ` · último jogo ${fmtDay(p.lastGame)}` : " · ainda não jogou"}
                    </small>
                  </span>
                  <span className="cj-tags">
                    {p.ownAccess && <span className="cj-tag ok">acesso próprio</span>}
                    {p.archon && <span className="cj-tag ok">Archon vinculado</span>}
                    {p.isOrganizer && <span className="cj-tag">organizador</span>}
                    {!p.active && !p.deleted && <span className="cj-tag muted">inativo</span>}
                    {p.deleted && <span className="cj-tag muted">conta excluída</span>}
                    {p.deletionOn && <span className="cj-tag danger">exclusão em {fmtDay(p.deletionOn)}</span>}
                  </span>
                  <span className="cj-days" title={`Dias de jogo em ${year}`}>
                    <b>{p.daysThisYear}</b>
                    <small>dias em {year}</small>
                  </span>
                  <span className="cj-chev" aria-hidden />
                </button>
                {open === p.id && !p.deleted && <EditPlayer p={p} me={me} />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
