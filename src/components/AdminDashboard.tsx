import React from "react";
import { Building2, CheckCircle2, Clock, TrendingUp, ArrowUpRight, ExternalLink } from "lucide-react";
import { DEAL_STAGES, formatMoney, STATUS_META, type AppState } from "../types";

interface Props {
  state: AppState;
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onNavigate: (tab: string) => void;
}

export const AdminDashboard: React.FC<Props> = ({ state, onSelectProject, onNavigate }) => {
  const soldUnits = state.units.filter((u) => u.status === "sold");
  const reservedUnits = state.units.filter((u) => u.status === "reserved");
  const availUnits = state.units.filter((u) => u.status === "available");

  const revenue = soldUnits.reduce((s, u) => s + u.price, 0);
  const reservedSum = reservedUnits.reduce((s, u) => s + u.price, 0);
  const availSum = availUnits.reduce((s, u) => s + u.price, 0);
  const paidDeals = state.deals.filter((d) => d.stage === "paid").length;
  const conv = state.deals.length ? Math.round((paidDeals / state.deals.length) * 100) : 0;

  const projMap = new Map(state.projects.map((p) => [p.id, p]));
  const unitMap = new Map(state.units.map((u) => [u.id, u]));

  return (
    <div className="dash-shell">
      <div className="dash-head">
        <div>
          <h1>Дашборд продаж</h1>
          <p className="muted">
            Сводка по всем ЖК, встроенным виджетам и активным сделкам · Роль:{" "}
            <strong>{state.user.role === "admin" ? "Администратор" : "Менеджер продаж"}</strong>
          </p>
        </div>
        <div className="dash-head-actions">
          {state.user.role === "admin" && (
            <button type="button" className="btn-accent" onClick={() => onNavigate("projects")}>
              Управление ЖК и Embed
            </button>
          )}
          <button type="button" className="mini-btn" onClick={() => onNavigate("crm")}>
            Открыть воронку →
          </button>
        </div>
      </div>

      {/* KPI STRIP */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top"><span>Выручка (Продано)</span><CheckCircle2 size={16} color="#1E7E5A" /></div>
          <strong className="mono">{formatMoney(revenue)}</strong>
          <small>{soldUnits.length} квартир закрыто</small>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>В брони</span><Clock size={16} color="#C48824" /></div>
          <strong className="mono">{formatMoney(reservedSum)}</strong>
          <small>{reservedUnits.length} квартир в резерве</small>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>Свободный остаток</span><Building2 size={16} color="#3B82F6" /></div>
          <strong className="mono">{formatMoney(availSum)}</strong>
          <small>{availUnits.length} квартир в продаже</small>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>Конверсия сделок</span><TrendingUp size={16} color="#8B5CF6" /></div>
          <strong className="mono">{conv}%</strong>
          <small>{state.deals.length} лидов в базе</small>
        </div>
      </div>

      <div className="dash-grid">
        {/* LEFT: RECENT LEADS FROM EMBEDDED WIDGETS */}
        <div className="panel dash-card">
          <div className="panel-head">
            <span className="panel-title">Последние заявки из виджетов и CRM</span>
            <button type="button" className="mini-btn" onClick={() => onNavigate("crm")}>Все сделки</button>
          </div>
          <div className="dash-table">
            {state.deals.slice(0, 6).map((d) => {
              const proj = projMap.get(d.project_id);
              const unit = d.unit_id ? unitMap.get(d.unit_id) : null;
              const stageMeta = DEAL_STAGES.find((s) => s.key === d.stage);
              return (
                <div key={d.id} className="dash-row">
                  <div>
                    <strong>{d.client_name}</strong>
                    <div className="muted small">{d.phone} · {d.source}</div>
                  </div>
                  <div className="mono small">
                    {proj?.name} {unit ? `· Кв. ${unit.code}` : ""}
                  </div>
                  <span className="stage-pill" style={{ color: stageMeta?.color, borderColor: stageMeta?.color }}>
                    {stageMeta?.label}
                  </span>
                  <strong className="mono">{formatMoney(d.budget)}</strong>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT: PROJECTS OVERVIEW */}
        <div className="panel dash-card">
          <div className="panel-head">
            <span className="panel-title">Активные ЖК ({state.projects.length})</span>
            {state.user.role === "admin" && (
              <button type="button" className="mini-btn" onClick={() => onNavigate("projects")}>+ Создать</button>
            )}
          </div>
          <div className="proj-mini-list">
            {state.projects.map((p) => {
              const pUnits = state.units.filter((u) => u.project_id === p.id);
              const free = pUnits.filter((u) => u.status === "available").length;
              return (
                <div key={p.id} className="proj-mini-item">
                  <div>
                    <strong>{p.name}</strong>
                    <div className="muted small">{p.address} · Сдача {p.delivery_date}</div>
                    <div className="mono small" style={{ color: STATUS_META.available.color }}>
                      Свободно: {free} из {pUnits.length}
                    </div>
                  </div>
                  <div className="proj-mini-btns">
                    <a href={`/?embed=${p.slug}`} target="_blank" rel="noopener noreferrer" className="mini-btn" title="Открыть виджет">
                      <ExternalLink size={13} />
                    </a>
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() => {
                        onSelectProject(p.id);
                        onNavigate(state.user.role === "admin" ? "editor" : "chess");
                      }}
                    >
                      Открыть <ArrowUpRight size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
