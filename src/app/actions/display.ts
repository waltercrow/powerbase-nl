"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

/** Tema (escuro, claro ou Dia e noite, que segue o celular) e tamanho do texto. Fica guardado neste aparelho. */
export async function setDisplay(formData: FormData) {
  const raw = formData.get("theme");
  const theme = raw === "claro" ? "claro" : raw === "auto" ? "auto" : "escuro";
  const text = formData.get("text") === "grande" ? "grande" : "normal";
  (await cookies()).set("pb_display", `${theme}.${text}`, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  redirect("/minha-conta?ok=aparencia#aparencia");
}
