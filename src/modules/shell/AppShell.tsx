"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { MenuIcon } from "@/modules/shared/components/MenuIcon";
import { PawPrintsSpinner } from "@/modules/shared/components/PawPrintsSpinner";
import { VacatedSlotHost } from "@/modules/shared/components/SlotRecommendationModal";

import { NAV_LINKS, useAppShell } from "./hooks/useAppShell";
import { PawMark } from "@/modules/shared/components/PawMark";

// Puerto del <header class="topbar"> + <nav class="main-nav"> de
// docs/prototype/prototype.html — la navegación real ahora la maneja
// next/navigation en vez de mostrar/ocultar <section data-screen>.
export function AppShell({ children }: { children: ReactNode }) {
  const { navOpen, checkingSession, loggingOut, isActive, closeNav, toggleNav, logout } =
    useAppShell();

  if (checkingSession) {
    return null;
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-brand">
          <span className="brand-mark">
            <PawMark size={20} />
          </span>
          <span className="topbar-title">Agenda</span>
        </div>
        <nav className={`main-nav ${navOpen ? "is-open" : ""}`} id="main-nav">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`nav-link ${isActive(link.href) ? "is-active" : ""}`}
              onClick={closeNav}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <button className="btn btn-ghost btn-sm" onClick={logout} disabled={loggingOut}>
          {loggingOut ? <PawPrintsSpinner /> : "Salir"}
        </button>
      </header>

      <button className="mobile-nav-toggle" aria-label="Abrir menú" onClick={toggleNav}>
        <MenuIcon size={22} />
      </button>

      <main className="main-content" id="main-content">
        {children}
      </main>
      <VacatedSlotHost />
    </div>
  );
}
