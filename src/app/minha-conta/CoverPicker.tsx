"use client";

import { useEffect, useRef, useState } from "react";

type Hit = { name: string; img: string; kind: string };

/** Escolha da carta de capa: busca no KRCG com a imagem de cada carta, num modal. */
export function CoverPicker({ name, img, suggestions }: { name: string | null; img: string | null; suggestions: string[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [chosen, setChosen] = useState<{ name: string; img: string | null } | null>(name ? { name, img } : null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) {
      setHits([]);
      setSearched(false);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/cartas?q=${encodeURIComponent(text)}`, { signal: ctrl.signal });
        setHits(res.ok ? await res.json() : []);
        setSearched(true);
      } catch {
        /* busca cancelada ou sem internet */
      } finally {
        setLoading(false);
      }
    }, 350);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  const pick = (h: Hit) => {
    setChosen({ name: h.name, img: h.img });
    dialog.current?.close();
  };

  return (
    <div className="cover-pick wide">
      <span className="cover-label">Carta de capa</span>
      <input type="hidden" name="cover" value={chosen?.name ?? ""} />
      <div className="cover-current">
        {chosen?.img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={chosen.img} alt={chosen.name} />
        ) : (
          <span className="cover-empty">{chosen ? chosen.name : "Nenhuma"}</span>
        )}
        <div className="cover-btns">
          {chosen && <b>{chosen.name}</b>}
          <button type="button" className="secondary" onClick={() => dialog.current?.showModal()}>
            {chosen ? "Trocar carta" : "Escolher carta"}
          </button>
          {chosen && (
            <button type="button" className="linklike" onClick={() => setChosen(null)}>
              Tirar a capa
            </button>
          )}
        </div>
      </div>
      <small>A arte da carta vira a capa do seu perfil público.</small>

      <dialog ref={dialog} className="modal cover-modal" onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
        <div className="modal-body">
          <h3>Escolher carta de capa</h3>
          <label>
            Nome da carta (em inglês)
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="ex.: Anson, Govern the Unaligned" />
          </label>
          {q.trim().length < 2 && suggestions.length > 0 && (
            <div className="cover-sugg">
              <small>Das listas do grupo:</small>
              {suggestions.slice(0, 12).map((s) => (
                <button key={s} type="button" className="chip" onClick={() => setQ(s)}>{s}</button>
              ))}
            </div>
          )}
          {loading && <p className="faint">Procurando...</p>}
          {!loading && searched && hits.length === 0 && <p className="faint">Nenhuma carta com esse nome. Tente o começo do nome em inglês.</p>}
          <div className="cover-grid">
            {hits.map((h) => (
              <button key={h.name} type="button" className={chosen?.name === h.name ? "on" : undefined} onClick={() => pick(h)} title={h.name}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={h.img} alt={h.name} loading="lazy" />
                <span>{h.name}</span>
              </button>
            ))}
          </div>
          <div className="modal-actions">
            <button type="button" className="secondary" onClick={() => dialog.current?.close()}>Fechar</button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
