"use client";

import { useState } from "react";
import { uploadImage } from "@/app/actions/community";

/** Escolhe uma imagem, reduz no navegador e envia. Guarda o id num campo escondido do formulário. */
export function ImageField({ name = "uploadId", label = "Escolher foto" }: { name?: string; label?: string }) {
  const [state, setState] = useState<{ id?: number; url?: string; busy?: boolean; err?: string }>({});
  const onFile = async (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    setState({ busy: true });
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", 0.82);
      const res = await uploadImage(url.slice(url.indexOf(",") + 1), canvas.width, canvas.height);
      setState(res.id ? { id: res.id, url } : { err: res.error ?? "Não deu para enviar a imagem." });
    } catch {
      setState({ err: "Não deu para ler essa imagem. Tente JPG ou PNG." });
    }
  };
  return (
    <div className="img-field">
      <input type="hidden" name={name} value={state.id ?? ""} />
      {state.url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={state.url} alt="" />
      )}
      <label className="cm-attach">
        <input type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        {state.busy ? "Enviando…" : state.id ? "Trocar foto" : label}
      </label>
      {state.err && <small className="msg error">{state.err}</small>}
    </div>
  );
}
