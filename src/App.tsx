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
  Search,
  FileText,
} from "lucide-react";
import { api, getStoredToken, setStoredToken } from "./api";
import type { AppState, PublicProjectState, PublicProjectSummary } from "./types";
import { DeveloperSite } from "./components/DeveloperSite";
import { DeveloperHome } from "./components/DeveloperHome";
import { LoginScreen } from "./components/LoginScreen";
import { AdminDashboard } from "./components/AdminDashboard";
import { ProjectsEmbed } from "./components/ProjectsEmbed";
import { MapEditor } from "./components/MapEditor";
import { PublicViewer } from "./components/PublicViewer";
import { CrmKanban } from "./components/CrmKanban";
import { ChessboardAnalytics } from "./components/ChessboardAnalytics";
import { TeamRoles } from "./components/TeamRoles";
import { SiteContentEditor } from "./components/SiteContentEditor";

type AdminPage = "dashboard" | "projects" | "crm" | "team";
type ProjectTab = "chess" | "editor" | "crm" | "content" | "overview";

function parseProjectSlugFromLocation(): string | null {
  const params = new URLSearchParams(window.location.search);
  if (params.get("embed")) return params.get("embed");
  if (params.get("project")) return params.get("project");
  const m = window.location.pathname.match(/^\/projects\/([^/]+)\/?$/);
  return m ? decodeURIComponent(m[1]) : null;
}

