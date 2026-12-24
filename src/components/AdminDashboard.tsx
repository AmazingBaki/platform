import React, { useState } from "react";
import { Building2, CheckCircle2, Clock, TrendingUp, ArrowUpRight, ExternalLink } from "lucide-react";
import { DEAL_STAGES, formatMoney, STATUS_META, type AppState } from "../types";

interface Props {
  state: AppState;
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onNavigate: (tab: string) => void;
}

export const AdminDashboard: React.FC<Props> = ({ state, activeProjectId, onSelectProject, onNavigate }) => {
  const [showGuide, setShowGuide] = useState(true);
  const activeProj = state.projects.find((p) => p.id === activeProjectId) || state.projects[0];
  const scopedUnits = activeProj ? state.units.filter((u) => u.project_id === activeProj.id) : state.units;
  const scopedDeals = activeProj ? state.deals.filter((d) => d.project_id === activeProj.id) : state.deals;

  const soldUnits = scopedUnits.filter((u) => u.status === "sold");
  const reservedUnits = scopedUnits.filter((u) => u.status === "reserved");
  const availUnits = scopedUnits.filter((u) => u.status === "available");

  const revenue = soldUnits.reduce((s, u) => s + u.price, 0);
  const reservedSum = reservedUnits.reduce((s, u) => s + u.price, 0);
  const availSum = availUnits.reduce((s, u) => s + u.price, 0);
  const paidDeals = scopedDeals.filter((d) => d.stage === "paid").length;
  const conv = scopedDeals.length ? Math.round((paidDeals / scopedDeals.length) * 100) : 0;

  const totalUnits = Math.max(1, scopedUnits.length);
  const soldPct = Math.round((soldUnits.length / totalUnits) * 100);
  const resPct = Math.round((reservedUnits.length / totalUnits) * 100);
  const occupiedPct = soldPct + resPct;
  const ringCirc = 2 * Math.PI * 44;

  // Floor breakdown for visual chart
  const floors = Array.from(new Set(scopedUnits.map((u) => u.floor))).sort((a, b) => a - b);

  // Conversion funnel & expiring bookings (D5 + F3)
  const totalDealsCount = Math.max(1, scopedDeals.length);
  const expiringBookings = reservedUnits
    .filter((u) => Boolean(u.reserved_until))
    .map((u) => ({
      unit: u,
      hoursLeft: Math.max(0, Math.round((new Date(u.reserved_until!).getTime() - Date.now()) / 3600000)),
    }))
    .sort((a, b) => a.hoursLeft - b.hoursLeft);

  const projMap = new Map(state.projects.map((p) => [p.id, p]));
  const unitMap = new Map(scopedUnits.map((u) => [u.id, u]));

  return (
    <div className="dash-shell">
      <div className="dash-head">
        <div>
          <h1>{activeProj ? `Главная — ${activeProj.name}` : "Главная панель продаж"}</h1>
          <p className="muted">
            Общая сводка по объектам, квартирам и заявкам · Вы вошли как{" "}
            <strong>
              {state.user.role === "admin" ? "Администратор" : state.user.role === "broker" ? "Брокер / Партнёр АН" : "Менеджер продаж"}
            </strong>
          </p>
        </div>
        <div className="dash-head-actions">
          {state.user.role === "admin" && (
            <button type="button" className="btn-accent" onClick={() => onNavigate("projects")}>
              + Добавить объект
            </button>
          )}
          <button type="button" className="mini-btn" onClick={() => onNavigate("crm")}>
            Открыть заявки
          </button>
        </div>
      </div>

      {showGuide && state.user.role === "admin" && (
        <div className="panel" style={{ marginBottom: 18 }}>
          <div className="panel-head">
            <span className="panel-title">С чего начать — 3 простых шага</span>
            <button type="button" className="mini-btn" onClick={() => setShowGuide(false)}>Скрыть подсказку</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
            <button type="button" className="mini-btn" style={{ textAlign: "left", padding: "12px 14px", height: "auto", display: "block" }} onClick={() => onNavigate("projects")}>
              <strong style={{ display: "block", marginBottom: 4 }}>1. Создайте объект (ЖК)</strong>
              <span className="muted small">Укажите название, адрес и срок сдачи дома</span>
            </button>
            <button type="button" className="mini-btn" style={{ textAlign: "left", padding: "12px 14px", height: "auto", display: "block" }} onClick={() => onNavigate("chess")}>
              <strong style={{ display: "block", marginBottom: 4 }}>2. Добавьте квартиры</strong>
              <span className="muted small">Создайте этажи списком за 1 клик и укажите цены</span>
            </button>
            <button type="button" className="mini-btn" style={{ textAlign: "left", padding: "12px 14px", height: "auto", display: "block" }} onClick={() => onNavigate("content")}>
              <strong style={{ display: "block", marginBottom: 4 }}>3. Настройте тексты и сайт</strong>
              <span className="muted small">Поменяйте заголовки, телефон и прайс сметы</span>
            </button>
          </div>
        </div>
      )}

      {/* KPI STRIP */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top"><span>Выручка (Продано)</span><CheckCircle2 size={16} color="#22C55E" /></div>
          <strong className="mono">{formatMoney(revenue)}</strong>
          <small>{soldUnits.length} квартир закрыто ({soldPct}%)</small>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>В брони</span><Clock size={16} color="#D4A853" /></div>
          <strong className="mono">{formatMoney(reservedSum)}</strong>
          <small>{reservedUnits.length} квартир в резерве</small>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>Свободный остаток</span><Building2 size={16} color="#F5F5F7" /></div>
          <strong className="mono">{formatMoney(availSum)}</strong>
          <small>{availUnits.length} квартир в продаже</small>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>Конверсия CRM</span><TrendingUp size={16} color="#9CA3AF" /></div>
          <strong className="mono">{conv}%</strong>
          <small>{scopedDeals.length} лидов по объекту</small>
        </div>
      </div>

      {/* VISUAL ANALYTICS ROW: FLOOR CHART + OCCUPANCY RING */}
      <div className="dash-charts-row">
        <div className="panel dash-card">
          <div className="panel-head">
            <span className="panel-title">Продажи по этажам</span>
            <div className="chart-legend">
              <span><i style={{ background: "#22C55E" }} /> Продано</span>
              <span><i style={{ background: "#D4A853" }} /> Бронь</span>
              <span><i style={{ background: "rgba(255,255,255,0.16)" }} /> Свободно</span>
            </div>
          </div>

          <div className="floor-bars-chart">
            {floors.map((fl) => {
              const flUnits = scopedUnits.filter((u) => u.floor === fl);
              const nSold = flUnits.filter((u) => u.status === "sold").length;
              const nRes = flUnits.filter((u) => u.status === "reserved").length;
              const nAvail = flUnits.filter((u) => u.status === "available").length;
              const tot = Math.max(1, flUnits.length);
              return (
                <div key={fl} className="fbc-col">
                  <div className="fbc-stack">
                    <div className="fbc-seg" style={{ height: `${(nAvail / tot) * 100}%`, background: "rgba(255,255,255,0.12)" }} title={`Свободно: ${nAvail}`} />
                    <div className="fbc-seg" style={{ height: `${(nRes / tot) * 100}%`, background: "#D4A853" }} title={`Бронь: ${nRes}`} />
                    <div className="fbc-seg" style={{ height: `${(nSold / tot) * 100}%`, background: "#22C55E" }} title={`Продано: ${nSold}`} />
                  </div>
                  <span className="mono fbc-lbl">{fl} эт.</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="panel dash-card ring-card">
          <div className="panel-head"><span className="panel-title">Реализация фонда</span></div>
          <div className="ring-wrap">
            <svg viewBox="0 0 110 110" width="134" height="134">
              <circle cx="55" cy="55" r="44" fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="11" />
              <circle
                cx="55"
                cy="55"
                r="44"
                fill="none"
                stroke="#D4A853"
                strokeWidth="11"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringCirc * (1 - occupiedPct / 100)}
                transform="rotate(-90 55 55)"
              />
              <circle
                cx="55"
                cy="55"
                r="44"
                fill="none"
                stroke="#22C55E"
                strokeWidth="11"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringCirc * (1 - soldPct / 100)}
                transform="rotate(-90 55 55)"
              />
              <text x="55" y="54" textAnchor="middle" fill="#F5F5F7" fontSize="20" fontWeight="700" fontFamily="monospace">
                {occupiedPct}%
              </text>
              <text x="55" y="70" textAnchor="middle" fill="#9CA3AF" fontSize="9.5">
                продано/бронь
              </text>
            </svg>

            <div className="ring-stats">
              <div><span>Продано</span><strong className="mono">{soldUnits.length} кв.</strong></div>
              <div><span>В брони</span><strong className="mono">{reservedUnits.length} кв.</strong></div>
              <div><span>Свободно</span><strong className="mono">{availUnits.length} кв.</strong></div>
            </div>
          </div>
        </div>
      </div>

      {/* CONVERSION FUNNEL & EXPIRING BOOKINGS (D5 + F3) */}
      <div className="dash-charts-row" style={{ marginBottom: 18 }}>
        <div className="panel dash-card">
          <div className="panel-head">
            <span className="panel-title">Воронка конверсии по этапам</span>
            <span className="mono small muted">Темп реализации: {occupiedPct}%</span>
          </div>
          <div className="funnel-bars">
            {DEAL_STAGES.map((st) => {
              const cnt = scopedDeals.filter((d) => d.stage === st.key).length;
              const pct = Math.round((cnt / totalDealsCount) * 100);
              return (
                <div key={st.key} className="funnel-row">
                  <div className="funnel-lbl">
                    <span>{st.label}</span>
                    <strong className="mono">{cnt} ({pct}%)</strong>
                  </div>
                  <div className="funnel-track">
                    <div className="funnel-fill" style={{ width: `${Math.max(4, pct)}%`, background: st.color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="panel dash-card">
          <div className="panel-head">
            <span className="panel-title">Брони (истекают через 48ч)</span>
            <span className="mono small muted">{expiringBookings.length} актив.</span>
          </div>
          {expiringBookings.length === 0 ? (
            <p className="muted small">Активных временных броней сейчас нет.</p>
          ) : (
            <div className="dash-table">
              {expiringBookings.slice(0, 5).map(({ unit, hoursLeft }) => (
                <div key={unit.id} className="dash-row">
                  <div>
                    <strong>Кв. {unit.code}</strong>
                    <div className="small muted">{unit.floor} эт. · {unit.area} м²</div>
                  </div>
                  <span className="mono" style={{ color: hoursLeft <= 12 ? "#F87171" : "#D4A853", fontWeight: 600 }}>
                    осталось {hoursLeft} ч
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="dash-grid">
        <div className="panel dash-card">
          <div className="panel-head">
            <span className="panel-title">Последние заявки с сайта</span>
            <button type="button" className="mini-btn" onClick={() => onNavigate("crm")}>Все заявки</button>
          </div>
          <div className="dash-table">
            {scopedDeals.slice(0, 6).map((d) => {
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
                    <div className="muted small">{p.address} · {p.delivery_date}</div>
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
