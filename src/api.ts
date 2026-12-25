import type { AppState, Artboard, Deal, MapShape, Project, PublicProjectState, PublicProjectSummary, Unit, UserRole } from "./types";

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
  listPublicProjects: () => req<{ projects: PublicProjectSummary[] }>("/api/public/projects", undefined, false),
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
  updateProject: (id: string, data: Partial<Project>) =>
    req<AppState>(`/api/projects/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteProject: (id: string) => req<AppState>(`/api/projects/${id}`, { method: "DELETE" }),

  // Users / Roles (Admin)
  createUser: (data: { name: string; email: string; password: string; role: UserRole }) =>
    req<AppState>("/api/users", { method: "POST", body: JSON.stringify(data) }),
  updateUserRole: (id: string, role: UserRole) =>
    req<AppState>(`/api/users/${id}`, { method: "PATCH", body: JSON.stringify({ role }) }),
  deleteUser: (id: string) => req<AppState>(`/api/users/${id}`, { method: "DELETE" }),

  // Artboards & Shapes (Admin)
  createArtboard: (data: Partial<Artboard>) =>
    req<AppState & { id: string }>("/api/artboards", { method: "POST", body: JSON.stringify(data) }),
  updateArtboard: (id: string, data: Partial<Artboard>) =>
    req<AppState>(`/api/artboards/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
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

  // Dynamic Repricing, Telegram & CSV Export
  repriceUnits: (data: {
    project_id: string;
    rooms?: number;
    min_floor?: number;
    max_floor?: number;
    percent?: number;
    delta_per_m2?: number;
  }) => req<AppState & { updated_count: number }>("/api/units/reprice", { method: "POST", body: JSON.stringify(data) }),

  generateFloors: (data: {
    project_id: string;
    building: string;
    from_floor: number;
    to_floor: number;
    units_per_floor: number;
    base_price_per_m2: number;
  }) => req<AppState & { created_count: number }>("/api/units/generate", { method: "POST", body: JSON.stringify(data) }),

  updateProjectTelegram: (projectId: string, data: { telegram_bot_token: string; telegram_chat_id: string }) =>
    req<AppState>(`/api/projects/${projectId}/telegram`, { method: "PATCH", body: JSON.stringify(data) }),

  testProjectTelegram: (projectId: string) =>
    req<{ ok: boolean; sent: boolean; message: string }>(`/api/projects/${projectId}/telegram/test`, { method: "POST" }),

  uploadModel3D: (filename: string, data_base64: string) =>
    req<{ url: string }>("/api/uploads/model", { method: "POST", body: JSON.stringify({ filename, data_base64 }) }),

  downloadExportCsv: async (kind: "chessboard" | "deals", projectId: string) => {
    const token = getStoredToken();
    const res = await fetch(`/api/export/${kind}.csv?project_id=${encodeURIComponent(projectId)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error(`Ошибка экспорта (HTTP ${res.status})`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `planflow-${kind}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },
};
