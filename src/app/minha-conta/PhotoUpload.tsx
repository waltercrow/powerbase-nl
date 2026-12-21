"use client";

import { type ReactNode, useRef, useState, useTransition } from "react";
import { removeOwnPhoto, setOwnPhoto } from "@/app/actions/players";
import { useEditMode } from "./EditMode";

const SIZE = 320;

/** Recorta a imagem no centro em quadrado e reduz para SIZE×SIZE em JPEG. Devolve o base64. */
async function toSquareJpeg(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  return dataUrl.slice(dataUrl.indexOf(",") + 1);
}

export function PhotoUpload({ current, initials, badge }: { current: string | null; initials: string ; badge?: ReactNode }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(current);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const { editing } = useEditMode();

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setMsg({ ok: false, text: "Escolha um arquivo de imagem." });
    let b64: string;
    try {
      b64 = await toSquareJpeg(file);
    } catch {
      return setMsg({ ok: false, text: "Não deu para ler essa imagem. Tente outra (JPG ou PNG)." });
    }
    setPreview(`data:image/jpeg;base64,${b64}`);
    start(async () => {
      const res = await setOwnPhoto(b64);
      setMsg(res.error ? { ok: false, text: res.error } : { ok: true, text: res.message ?? "Foto atualizada." });
    });
  };

  const onRemove = () =>
    start(async () => {
      const res = await removeOwnPhoto();
      setPreview(null);
      setMsg({ ok: !res.error, text: res.error ?? res.message ?? "" });
    });

  return (
    <div className="photo-upload">
      <span className="photo-wrap">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="photo-big" src={preview} alt="Sua foto" />
        ) : (
          <span className="photo-big empty">{initials}</span>
        )}
        {badge}
      </span>
      {editing && (
      <div>
        <strong>Foto do perfil</strong>
        <p className="muted">Aparece no leaderboard e no seu perfil. A imagem é cortada em quadrado pelo centro.</p>
        <div className="photo-actions">
          <button type="button" disabled={pending} onClick={() => input.current?.click()}>
            {pending ? "Enviando..." : preview ? "Trocar foto" : "Enviar foto"}
          </button>
          {preview && (
            <button type="button" className="secondary" disabled={pending} onClick={onRemove}>
              Remover
            </button>
          )}
        </div>
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        {msg && <p className={`msg ${msg.ok ? "ok" : "error"}`}>{msg.text}</p>}
      </div>
      )}
    </div>
  );
}
