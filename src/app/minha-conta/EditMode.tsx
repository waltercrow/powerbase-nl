"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

/** Liga o modo de edição do cartão do perfil: a foto e o formulário só aparecem em "Editar perfil". */
const Ctx = createContext<{ editing: boolean; setEditing: (v: boolean) => void }>({ editing: false, setEditing: () => {} });

export function EditModeProvider({ children }: { children: ReactNode }) {
  const [editing, setEditing] = useState(false);
  // Os atalhos dos primeiros passos (#foto e #perfil) já abrem a edição.
  useEffect(() => {
    const check = () => {
      if (window.location.hash === "#foto" || window.location.hash === "#perfil") setEditing(true);
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, []);
  return <Ctx.Provider value={{ editing, setEditing }}>{children}</Ctx.Provider>;
}

export const useEditMode = () => useContext(Ctx);
