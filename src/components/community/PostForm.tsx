"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { createPost, uploadImage } from "@/app/actions/community";
import type { ActionState } from "@/app/actions/state";

const MAX_SIDE = 1280;

/** Reduz a imagem para no máximo 1280px de lado, em JPEG. */
async function shrink(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  const url = canvas.toDataURL("image/jpeg", 0.82);
  return { b64: url.slice(url.indexOf(",") + 1), w, h, url };
}

type Props = {
  kind: "mural" | "forum";
  parentId?: number;
  categories?: readonly { key: string; label: string }[];
  defaultCategory?: string;
  placeholder: string;
  submitLabel: string;
};

/** Formulário de post com até 4 imagens: recado do Elysium, tópico ou resposta do Conclave. */
export function PostForm({ kind, parentId, categories, defaultCategory, placeholder, submitLabel }: Props) {
  const [state, action, pending] = useActionState(createPost, {} as ActionState);
  const [images, setImages] = useState<{ id: number; url: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.message && !state.error) {
      form.current?.reset();
      setImages([]);
    }
  }, [state]);

  const onFiles = async (files: FileList | null) => {
    if (!files) return;
    setErr("");
    setBusy(true);
    for (const f of [...files].slice(0, 4 - images.length)) {
      if (!f.type.startsWith("image/")) continue;
      try {
        const s = await shrink(f);
        const res = await uploadImage(s.b64, s.w, s.h);
        if (res.id) setImages((list) => [...list, { id: res.id!, url: s.url }].slice(0, 4));
        else setErr(res.error ?? "Não deu para enviar a imagem.");
      } catch {
        setErr("Não deu para ler essa imagem. Tente JPG ou PNG.");
      }
    }
    setBusy(false);
    if (file.current) file.current.value = "";
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  };

  return (
    <form ref={form} onSubmit={onSubmit} className="cm-form">
      <input type="hidden" name="kind" value={kind} />
      {parentId && <input type="hidden" name="parentId" value={parentId} />}
      <input type="hidden" name="images" value={images.map((i) => i.id).join(",")} />
      {kind === "forum" && !parentId && (
        <div className="cm-form-row">
          <input name="title" required maxLength={140} placeholder="Título do tópico" />
          <select name="category" defaultValue={defaultCategory ?? ""} required>
            <option value="" disabled>Categoria</option>
            {categories?.map((c) => (
              <option key={c.key} value={c.key}>{c.label}</option>
            ))}
          </select>
        </div>
      )}
      <textarea name="body" placeholder={placeholder} maxLength={5000} rows={parentId ? 3 : 4} />
      {images.length > 0 && (
        <div className="cm-thumbs">
          {images.map((i) => (
            <span key={i.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={i.url} alt="" />
              <button type="button" aria-label="Tirar imagem" onClick={() => setImages((l) => l.filter((x) => x.id !== i.id))}>×</button>
            </span>
          ))}
        </div>
      )}
      <div className="cm-form-foot">
        <label className="cm-attach">
          <input ref={file} type="file" accept="image/*" multiple hidden disabled={busy || images.length >= 4} onChange={(e) => onFiles(e.target.files)} />
          {busy ? "Enviando imagem…" : images.length >= 4 ? "Máximo de 4 imagens" : "Anexar imagem"}
        </label>
        <button type="submit" disabled={pending || busy}>{submitLabel}</button>
      </div>
      {(err || state.error) && <p className="msg error">{err || state.error}</p>}
    </form>
  );
}
