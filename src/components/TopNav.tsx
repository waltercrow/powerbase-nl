"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

export type NavItem = { href: string; label: string };

const isOn = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/** Menu suspenso simples: fecha ao clicar fora, ao escolher um item ou ao mudar de página. */
export function Dropdown({ summary, className, align, children }: { summary: ReactNode; className?: string; align?: "left" | "right"; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const path = usePathname();
  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [path]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  return (
    <details ref={ref} className={`dropdown ${className ?? ""}`}>
      <summary>{summary}</summary>
      <div className={`dropdown-menu ${align === "right" ? "right" : ""}`}>{children}</div>
    </details>
  );
}

/** Links do cabeçalho; marca o da seção atual. O grupo do organizador vira um menu suspenso. */
export function TopNav({ items, organizer }: { items: NavItem[]; organizer?: NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="top-nav">
      {items.map((i) => {
        const on = isOn(path, i.href);
        return (
          <Link key={i.href} href={i.href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}>
            {i.label}
          </Link>
        );
      })}
      {organizer && organizer.length > 0 && (
        <Dropdown className={organizer.some((i) => isOn(path, i.href)) ? "on" : undefined} summary="Organizador">
          {organizer.map((i) => (
            <Link key={i.href} href={i.href}>
              {i.label}
            </Link>
          ))}
        </Dropdown>
      )}
    </nav>
  );
}

export type MenuGroup = { title: string; items: NavItem[] };

/** Menu sanduíche do celular: abre uma gaveta com todas as telas, agrupadas. */
export function MobileMenu({ groups, logout }: { groups: MenuGroup[]; logout?: (formData: FormData) => void | Promise<void> }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.classList.add("menu-open");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("menu-open");
    };
  }, [open]);
  return (
    <>
      <button type="button" className="burger" aria-label={open ? "Fechar menu" : "Abrir menu"} aria-expanded={open} aria-controls="menu-gaveta" onClick={() => setOpen(!open)}>
        <span aria-hidden />
        <span aria-hidden />
        <span aria-hidden />
      </button>
      <div className={`drawer-veil${open ? " open" : ""}`} onClick={() => setOpen(false)} aria-hidden />
      <nav id="menu-gaveta" className={`drawer${open ? " open" : ""}`} aria-label="Menu" aria-hidden={!open} inert={!open}>
        {groups
          .filter((g) => g.items.length)
          .map((g) => (
            <div key={g.title} className="drawer-group">
              <h4>{g.title}</h4>
              {g.items.map((i) => {
                const on = isOn(path, i.href);
                return (
                  <Link key={i.href} href={i.href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined} onClick={() => setOpen(false)}>
                    {i.label}
                  </Link>
                );
              })}
            </div>
          ))}
        {logout && (
          <form action={logout} className="drawer-group">
            <button type="submit">Sair</button>
          </form>
        )}
      </nav>
    </>
  );
}
