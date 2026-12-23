import type { AppState, Artboard, Deal, MapShape, Unit } from "./types";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  getState: () => req<AppState>("/api/state"),

  createArtboard: (data: Partial<Artboard>) =>
    req<AppState & { id: string }>("/api/artboards", { method: "POST", body: JSON.stringify(data) }),
  deleteArtboard: (id: string) =>
    req<AppState>(`/api/artboards/${id}`, { method: "DELETE" }),

  createShape: (data: Partial<MapShape>) =>
    req<AppState & { id: string }>("/api/shapes", { method: "POST", body: JSON.stringify(data) }),
  updateShape: (id: string, data: Partial<MapShape>) =>
    req<AppState>(`/api/shapes/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteShape: (id: string) =>
    req<AppState>(`/api/shapes/${id}`, { method: "DELETE" }),

  createUnit: (data: Partial<Unit>) =>
    req<AppState & { id: string }>("/api/units", { method: "POST", body: JSON.stringify(data) }),
  updateUnit: (id: string, data: Partial<Unit>) =>
    req<AppState>(`/api/units/${id}`, { method: "PATCH", body: JSON.stringify(data) }),

  createDeal: (data: Partial<Deal> & { reserve_unit?: boolean }) =>
    req<AppState & { id: string }>("/api/deals", { method: "POST", body: JSON.stringify(data) }),
  updateDeal: (id: string, data: Partial<Deal>) =>
    req<AppState>(`/api/deals/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteDeal: (id: string) =>
    req<AppState>(`/api/deals/${id}`, { method: "DELETE" }),
};
