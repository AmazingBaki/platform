import React, { useEffect, useState } from "react";
import { ArrowLeft, KanbanSquare, Grid3X3, PenTool, Building } from "lucide-react";
import { api } from "./api";
import type { AppState } from "./types";
import { MapEditor } from "./components/MapEditor";
import { PublicViewer } from "./components/PublicViewer";
import { CrmKanban } from "./components/CrmKanban";
import { ChessboardAnalytics } from "./components/ChessboardAnalytics";

type AdminTab = "editor" | "crm" | "chess";

export const App: React.FC = () => {
  const [mode, setMode] = useState<"buyer" | "admin">("buyer");
  const [adminTab, setAdminTab] = useState<AdminTab>("crm");
  const [state, setState] = useState<AppState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    api
      .getState()
      .then(setState)
      .catch((e) => setError(e.message || "Не удалось подключиться к серверу API"));
  }, []);

  function notify(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
  }

  if (error) {
    return (
      <div className="loading-box">
        Ошибка API: {error}. Убедитесь, что запущен сервер <code>node server/index.mjs</code>.
      </div>
    );
  }

  if (!state) {
    return <div className="loading-box">Загрузка ЖК «Ала-Тоо»...</div>;
  }

  // PUBLIC EXTERNAL BUYER EXPERIENCE (ZERO ADMIN CHROME — JUST LIKE o2.kg/plan/garmoniya/)
  if (mode === "buyer") {
    return (
      <>
        <PublicViewer
          state={state}
          onStateChange={setState}
          notify={notify}
          onOpenAdmin={() => setMode("admin")}
        />
        {toast && <div className="toast-pill">{toast}</div>}
      </>
    );
  }

  // DEVELOPER CRM & MAP EDITOR WORKSPACE (CLEAN LIGHT ARCHITECTURAL STUDIO)
  const tabs: { key: AdminTab; label: string; icon: React.ReactNode }[] = [
    { key: "crm", label: "CRM Воронка", icon: <KanbanSquare size={15} /> },
    { key: "chess", label: "Шахматка и Аналитика", icon: <Grid3X3 size={15} /> },
    { key: "editor", label: "Редактор планов", icon: <PenTool size={15} /> },
  ];

  return (
    <div className="app-root">
      <header className="app-header">
        <div className="brand-wrap">
          <button type="button" className="mini-btn" onClick={() => setMode("buyer")}>
            <ArrowLeft size={14} /> Витрина покупателя
          </button>
          <div className="brand-divider" />
          <div className="brand-icon"><Building size={15} /></div>
          <div>
            <span className="brand-title">ЖК «Ала-Тоо» · CRM</span>
            <span className="brand-sub">Отдел продаж и редактор планов</span>
          </div>
        </div>

        <nav className="main-tabs" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={adminTab === t.key}
              className={`main-tab ${adminTab === t.key ? "active" : ""}`}
              onClick={() => setAdminTab(t.key)}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </nav>

        <div className="header-stats mono">
          <span className="h-stat ok">{state.units.filter((u) => u.status === "available").length} своб.</span>
          <span className="h-stat warn">{state.units.filter((u) => u.status === "reserved").length} бронь</span>
          <span className="h-stat">{state.deals.length} сделок</span>
        </div>
      </header>

      <main className="app-main">
        {adminTab === "editor" && <MapEditor state={state} onStateChange={setState} notify={notify} />}
        {adminTab === "crm" && <CrmKanban state={state} onStateChange={setState} notify={notify} />}
        {adminTab === "chess" && <ChessboardAnalytics state={state} onStateChange={setState} notify={notify} />}
      </main>

      {toast && <div className="toast-pill">{toast}</div>}
    </div>
  );
};
