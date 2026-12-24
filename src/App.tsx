import React, { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Building2,
  PenTool,
  KanbanSquare,
  Grid3X3,
  Users,
  LogOut,
  ExternalLink,
  ArrowLeft,
} from "lucide-react";
import { api, getStoredToken, setStoredToken } from "./api";
import type { AppState, PublicProjectState } from "./types";
import { DeveloperSite } from "./components/DeveloperSite";
import { LoginScreen } from "./components/LoginScreen";
import { AdminDashboard } from "./components/AdminDashboard";
import { ProjectsEmbed } from "./components/ProjectsEmbed";
import { MapEditor } from "./components/MapEditor";
import { PublicViewer } from "./components/PublicViewer";
import { CrmKanban } from "./components/CrmKanban";
import { ChessboardAnalytics } from "./components/ChessboardAnalytics";
import { TeamRoles } from "./components/TeamRoles";

type AdminPage = "dashboard" | "projects" | "editor" | "crm" | "chess" | "team";

export const App: React.FC = () => {
  const params = new URLSearchParams(window.location.search);
  const embedSlug = params.get("embed");
  const startInAdmin = params.get("admin") === "1";

  const [viewMode, setViewMode] = useState<"site" | "admin">(startInAdmin ? "admin" : "site");
  const [publicData, setPublicData] = useState<PublicProjectState | null>(null);
  const [publicErr, setPublicErr] = useState<string | null>(null);

  const [state, setState] = useState<AppState | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [page, setPage] = useState<AdminPage>("dashboard");
  const [activeProjectId, setActiveProjectId] = useState<string>("");
  const [toast, setToast] = useState<string | null>(null);

  function notify(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2500);
  }

  // Load public site / embed project
  useEffect(() => {
    if (!embedSlug && viewMode !== "site") return;
    const slug = embedSlug || "alatoo";
    setPublicErr(null);
    api
      .getPublicProject(slug)
      .then(setPublicData)
      .catch((e) => setPublicErr(e.message || "Объект не найден"));
  }, [embedSlug, viewMode]);

  // Check CRM session on mount and refresh CRM state when entering admin
  useEffect(() => {
    if (embedSlug) return;
    if (!getStoredToken()) {
      setAuthChecked(true);
      return;
    }
    if (viewMode !== "admin" && authChecked) return;
    api
      .getState()
      .then((res) => {
        setState(res);
        setActiveProjectId((prev) =>
          prev && res.projects.some((p) => p.id === prev) ? prev : res.projects[0]?.id || ""
        );
      })
      .catch(() => {
        setStoredToken(null);
        setState(null);
      })
      .finally(() => setAuthChecked(true));
  }, [embedSlug, viewMode]);

  // 1. PURE STANDALONE EMBED WIDGET (/?embed=<slug> — for ANY external website!)
  if (embedSlug) {
    if (publicErr) return <div className="loading-box">Виджет недоступен: {publicErr}</div>;
    if (!publicData) return <div className="loading-box">Загрузка интерактивного плана...</div>;
    return (
      <>
        <PublicViewer data={publicData} onDataChange={setPublicData} notify={notify} />
        {toast && <div className="toast-pill">{toast}</div>}
      </>
    );
  }

  // 2. FULL PUBLIC REAL-ESTATE WEBSITE (default "/")
  if (viewMode === "site") {
    if (publicErr) return <div className="loading-box">Ошибка загрузки сайта: {publicErr}</div>;
    if (!publicData) return <div className="loading-box">Загрузка сайта ЖК...</div>;
    return (
      <>
        <DeveloperSite
          data={publicData}
          onDataChange={setPublicData}
          notify={notify}
          onOpenCrm={() => setViewMode("admin")}
        />
        {toast && <div className="toast-pill">{toast}</div>}
      </>
    );
  }

  // 3. CRM / ADMIN LOGIN SCREEN
  if (!authChecked) return <div className="loading-box">Проверка сессии...</div>;
  if (!state) {
    return (
      <>
        <div className="back-to-site-bar">
          <button type="button" className="mini-btn" onClick={() => setViewMode("site")}>
            <ArrowLeft size={14} /> Вернуться на сайт ЖК
          </button>
        </div>
        <LoginScreen
          onSuccess={(res) => {
            setState(res);
            setActiveProjectId(res.projects[0]?.id || "");
            setPage("dashboard");
          }}
        />
      </>
    );
  }

  // 4. AUTHENTICATED SAAS ADMIN / MANAGER SYSTEM
  const isAdmin = state.user.role === "admin";
  const currentProjectId = state.projects.some((p) => p.id === activeProjectId)
    ? activeProjectId
    : state.projects[0]?.id || "";
  const activeProj = state.projects.find((p) => p.id === currentProjectId);

  const navItems: { key: AdminPage; label: string; icon: React.ReactNode; adminOnly?: boolean }[] = [
    { key: "dashboard", label: "Дашборд", icon: <LayoutDashboard size={16} /> },
    { key: "projects", label: "Проекты и Embed", icon: <Building2 size={16} />, adminOnly: true },
    { key: "editor", label: "Редактор планов", icon: <PenTool size={16} />, adminOnly: true },
    { key: "crm", label: "CRM Воронка", icon: <KanbanSquare size={16} /> },
    { key: "chess", label: "Шахматка", icon: <Grid3X3 size={16} /> },
    { key: "team", label: "Команда и роли", icon: <Users size={16} />, adminOnly: true },
  ];

  async function handleLogout() {
    try {
      await api.logout();
    } catch {}
    setStoredToken(null);
    setState(null);
  }

  return (
    <div className="saas-shell">
      <aside className="saas-sidebar">
        <div className="saas-brand">
          <div className="brand-icon"><Building2 size={16} /></div>
          <div>
            <span className="brand-title">PlanFlow CRM</span>
            <span className="brand-sub">{isAdmin ? "Админ-панель" : "Отдел продаж"}</span>
          </div>
        </div>

        <button type="button" className="mini-btn" onClick={() => setViewMode("site")}>
          <ArrowLeft size={13} /> Перейти на сайт ЖК
        </button>

        <div className="saas-proj-switch">
          <label className="small muted">Активный ЖК</label>
          <select value={currentProjectId} onChange={(e) => setActiveProjectId(e.target.value)}>
            {state.projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>

        <nav className="saas-nav">
          {navItems
            .filter((item) => !item.adminOnly || isAdmin)
            .map((item) => (
              <button
                key={item.key}
                type="button"
                className={`saas-nav-btn ${page === item.key ? "active" : ""}`}
                onClick={() => setPage(item.key)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
        </nav>

        {activeProj && (
          <a
            href={`/?embed=${activeProj.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="saas-preview-link"
          >
            <ExternalLink size={14} /> Чистый виджет (Embed)
          </a>
        )}

        <div className="saas-user-foot">
          <div className="truncate">
            <strong>{state.user.name}</strong>
            <div className="mono small muted">{state.user.email}</div>
          </div>
          <button type="button" className="icon-ghost danger" onClick={handleLogout} title="Выйти">
            <LogOut size={15} />
          </button>
        </div>
      </aside>

      <main className="saas-main">
        {page === "dashboard" && (
          <AdminDashboard
            state={state}
            activeProjectId={currentProjectId}
            onSelectProject={setActiveProjectId}
            onNavigate={(p) => setPage(p as AdminPage)}
          />
        )}
        {page === "projects" && isAdmin && (
          <ProjectsEmbed
            state={state}
            activeProjectId={currentProjectId}
            onSelectProject={setActiveProjectId}
            onStateChange={setState}
            onOpenEditor={() => setPage("editor")}
            notify={notify}
          />
        )}
        {page === "editor" && isAdmin && (
          <MapEditor
            state={state}
            projectId={currentProjectId}
            onStateChange={setState}
            notify={notify}
          />
        )}
        {page === "crm" && (
          <CrmKanban
            state={state}
            projectId={currentProjectId}
            onStateChange={setState}
            notify={notify}
          />
        )}
        {page === "chess" && (
          <ChessboardAnalytics
            state={state}
            projectId={currentProjectId}
            onStateChange={setState}
            notify={notify}
          />
        )}
        {page === "team" && isAdmin && (
          <TeamRoles state={state} onStateChange={setState} notify={notify} />
        )}
      </main>

      {toast && <div className="toast-pill">{toast}</div>}
    </div>
  );
};
