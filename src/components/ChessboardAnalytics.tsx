import React, { useState } from "react";
import { Plus, TrendingUp, Building2, CheckCircle2, Clock, FileSpreadsheet, SlidersHorizontal, Layers } from "lucide-react";
import { api } from "../api";
import { DEAL_STAGES, formatMoney, STATUS_META, type AppState, type Unit, type UnitStatus } from "../types";

interface Props {
  state: AppState;
  projectId: string;
  onStateChange: (next: AppState) => void;
  notify: (msg: string) => void;
}

export const ChessboardAnalytics: React.FC<Props> = ({ state, projectId, onStateChange, notify }) => {
  const projUnitsAll = state.units.filter((u) => u.project_id === projectId);
  const buildings = Array.from(new Set(projUnitsAll.map((u) => u.building).filter(Boolean)));
  const [buildingFilter, setBuildingFilter] = useState<string>("all");
  const projUnits = buildingFilter === "all" ? projUnitsAll : projUnitsAll.filter((u) => u.building === buildingFilter);
  const projDeals = state.deals.filter((d) => d.project_id === projectId);
  const activeProj = state.projects.find((p) => p.id === projectId);
  const isAdmin = state.user.role === "admin";
  const [selectedUnit, setSelectedUnit] = useState<Unit | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showReprice, setShowReprice] = useState(false);
  const [showGen, setShowGen] = useState(false);
  const [genBuilding, setGenBuilding] = useState("Блок Б");
  const [genFrom, setGenFrom] = useState(2);
  const [genTo, setGenTo] = useState(9);
  const [genPerFloor, setGenPerFloor] = useState(4);
  const [genPpm, setGenPpm] = useState(1320);
  const [rpRooms, setRpRooms] = useState(0);
  const [rpMinFloor, setRpMinFloor] = useState(2);
  const [rpMaxFloor, setRpMaxFloor] = useState(6);
  const [rpPercent, setRpPercent] = useState(5);
  const [newCode, setNewCode] = useState("A-401");
  const [newFloor, setNewFloor] = useState(4);
  const [newRooms, setNewRooms] = useState(2);
  const [newArea, setNewArea] = useState(66);
  const [newPpm, setNewPpm] = useState(1380);

  // Analytics calculations
  const soldUnits = projUnits.filter((u) => u.status === "sold");
  const reservedUnits = projUnits.filter((u) => u.status === "reserved");
  const availUnits = projUnits.filter((u) => u.status === "available");

  const soldRevenue = soldUnits.reduce((s, u) => s + u.price, 0);
  const reservedValue = reservedUnits.reduce((s, u) => s + u.price, 0);
  const availValue = availUnits.reduce((s, u) => s + u.price, 0);
  const soldArea = soldUnits.reduce((s, u) => s + u.area, 0);
  const totalArea = projUnits.reduce((s, u) => s + u.area, 0);
  const convRate = projDeals.length ? Math.round((projDeals.filter((d) => d.stage === "paid").length / projDeals.length) * 100) : 0;

  // Group units by floor descending (like real estate chessboard)
  const floors = Array.from(new Set(projUnits.map((u) => u.floor))).sort((a, b) => b - a);

  async function handleGenerateFloors(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await api.generateFloors({
        project_id: projectId,
        building: genBuilding.trim() || "Блок Б",
        from_floor: genFrom,
        to_floor: genTo,
        units_per_floor: genPerFloor,
        base_price_per_m2: genPpm,
      });
      onStateChange(res);
      setShowGen(false);
      setBuildingFilter("all");
      notify(`Сгенерировано ${res.created_count} квартир (${genBuilding}, этажи ${genFrom}–${genTo})`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Ошибка генерации");
    }
  }

  async function handleReprice(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await api.repriceUnits({
        project_id: projectId,
        rooms: rpRooms,
        min_floor: rpMinFloor,
        max_floor: rpMaxFloor,
        percent: rpPercent,
      });
      onStateChange(res);
      setShowReprice(false);
      notify(`Переоценка выполнена: обновлено ${res.updated_count} свободных кв. (${rpPercent > 0 ? "+" : ""}${rpPercent}%)`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Ошибка переоценки");
    }
  }

  async function handleExportExcel() {
    try {
      await api.downloadExportCsv("chessboard", projectId);
      notify("Шахматка экспортирована в CSV для Excel");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Ошибка экспорта");
    }
  }

  async function setUnitStatus(unit: Unit, status: UnitStatus) {
    try {
      const res = await api.updateUnit(unit.id, { status });
      onStateChange(res);
      setSelectedUnit(res.units.find((x) => x.id === unit.id) || null);
      notify(`Квартира ${unit.code} → ${STATUS_META[status].label}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось обновить статус");
    }
  }

  async function handleAddUnit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await api.createUnit({
        project_id: projectId,
        code: newCode.trim(),
        floor: newFloor,
        rooms: newRooms,
        area: newArea,
        price_per_m2: newPpm,
        status: "available",
      });
      onStateChange(res);
      setShowAdd(false);
      notify(`Квартира ${newCode} добавлена в шахматку`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось добавить квартиру");
    }
  }

  return (
    <div className="analytics-shell">
      {/* KPI CARDS */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top"><span>Выручка (Продано)</span><CheckCircle2 size={16} color="#22C55E" /></div>
          <strong className="mono">{formatMoney(soldRevenue)}</strong>
          <small>{soldUnits.length} кв. · {soldArea.toFixed(1)} из {totalArea.toFixed(1)} м²</small>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>В брони</span><Clock size={16} color="#D4A853" /></div>
          <strong className="mono">{formatMoney(reservedValue)}</strong>
          <small>{reservedUnits.length} кв. ожидают договор</small>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>Свободный остаток</span><Building2 size={16} color="#F5F5F7" /></div>
          <strong className="mono">{formatMoney(availValue)}</strong>
          <small>{availUnits.length} кв. доступно к продаже</small>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>Конверсия CRM</span><TrendingUp size={16} color="#9CA3AF" /></div>
          <strong className="mono">{convRate}%</strong>
          <small>{state.deals.length} активных и закрытых сделок</small>
        </div>
      </div>

      {/* CHESSBOARD + QUICK EDITOR */}
      <div className="chess-layout">
        <div className="panel chess-main">
          <div className="panel-head">
            <div>
              <span className="panel-title">Шахматка · {activeProj?.name}</span>
              <p className="muted small">Кликните по квартире, чтобы мгновенно изменить её статус на всех интерактивных планах.</p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="mini-btn" onClick={handleExportExcel}>
                <FileSpreadsheet size={14} /> Скачать Excel
              </button>
              {isAdmin && (
                <>
                  <button type="button" className="mini-btn" onClick={() => setShowGen(!showGen)}>
                    <Layers size={14} /> Добавить этажи списком
                  </button>
                  <button type="button" className="mini-btn" onClick={() => setShowReprice(!showReprice)}>
                    <SlidersHorizontal size={14} /> Изменить цены (%)
                  </button>
                  <button type="button" className="btn-accent sm" onClick={() => setShowAdd(!showAdd)}>
                    <Plus size={14} /> + 1 квартира
                  </button>
                </>
              )}
            </div>
          </div>

          {buildings.length > 1 && (
            <div className="chess-building-tabs">
              <button
                type="button"
                className={`mini-btn ${buildingFilter === "all" ? "active-tab" : ""}`}
                onClick={() => setBuildingFilter("all")}
              >
                Все корпуса ({projUnitsAll.length})
              </button>
              {buildings.map((b) => (
                <button
                  key={b}
                  type="button"
                  className={`mini-btn ${buildingFilter === b ? "active-tab" : ""}`}
                  onClick={() => setBuildingFilter(b)}
                >
                  {b} ({projUnitsAll.filter((u) => u.building === b).length})
                </button>
              ))}
            </div>
          )}

          {showGen && isAdmin && (
            <form className="inline-add-form" onSubmit={handleGenerateFloors}>
              <input value={genBuilding} onChange={(e) => setGenBuilding(e.target.value)} placeholder="Корпус (Блок Б)" required />
              <input type="number" min={1} max={35} value={genFrom} onChange={(e) => setGenFrom(Number(e.target.value))} placeholder="От этажа" required />
              <input type="number" min={1} max={35} value={genTo} onChange={(e) => setGenTo(Number(e.target.value))} placeholder="До этажа" required />
              <input type="number" min={1} max={6} value={genPerFloor} onChange={(e) => setGenPerFloor(Number(e.target.value))} placeholder="Кв/этаж" required />
              <input type="number" min={400} value={genPpm} onChange={(e) => setGenPpm(Number(e.target.value))} placeholder="$/м²" required />
              <button type="submit" className="btn-accent sm">Создать</button>
            </form>
          )}

          {showReprice && isAdmin && (
            <form className="inline-add-form" onSubmit={handleReprice}>
              <select value={rpRooms} onChange={(e) => setRpRooms(Number(e.target.value))}>
                <option value={0}>Все комнатности</option>
                <option value={1}>1-комнатные</option>
                <option value={2}>2-комнатные</option>
                <option value={3}>3-комнатные</option>
              </select>
              <input type="number" value={rpMinFloor} onChange={(e) => setRpMinFloor(Number(e.target.value))} placeholder="От этажа" />
              <input type="number" value={rpMaxFloor} onChange={(e) => setRpMaxFloor(Number(e.target.value))} placeholder="До этажа" />
              <input type="number" step="0.5" value={rpPercent} onChange={(e) => setRpPercent(Number(e.target.value))} placeholder="% (напр. 5 или -3)" />
              <button type="submit" className="btn-accent sm">Применить %</button>
            </form>
          )}

          {showAdd && (
            <form className="inline-add-form" onSubmit={handleAddUnit}>
              <input value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder="Код (A-401)" required />
              <input type="number" value={newFloor} onChange={(e) => setNewFloor(Number(e.target.value))} placeholder="Этаж" required />
              <input type="number" value={newRooms} onChange={(e) => setNewRooms(Number(e.target.value))} placeholder="Комнат" required />
              <input type="number" step="0.1" value={newArea} onChange={(e) => setNewArea(Number(e.target.value))} placeholder="м²" required />
              <input type="number" value={newPpm} onChange={(e) => setNewPpm(Number(e.target.value))} placeholder="$/м²" required />
              <button type="submit" className="btn-accent sm">Сохранить</button>
            </form>
          )}

          <div className="chess-rows">
            {floors.map((fl) => (
              <div key={fl} className="chess-floor-row">
                <div className="chess-floor-label mono">{fl} этаж</div>
                <div className="chess-cells">
                  {projUnits
                    .filter((u) => u.floor === fl)
                    .map((u) => {
                      const st = STATUS_META[u.status];
                      const active = selectedUnit?.id === u.id;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          className={`chess-cell ${active ? "active" : ""}`}
                          style={{ borderColor: active ? "#FFF" : st.color, background: st.bg }}
                          onClick={() => setSelectedUnit(u)}
                        >
                          <div className="cc-top">
                            <strong>{u.code}</strong>
                            <span className="mono">{u.rooms}К</span>
                          </div>
                          <div className="cc-area mono">{u.area} м²</div>
                          <div className="cc-price mono">{formatMoney(u.price)}</div>
                        </button>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* SIDEBAR: PIPELINE BREAKDOWN + UNIT STATUS SWITCHER */}
        <aside className="panel chess-side">
          {selectedUnit ? (
            <div className="unit-quick-edit">
              <span className="panel-title">Управление квартирой</span>
              <h3>{selectedUnit.code} · {selectedUnit.rooms}К · {selectedUnit.area} м²</h3>
              <p className="mono" style={{ fontSize: 18, margin: "4px 0 12px" }}>{formatMoney(selectedUnit.price)}</p>
              <div className="status-switcher">
                {(["available", "reserved", "sold"] as UnitStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`st-btn ${selectedUnit.status === st ? "active" : ""}`}
                    style={{ borderColor: selectedUnit.status === st ? STATUS_META[st].color : undefined }}
                    onClick={() => setUnitStatus(selectedUnit, st)}
                  >
                    <span className="item-dot" style={{ background: STATUS_META[st].color }} />
                    {STATUS_META[st].label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="muted small" style={{ marginBottom: 18 }}>
              Выберите любую ячейку в шахматке слева для быстрого изменения статуса.
            </div>
          )}

          <div className="funnel-box">
            <span className="panel-title">Сделки по этапам</span>
            <div className="funnel-bars">
              {DEAL_STAGES.map((st) => {
                const cnt = projDeals.filter((d) => d.stage === st.key).length;
                const pct = projDeals.length ? Math.round((cnt / projDeals.length) * 100) : 0;
                return (
                  <div key={st.key} className="funnel-row">
                    <div className="funnel-meta">
                      <span>{st.label}</span>
                      <span className="mono">{cnt}</span>
                    </div>
                    <div className="funnel-track">
                      <div className="funnel-fill" style={{ width: `${cnt === 0 ? 0 : Math.max(8, pct)}%`, background: st.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
