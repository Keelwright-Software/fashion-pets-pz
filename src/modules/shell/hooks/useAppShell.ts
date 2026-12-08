"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { supabase } from "@/modules/shared/lib/supabase-client";

import type { NavIconName } from "../NavIcon";

export interface NavLink {
  href: string;
  label: string;
  icon: NavIconName;
}

// El menú lateral, agrupado por tarea. Configuración va abajo, junto a Salir.
export const NAV_GROUPS: { label: string; links: NavLink[] }[] = [
  {
    label: "Citas",
    links: [
      { href: "/agenda", label: "Agenda", icon: "agenda" },
      { href: "/month-booking", label: "Agendar por mes", icon: "month" },
      { href: "/waiting-list", label: "Lista de espera", icon: "waiting" },
      { href: "/pickups", label: "Pickups", icon: "pickups" },
    ],
  },
  {
    label: "Clientes",
    links: [
      { href: "/owners", label: "Dueños", icon: "owners" },
      { href: "/pet-groups", label: "Parejas", icon: "pairs" },
    ],
  },
];
export const CONFIG_LINK: NavLink = { href: "/config", label: "Configuración", icon: "config" };

export function useAppShell() {
  const pathname = usePathname();
  const router = useRouter();
  const [navOpen, setNavOpen] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      if (!session) {
        router.replace("/login");
        return;
      }
      setCheckingSession(false);
    });

    return () => {
      active = false;
    };
  }, [router]);

  // El menú móvil se cierra con Escape, como cualquier panel que se abre.
  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNavOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navOpen]);

  function isActive(href: string) {
    return pathname === href || (href !== "/agenda" && pathname.startsWith(href));
  }

  function closeNav() {
    setNavOpen(false);
  }

  function toggleNav() {
    setNavOpen((v) => !v);
  }

  async function logout() {
    setLoggingOut(true);
    await supabase.auth.signOut();
    router.push("/login");
  }

  return { navOpen, checkingSession, loggingOut, isActive, closeNav, toggleNav, logout };
}