export const App: React.FC = () => {
  const params = new URLSearchParams(window.location.search);
  const embedSlug = params.get("embed");
  const pathname = window.location.pathname.replace(/\/+$/, "");
  const startInAdmin = pathname === "/admin" || params.get("admin") === "1";

  const [viewMode, setViewMode] = useState<"site" | "admin">(startInAdmin ? "admin" : "site");
  const [publicProjects, setPublicProjects] = useState<PublicProjectSummary[]>([]);
  const [publicSlug, setPublicSlug] = useState<string | null>(() => parseProjectSlugFromLocation());
  const [publicData, setPublicData] = useState<PublicProjectState | null>(null);
  const [publicErr, setPublicErr] = useState<string | null>(null);

  const [state, setState] = useState<AppState | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [page, setPage] = useState<AdminPage>("projects");
  const [openedProjectId, setOpenedProjectId] = useState<string | null>(null);
  const [projectTab, setProjectTab] = useState<ProjectTab>("chess");
  const [activeProjectId, setActiveProjectId] = useState<string>("");
  const [toast, setToast] = useState<string | null>(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && viewMode === "admin" && state) {
        e.preventDefault();
        setCmdOpen((v) => !v);
        setCmdQuery("");
      } else if (e.key === "Escape") {
        setCmdOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewMode, state]);

  useEffect(() => {
    const onPop = () => {
      const nextPath = window.location.pathname.replace(/\/+$/, "");
      const nextParams = new URLSearchParams(window.location.search);
      if (nextPath === "/admin" || nextParams.get("admin") === "1") {
        setViewMode("admin");
      } else {
        setViewMode("site");
        setPublicSlug(parseProjectSlugFromLocation());
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function openPublicProject(slug: string) {
    setPublicData(null);
    setPublicSlug(slug);
    setViewMode("site");
    window.history.pushState({}, "", `/projects/${encodeURIComponent(slug)}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goToDeveloperHome() {
    setPublicSlug(null);
    setPublicData(null);
    setViewMode("site");
    window.history.pushState({}, "", "/");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goToPublicSite() {
    goToDeveloperHome();
  }

  function notify(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2500);
  }

  // Load public projects portfolio list
  useEffect(() => {
    if (embedSlug || viewMode !== "site") return;
    api
      .listPublicProjects()
      .then((res) => setPublicProjects(res.projects))
      .catch(() => {});
  }, [embedSlug, viewMode, publicData?.project.id]);

  // Load public site / embed project
  useEffect(() => {
    if (!embedSlug && viewMode !== "site") return;
    const slug = embedSlug || publicSlug;
    if (!slug) {
      setPublicData(null);
      setPublicErr(null);
      return;
    }
    setPublicErr(null);
    api
      .getPublicProject(slug)
      .then(setPublicData)
      .catch((e) => setPublicErr(e.message || "Объект не найден"));
  }, [embedSlug, viewMode, publicSlug]);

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
        {cmdOpen && state && (
        <div className="o2-modal-bg" onClick={() => setCmdOpen(false)}>
          <div className="cmdk-modal" onClick={(e) => e.stopPropagation()}>
            <div className="cmdk-input-wrap">
              <Search size={16} />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Поиск квартиры (A-501), клиента или раздела..."
              />
            </div>
            <div className="cmdk-list">
              {state.units
                .filter((u) => !cmdQuery || u.code.toLowerCase().includes(cmdQuery.toLowerCase()))
                .slice(0, 5)
                .map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    className="cmdk-row"
                    onClick={() => {
                      openProjectWorkspace(u.project_id, "chess");
                      setCmdOpen(false);
                    }}
                  >
                    <span className="mono">Кв. {u.code}</span>
                    <span>{u.floor} эт. · {u.rooms}К · {u.area} м²</span>
                    <strong className="mono">${u.price.toLocaleString("ru-RU")}</strong>
                  </button>
                ))}
              {state.deals
                .filter(
                  (d) =>
                    !cmdQuery ||
                    d.client_name.toLowerCase().includes(cmdQuery.toLowerCase()) ||
                    d.phone.includes(cmdQuery)
                )
                .slice(0, 4)
                .map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className="cmdk-row"
                    onClick={() => {
                      setActiveProjectId(d.project_id);
                      setPage("crm");
                      setCmdOpen(false);
                    }}
                  >
                    <span>Сделка: {d.client_name}</span>
                    <span className="mono">{d.phone}</span>
                    <strong className="mono">${d.budget.toLocaleString("ru-RU")}</strong>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast-pill">{toast}</div>}
      </>
    );
  }

  // 2. FULL PUBLIC REAL-ESTATE WEBSITE ("/" = Developer Home, "/projects/:slug" = Dedicated Complex Page)
  if (viewMode === "site") {
    if (!publicSlug) {
      return (
        <>
          <DeveloperHome projects={publicProjects} onOpenProject={openPublicProject} />
          {toast && <div className="toast-pill">{toast}</div>}
        </>
      );
    }
    if (publicErr) return <div className="loading-box">Ошибка загрузки объекта: {publicErr}</div>;
    if (!publicData) return <div className="loading-box">Загрузка страницы объекта...</div>;
    return (
      <>
        <DeveloperSite
          key={publicData.project.id}
          data={publicData}
          onBackToHome={goToDeveloperHome}
          onDataChange={setPublicData}
          notify={notify}
        />
        {cmdOpen && state && (
        <div className="o2-modal-bg" onClick={() => setCmdOpen(false)}>
          <div className="cmdk-modal" onClick={(e) => e.stopPropagation()}>
            <div className="cmdk-input-wrap">
              <Search size={16} />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Поиск квартиры (A-501), клиента или раздела..."
              />
            </div>
            <div className="cmdk-list">
              {state.units
                .filter((u) => !cmdQuery || u.code.toLowerCase().includes(cmdQuery.toLowerCase()))
                .slice(0, 5)
                .map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    className="cmdk-row"
                    onClick={() => {
                      openProjectWorkspace(u.project_id, "chess");
                      setCmdOpen(false);
                    }}
                  >
                    <span className="mono">Кв. {u.code}</span>
                    <span>{u.floor} эт. · {u.rooms}К · {u.area} м²</span>
                    <strong className="mono">${u.price.toLocaleString("ru-RU")}</strong>
                  </button>
                ))}
              {state.deals
                .filter(
                  (d) =>
                    !cmdQuery ||
                    d.client_name.toLowerCase().includes(cmdQuery.toLowerCase()) ||
                    d.phone.includes(cmdQuery)
                )
                .slice(0, 4)
                .map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className="cmdk-row"
                    onClick={() => {
                      setActiveProjectId(d.project_id);
                      setPage("crm");
                      setCmdOpen(false);
                    }}
                  >
                    <span>Сделка: {d.client_name}</span>
                    <span className="mono">{d.phone}</span>
                    <strong className="mono">${d.budget.toLocaleString("ru-RU")}</strong>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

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
          <button type="button" className="mini-btn" onClick={goToPublicSite}>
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
  const projectUnitsCount = state.units.filter((u) => !currentProjectId || u.project_id === currentProjectId).length;
  const roleLabel =
    state.user.role === "admin"
      ? "Администратор"
      : state.user.role === "broker"
        ? "Брокер"
        : "Менеджер";

  type NavItem = {
    key: AdminPage;
    label: string;
    icon: React.ReactNode;
    adminOnly?: boolean;
    badge?: number;
  };

  function openProjectWorkspace(projId: string, initialTab: ProjectTab = "chess") {
    setActiveProjectId(projId);
    setOpenedProjectId(projId);
    setProjectTab(initialTab);
    setPage("projects");
  }

  const navGroups: { title: string; items: NavItem[] }[] = [
    {
      title: "Компания",
      items: [
        { key: "projects", label: "Объекты (ЖК)", icon: <Building2 size={15} />, badge: state.projects.length },
        { key: "dashboard", label: "Сводка продаж", icon: <LayoutDashboard size={15} /> },
        { key: "crm", label: "Все заявки", icon: <KanbanSquare size={15} />, badge: state.deals.length },
      ],
    },
    {
      title: "Настройки",
      items: [
        { key: "team", label: "Сотрудники", icon: <Users size={15} />, adminOnly: true },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);
  const openedProject = openedProjectId ? state.projects.find((p) => p.id === openedProjectId) || null : null;
  const projectTabLabels: Record<ProjectTab, string> = {
    chess: "Квартиры",
    editor: "Фасад и этажи",
    crm: "Заявки",
    content: "Тексты и цены",
    overview: "Обзор",
  };
  const currentPageLabel = allNavItems.find((i) => i.key === page)?.label || "Объекты (ЖК)";

  async function handleLogout() {
    try {
      await api.logout();
    } catch {}
    setStoredToken(null);
    setState(null);
  }

  return (
    <div className="saas-shell">
      <header className="wp-admin-bar">
        <div className="wp-ab-left">
          <span className="wp-ab-brand">
            <Building2 size={14} /> PlanFlow CRM
          </span>

          <button type="button" className="wp-ab-btn" onClick={goToPublicSite}>
            <ArrowLeft size={13} /> Сайт ЖК
          </button>

          <span className="wp-ab-crumb" aria-label="Текущий раздел">
            <i>/</i>
            {page === "projects" && openedProject ? (
              <>
                <button
                  type="button"
                  className="wp-ab-crumb-link"
                  onClick={() => setOpenedProjectId(null)}
                >
                  Объекты (ЖК)
                </button>
                <i>/</i>
                <strong>{openedProject.name}</strong>
                <i>/</i>
                <span>{projectTabLabels[projectTab]}</span>
              </>
            ) : (
              <strong>{currentPageLabel}</strong>
            )}
          </span>

          <button
            type="button"
            className="wp-ab-btn"
            onClick={() => {
              setCmdOpen(true);
              setCmdQuery("");
            }}
            title="Быстрый поиск (Ctrl+K)"
          >
            <Search size={13} /> Поиск
          </button>
        </div>

        <div className="wp-ab-right">
          <span className="wp-ab-user">
            {state.user.name.replace(/\s*\(.*?\)\s*/g, "").trim() || state.user.name} <small>· {roleLabel}</small>
          </span>
          <button type="button" className="wp-ab-btn" onClick={handleLogout}>
            <LogOut size={13} /> Выйти
          </button>
        </div>
      </header>

      <aside className="saas-sidebar">
        <nav className="saas-nav" aria-label="Навигация админки">
          {navGroups.map((group) => {
            const visibleItems = group.items.filter((item) => !item.adminOnly || isAdmin);
            if (!visibleItems.length) return null;
            return (
              <div key={group.title} className="wp-nav-group">
                <div className="wp-nav-group-label">{group.title}</div>
                {visibleItems.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`saas-nav-btn ${page === item.key ? "active" : ""}`}
                    onClick={() => {
                      setPage(item.key);
                      if (item.key === "projects") setOpenedProjectId(null);
                    }}
                  >
                    {item.icon}
                    <span className="wp-nav-text">{item.label}</span>
                    {typeof item.badge === "number" && (
                      <span className="wp-nav-badge mono">{item.badge}</span>
                    )}
                  </button>
                ))}
              </div>
            );
          })}
        </nav>
      </aside>

      <main className="saas-main">
        {page === "dashboard" && (
          <AdminDashboard
            state={state}
            activeProjectId={currentProjectId}
            onSelectProject={(id) => openProjectWorkspace(id, "chess")}
            onNavigate={(p) => {
              if (p === "projects") {
                setOpenedProjectId(null);
                setPage("projects");
              } else if (p === "chess" || p === "editor" || p === "content") {
                openProjectWorkspace(currentProjectId, p as ProjectTab);
              } else {
                setPage(p as AdminPage);
              }
            }}
          />
        )}

        {page === "projects" && !openedProject && (
          <ProjectsEmbed
            state={state}
            activeProjectId={currentProjectId}
            onSelectProject={(id) => openProjectWorkspace(id, "chess")}
            onStateChange={setState}
            onOpenEditor={(id?: string) => openProjectWorkspace(id || currentProjectId, "editor")}
            notify={notify}
          />
        )}

        {page === "projects" && openedProject && (
          <div className="proj-workspace">
            <div className="proj-workspace-head">
              <div className="pwh-top">
                <button type="button" className="mini-btn" onClick={() => setOpenedProjectId(null)}>
                  <ArrowLeft size={13} /> Все объекты
                </button>
                <div>
                  <h2>{openedProject.name}</h2>
                  <span className="muted small">
                    {openedProject.address} · Сдача: {openedProject.delivery_date}
                  </span>
                </div>
                <a
                  href={`/projects/${openedProject.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mini-btn"
                  style={{ marginLeft: "auto" }}
                >
                  <ExternalLink size={13} /> Открыть сайт ЖК
                </a>
              </div>

              <div className="proj-workspace-tabs" role="tablist">
                <button
                  type="button"
                  className={projectTab === "chess" ? "active" : ""}
                  onClick={() => setProjectTab("chess")}
                >
                  <Grid3X3 size={14} /> Квартиры ({state.units.filter((u) => u.project_id === openedProject.id).length})
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    className={projectTab === "editor" ? "active" : ""}
                    onClick={() => setProjectTab("editor")}
                  >
                    <PenTool size={14} /> Фасад и этажи
                  </button>
                )}
                <button
                  type="button"
                  className={projectTab === "crm" ? "active" : ""}
                  onClick={() => setProjectTab("crm")}
                >
                  <KanbanSquare size={14} /> Заявки ({state.deals.filter((d) => d.project_id === openedProject.id).length})
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    className={projectTab === "content" ? "active" : ""}
                    onClick={() => setProjectTab("content")}
                  >
                    <FileText size={14} /> Тексты и цены
                  </button>
                )}
                <button
                  type="button"
                  className={projectTab === "overview" ? "active" : ""}
                  onClick={() => setProjectTab("overview")}
                >
                  <LayoutDashboard size={14} /> Статистика
                </button>
              </div>
            </div>

            {projectTab === "chess" && (
              <ChessboardAnalytics
                state={state}
                projectId={openedProject.id}
                onStateChange={setState}
                notify={notify}
              />
            )}
            {projectTab === "editor" && isAdmin && (
              <MapEditor
                state={state}
                projectId={openedProject.id}
                onStateChange={setState}
                onOpenProjects={() => setOpenedProjectId(null)}
                notify={notify}
              />
            )}
            {projectTab === "crm" && (
              <CrmKanban
                state={state}
                projectId={openedProject.id}
                onStateChange={setState}
                notify={notify}
              />
            )}
            {projectTab === "content" && isAdmin && (
              <SiteContentEditor
                state={state}
                projectId={openedProject.id}
                onStateChange={setState}
                notify={notify}
              />
            )}
            {projectTab === "overview" && (
              <AdminDashboard
                state={state}
                activeProjectId={openedProject.id}
                onSelectProject={(id) => openProjectWorkspace(id, "chess")}
                onNavigate={(p) => {
                  if (p === "chess" || p === "editor" || p === "content" || p === "crm") {
                    setProjectTab(p as ProjectTab);
                  } else {
                    setOpenedProjectId(null);
                    setPage("projects");
                  }
                }}
              />
            )}
          </div>
        )}

        {page === "crm" && (
          <CrmKanban
            state={state}
            projectId={currentProjectId}
            onStateChange={setState}
            notify={notify}
          />
        )}
        {page === "team" && isAdmin && (
          <TeamRoles state={state} activeProjectId={currentProjectId} onStateChange={setState} notify={notify} />
        )}
      </main>

      {cmdOpen && state && (
        <div className="o2-modal-bg" onClick={() => setCmdOpen(false)}>
          <div className="cmdk-modal" onClick={(e) => e.stopPropagation()}>
            <div className="cmdk-input-wrap">
              <Search size={16} />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Поиск квартиры (A-501), клиента или раздела..."
              />
            </div>
            <div className="cmdk-list">
              {state.units
                .filter((u) => !cmdQuery || u.code.toLowerCase().includes(cmdQuery.toLowerCase()))
                .slice(0, 5)
                .map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    className="cmdk-row"
                    onClick={() => {
                      openProjectWorkspace(u.project_id, "chess");
                      setCmdOpen(false);
                    }}
                  >
                    <span className="mono">Кв. {u.code}</span>
                    <span>{u.floor} эт. · {u.rooms}К · {u.area} м²</span>
                    <strong className="mono">${u.price.toLocaleString("ru-RU")}</strong>
                  </button>
                ))}
              {state.deals
                .filter(
                  (d) =>
                    !cmdQuery ||
                    d.client_name.toLowerCase().includes(cmdQuery.toLowerCase()) ||
                    d.phone.includes(cmdQuery)
                )
                .slice(0, 4)
                .map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className="cmdk-row"
                    onClick={() => {
                      setActiveProjectId(d.project_id);
                      setPage("crm");
                      setCmdOpen(false);
                    }}
                  >
                    <span>Сделка: {d.client_name}</span>
                    <span className="mono">{d.phone}</span>
                    <strong className="mono">${d.budget.toLocaleString("ru-RU")}</strong>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast-pill">{toast}</div>}
    </div>
  );
};
