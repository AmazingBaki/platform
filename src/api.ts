import type { AppState, Artboard, Deal, MapShape, Project, PublicProjectState, Unit, UserRole } from "./types";

const TOKEN_KEY = "planflow_token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function req<T>(path: string, init?: RequestInit, auth = true): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (auth) {
    const token = getStoredToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(path, { headers, ...init });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const j = await res.json();
      if (j.error) msg = j.error;
    } catch {}
    throw new Error(msg);
  }
  return res.json();
}

export const api = {
  // Auth
  login: (email: string, password: string) =>
    req<AppState & { token: string }>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }, false),
  logout: () => req<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  getState: () => req<AppState>("/api/state"),

  // Public Embed Widget (NO AUTH)
  getPublicProject: (slug: string) =>
    req<PublicProjectState>(`/api/public/projects/${encodeURIComponent(slug)}`, undefined, false),
  submitPublicLead: (slug: string, data: Partial<Deal> & { reserve_unit?: boolean }) =>
    req<PublicProjectState & { id: string }>(
      `/api/public/projects/${encodeURIComponent(slug)}/leads`,
      { method: "POST", body: JSON.stringify(data) },
      false
    ),

  // Projects (Admin)
  createProject: (data: Partial<Project> & { facade_url?: string }) =>
    req<AppState & { id: string; slug: string }>("/api/projects", { method: "POST", body: JSON.stringify(data) }),
  deleteProject: (id: string) => req<AppState>(`/api/projects/${id}`, { method: "DELETE" }),

  // Users / Roles (Admin)
  createUser: (data: { name: string; email: string; password: string; role: UserRole }) =>
    req<AppState>("/api/users", { method: "POST", body: JSON.stringify(data) }),
  deleteUser: (id: string) => req<AppState>(`/api/users/${id}`, { method: "DELETE" }),

  // Artboards & Shapes (Admin)
  createArtboard: (data: Partial<Artboard>) =>
    req<AppState & { id: string }>("/api/artboards", { method: "POST", body: JSON.stringify(data) }),
  deleteArtboard: (id: string) => req<AppState>(`/api/artboards/${id}`, { method: "DELETE" }),

  createShape: (data: Partial<MapShape>) =>
    req<AppState & { id: string }>("/api/shapes", { method: "POST", body: JSON.stringify(data) }),
  updateShape: (id: string, data: Partial<MapShape>) =>
    req<AppState>(`/api/shapes/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteShape: (id: string) => req<AppState>(`/api/shapes/${id}`, { method: "DELETE" }),

  // Units & Deals (Admin + Manager)
  createUnit: (data: Partial<Unit>) =>
    req<AppState & { id: string }>("/api/units", { method: "POST", body: JSON.stringify(data) }),
  updateUnit: (id: string, data: Partial<Unit>) =>
    req<AppState>(`/api/units/${id}`, { method: "PATCH", body: JSON.stringify(data) }),

  createDeal: (data: Partial<Deal>) =>
    req<AppState & { id: string }>("/api/deals", { method: "POST", body: JSON.stringify(data) }),
  updateDeal: (id: string, data: Partial<Deal>) =>
    req<AppState>(`/api/deals/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteDeal: (id: string) => req<AppState>(`/api/deals/${id}`, { method: "DELETE" }),
};
