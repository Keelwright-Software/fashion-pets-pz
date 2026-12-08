import { act, renderHook, waitFor } from "@testing-library/react";
import { usePathname, useRouter } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { COLLAPSED_KEY, useAppShell, userInitial } from "./useAppShell";

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(),
  useRouter: vi.fn(),
}));

const getSession = vi.fn();
const signOut = vi.fn();

vi.mock("@/modules/shared/lib/supabase-client", () => ({
  supabase: { auth: { getSession: () => getSession(), signOut: () => signOut() } },
}));

const push = vi.fn();
const replace = vi.fn();

beforeEach(() => {
  push.mockClear();
  replace.mockClear();
  signOut.mockClear();
  signOut.mockResolvedValue(undefined);
  getSession.mockResolvedValue({
    data: { session: { access_token: "token", user: { email: "ana@fashionpets.cr" } } },
  });
  vi.mocked(useRouter).mockReturnValue({
    push,
    replace,
  } as unknown as ReturnType<typeof useRouter>);
});

describe("useAppShell", () => {
  it("stops checking the session once one is found", async () => {
    vi.mocked(usePathname).mockReturnValue("/agenda");
    const { result } = renderHook(() => useAppShell());

    expect(result.current.checkingSession).toBe(true);
    await waitFor(() => expect(result.current.checkingSession).toBe(false));
    expect(replace).not.toHaveBeenCalled();
  });

  it("redirects to /login when there is no session", async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    vi.mocked(usePathname).mockReturnValue("/agenda");
    const { result } = renderHook(() => useAppShell());

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(result.current.checkingSession).toBe(true);
  });

  it("marks the exact-match link active and leaves the others inactive", async () => {
    vi.mocked(usePathname).mockReturnValue("/agenda");
    const { result } = renderHook(() => useAppShell());
    await waitFor(() => expect(result.current.checkingSession).toBe(false));

    expect(result.current.isActive("/agenda")).toBe(true);
    expect(result.current.isActive("/owners")).toBe(false);
  });

  it("treats /agenda as an exact match only, not a prefix for other routes", async () => {
    vi.mocked(usePathname).mockReturnValue("/owners/o1");
    const { result } = renderHook(() => useAppShell());
    await waitFor(() => expect(result.current.checkingSession).toBe(false));

    expect(result.current.isActive("/owners")).toBe(true);
    expect(result.current.isActive("/agenda")).toBe(false);
  });

  it("toggles and closes the mobile nav", async () => {
    vi.mocked(usePathname).mockReturnValue("/agenda");
    const { result } = renderHook(() => useAppShell());
    await waitFor(() => expect(result.current.checkingSession).toBe(false));

    expect(result.current.navOpen).toBe(false);
    act(() => result.current.toggleNav());
    expect(result.current.navOpen).toBe(true);
    act(() => result.current.closeNav());
    expect(result.current.navOpen).toBe(false);
  });

  it("collapses the desktop sidebar and remembers it across visits", async () => {
    // Algunas versiones de Node tapan el localStorage de jsdom con uno vacío:
    // el test trae el suyo, en memoria.
    const store = new Map<string, string>();
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
    });
    vi.mocked(usePathname).mockReturnValue("/agenda");
    const first = renderHook(() => useAppShell());
    await waitFor(() => expect(first.result.current.checkingSession).toBe(false));

    expect(first.result.current.collapsed).toBe(false);
    act(() => first.result.current.toggleCollapsed());
    expect(first.result.current.collapsed).toBe(true);
    first.unmount();

    const second = renderHook(() => useAppShell());
    expect(second.result.current.collapsed).toBe(true);
    act(() => second.result.current.toggleCollapsed());
    expect(window.localStorage.getItem(COLLAPSED_KEY)).toBe("0");
  });

  it("names the signed-in user by the part of the email before the @ when there is no name", async () => {
    vi.mocked(usePathname).mockReturnValue("/agenda");
    const { result } = renderHook(() => useAppShell());
    await waitFor(() => expect(result.current.checkingSession).toBe(false));

    expect(result.current.user).toEqual({ name: "ana", email: "ana@fashionpets.cr" });
    expect(userInitial(result.current.user!)).toBe("A");
  });

  it("prefers the name from the account metadata", async () => {
    getSession.mockResolvedValue({
      data: {
        session: {
          user: { email: "ana@fashionpets.cr", user_metadata: { full_name: " Laura Soto " } },
        },
      },
    });
    vi.mocked(usePathname).mockReturnValue("/agenda");
    const { result } = renderHook(() => useAppShell());
    await waitFor(() => expect(result.current.checkingSession).toBe(false));

    expect(result.current.user).toEqual({ name: "Laura Soto", email: "ana@fashionpets.cr" });
    expect(userInitial(result.current.user!)).toBe("L");
  });

  it("signs out of Supabase and navigates to /login on logout", async () => {
    vi.mocked(usePathname).mockReturnValue("/agenda");
    const { result } = renderHook(() => useAppShell());
    await waitFor(() => expect(result.current.checkingSession).toBe(false));

    await act(() => result.current.logout());

    expect(signOut).toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith("/login");
  });
});
