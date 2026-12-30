import { vi } from "vitest";

/** A tiny request context: tests set cookies and an address the way a browser would. */
export const jar = new Map<string, string>();
export const head = new Map<string, string>([["x-real-ip", "10.0.0.1"]]);
vi.mock("next/headers", async () => {
  const { jar: j, head: h } = await import("./setup");
  return {
    cookies: async () => ({
      get: (k: string) => (j.has(k) ? { name: k, value: j.get(k)! } : undefined),
      set: (k: string, v: string) => void j.set(k, v), delete: (k: string) => void j.delete(k),
    }),
    headers: async () => ({ get: (k: string) => h.get(k) ?? null }),
  };
});