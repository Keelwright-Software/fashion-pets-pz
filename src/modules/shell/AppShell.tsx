"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { MenuIcon } from "@/modules/shared/components/MenuIcon";
import { PawMark } from "@/modules/shared/components/PawMark";
import { PawPrintsSpinner } from "@/modules/shared/components/PawPrintsSpinner";
import { VacatedSlotHost } from "@/modules/shared/components/SlotRecommendationModal";

import { NavIcon } from "./NavIcon";
import { CONFIG_LINK, NAV_GROUPS, useAppShell, type NavLink } from "./hooks/useAppShell";

// Menú lateral fijo en escritorio; en pantallas chicas es un panel que se
// abre desde la barra superior. La navegación la maneja next/navigation.
export function AppShell({ children }: { children: ReactNode }) {
  const { navOpen, checkingSession, loggingOut, isActive, closeNav, toggleNav, logout } =
    useAppShell();

  if (checkingSession) {
    return null;
  }

  const item = (link: NavLink) => (
    <Link
      key={link.href}
      href={link.href}
      className={`nav-link ${isActive(link.href) ? "is-active" : ""}`}
      aria-current={isActive(link.href) ? "page" : undefined}
      onClick={closeNav}
    >
      <NavIcon name={link.icon} />
      <span>{link.label}</span>
    </Link>
  );

  return (
    <div className="app-shell">
      <header className="mobile-topbar">
        <button
          className="mobile-nav-toggle"
          aria-label={navOpen ? "Cerrar menú" : "Abrir menú"}
          aria-expanded={navOpen}
          aria-controls="sidebar"
          onClick={toggleNav}
        >
          <MenuIcon size={22} />
        </button>
        <span className="sidebar-brand">
          <span className="brand-mark">
            <PawMark size={20} />
          </span>
          Agenda
        </span>
      </header>

      <aside className={`sidebar ${navOpen ? "is-open" : ""}`} id="sidebar">
        <div className="sidebar-brand">
          <span className="brand-mark">
            <PawMark size={20} />
          </span>
          Agenda
        </div>
        <nav className="sidebar-nav" aria-label="Principal">
          {NAV_GROUPS.map((group) => (
            <div className="sidebar-group" key={group.label}>
              <span className="sidebar-label">{group.label}</span>
              {group.links.map(item)}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          {item(CONFIG_LINK)}
          <button className="nav-link" onClick={logout} disabled={loggingOut}>
            <NavIcon name="logout" />
            <span>{loggingOut ? <PawPrintsSpinner /> : "Salir"}</span>
          </button>
        </div>
      </aside>
      {navOpen ? <div className="sidebar-scrim" onClick={closeNav} aria-hidden="true" /> : null}

      <main className="main-content" id="main-content">
        {children}
      </main>
      <VacatedSlotHost />
    </div>
  );
}
