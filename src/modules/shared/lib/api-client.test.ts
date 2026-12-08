import { describe, expect, it, vi } from "vitest";

import { fetchAllPages, MAX_PAGE_SIZE } from "./api-client";

vi.mock("./supabase-client", () => ({ supabase: { auth: {} } }));

function pageOf(rows: number[], page: number, limit: number) {
  const start = (page - 1) * limit;
  return Promise.resolve({
    data: rows.slice(start, start + limit),
    total: rows.length,
    page,
    limit,
  });
}

describe("fetchAllPages", () => {
  it("con una sola página hace un solo request", async () => {
    const fetchPage = vi.fn((page: number, limit: number) => pageOf([1, 2, 3], page, limit));
    await expect(fetchAllPages(fetchPage)).resolves.toEqual([1, 2, 3]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(fetchPage).toHaveBeenCalledWith(1, MAX_PAGE_SIZE);
  });

  it("junta todas las páginas en orden, sin pedir más que `total`", async () => {
    const rows = Array.from({ length: 250 }, (_, i) => i);
    const fetchPage = vi.fn((page: number, limit: number) => pageOf(rows, page, limit));
    await expect(fetchAllPages(fetchPage)).resolves.toEqual(rows);
    expect(fetchPage.mock.calls).toEqual([
      [1, 100],
      [2, 100],
      [3, 100],
    ]);
  });

  it("sin resultados devuelve lista vacía", async () => {
    const fetchPage = vi.fn((page: number, limit: number) => pageOf([], page, limit));
    await expect(fetchAllPages(fetchPage)).resolves.toEqual([]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });
});
