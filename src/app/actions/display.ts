"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

/** Tema (escuro ou claro) e tamanho do texto. Fica guardado neste aparelho. */
export async function setDisplay(formData: FormData) {
  const theme = formData.get("theme") === "claro" ? "claro" : "escuro";
  const text = formData.get("text") === "grande" ? "grande" : "normal";
  (await cookies()).set("pb_display", `${theme}.${text}`, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  redirect("/minha-conta?ok=aparencia#aparencia");
}
