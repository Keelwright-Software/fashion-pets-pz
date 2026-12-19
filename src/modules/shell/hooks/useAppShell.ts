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
      { href: "/month-booking", label: "Agendar por año", icon: "month" },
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

// Recordamos si el menú de escritorio quedó oculto, entre visitas.
export const COLLAPSED_KEY = "fp.sidebar-collapsed";

function readCollapsed() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

export interface ShellUser {
  name: string;
  email: string;
}

// Quién está usando la app. Supabase solo garantiza el correo; si la cuenta
// tiene un nombre cargado en sus metadatos se usa ese, si no, lo que va antes
// de la arroba.
function toShellUser(user: { email?: string; user_metadata?: Record<string, unknown> }): ShellUser {
  const meta = user.user_metadata ?? {};
  const raw = meta.full_name ?? meta.name;
  const email = user.email ?? "";
  const name = typeof raw === "string" && raw.trim() ? raw.trim() : email.split("@")[0];
  return { name, email };
}

export function userInitial(user: ShellUser) {
  return user.name.charAt(0).toUpperCase() || "?";
}

export function useAppShell() {
  const pathname = usePathname();
  const router = useRouter();
  const [navOpen, setNavOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [checkingSession, setCheckingSession] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [user, setUser] = useState<ShellUser | null>(null);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      if (!session) {
        router.replace("/login");
        return;
      }
      setUser(toShellUser(session.user));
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

  function toggleCollapsed() {
    setCollapsed((v) => {
      const next = !v;
      try {
        window.localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // Sin almacenamiento (modo privado): el estado vale solo para esta visita.
      }
      return next;
    });
  }

  async function logout() {
    setLoggingOut(true);
    await supabase.auth.signOut();
    router.push("/login");
  }

  return {
    navOpen,
    collapsed,
    user,
    checkingSession,
    loggingOut,
    isActive,
    closeNav,
    toggleNav,
    toggleCollapsed,
    logout,
  };
}
