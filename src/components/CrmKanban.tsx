import React, { useEffect, useState } from "react";
import { Plus, Phone, ArrowRight, Trash2, X, Search } from "lucide-react";
import { api } from "../api";
import { DEAL_STAGES, formatMoney, STATUS_META, type AppState, type Deal, type DealStage } from "../types";

interface Props {
  state: AppState;
  projectId: string;
  onStateChange: (next: AppState) => void;
  notify: (msg: string) => void;
}

export const CrmKanban: React.FC<Props> = ({ state, projectId, onStateChange, notify }) => {
  const projDeals = state.deals.filter((d) => d.project_id === projectId);
  const projUnits = state.units.filter((u) => u.project_id === projectId);

  const [dragId, setDragId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [activeDeal, setActiveDeal] = useState<Deal | null>(null);

  // New deal modal
  const [showNew, setShowNew] = useState(false);
  const [clientName, setClientName] = useState("");
  const [phone, setPhone] = useState("");
  const [unitId, setUnitId] = useState("");
  const [source, setSource] = useState("Telegram");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    setActiveDeal(null);
    setDragId(null);
    setQuery("");
    setSourceFilter("all");
    setShowNew(false);
    setUnitId("");
  }, [projectId]);

  const unitMap = new Map(projUnits.map((u) => [u.id, u]));

  const filteredDeals = projDeals.filter((d) => {
    if (sourceFilter !== "all" && d.source !== sourceFilter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      const unitCode = d.unit_id ? unitMap.get(d.unit_id)?.code.toLowerCase() || "" : "";
      if (!d.client_name.toLowerCase().includes(q) && !d.phone.toLowerCase().includes(q) && !unitCode.includes(q)) {
        return false;
      }
    }
    return true;
  });

  async function moveDeal(deal: Deal, stage: DealStage) {
    if (deal.stage === stage) return;
    try {
      const res = await api.updateDeal(deal.id, { stage });
      onStateChange(res);
      const label = DEAL_STAGES.find((s) => s.key === stage)?.label || stage;
      notify(`Сделка «${deal.client_name}» → ${label}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось переместить сделку");
    }
  }

  async function saveDrawer(e: React.FormEvent) {
    e.preventDefault();
    if (!activeDeal) return;
    try {
      const res = await api.updateDeal(activeDeal.id, {
        client_name: activeDeal.client_name,
        phone: activeDeal.phone,
        budget: activeDeal.budget,
        manager: activeDeal.manager,
        stage: activeDeal.stage,
        notes: activeDeal.notes,
      });
      onStateChange(res);
      setActiveDeal(null);
      notify("Карточка сделки обновлена");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось обновить сделку");
    }
  }

  async function removeDeal(deal: Deal) {
    try {
      const res = await api.deleteDeal(deal.id);
      onStateChange(res);
      if (activeDeal?.id === deal.id) setActiveDeal(null);
      notify("Сделка удалена");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось удалить сделку");
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!clientName.trim()) return;
    const unit = unitId ? unitMap.get(unitId) : null;
    try {
      const res = await api.createDeal({
        project_id: projectId,
        client_name: clientName.trim(),
        phone: phone.trim(),
        unit_id: unitId || null,
        budget: unit ? unit.price : 75000,
        source,
        notes: notes.trim(),
        stage: "new",
      });
      onStateChange(res);
      setShowNew(false);
      setClientName("");
      setPhone("");
      setUnitId("");
      setNotes("");
      notify("Новая сделка добавлена в воронку");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось создать сделку");
    }
  }

  return (
    <div className="crm-shell">
      <div className="crm-header">
        <div>
          <h2>Воронка продаж (CRM)</h2>
          <p className="muted">
            Кликните по сделке для редактирования или перетащите между этапами — статус квартиры обновится на всех планах.
          </p>
        </div>

        <div className="crm-toolbar">
          <div className="crm-search">
            <Search size={14} />
            <input
              placeholder="Поиск клиента, телефона, кв..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select className="crm-src-select" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
            <option value="all">Все источники</option>
            <option value="Виджет на сайте">Виджет на сайте</option>
            <option value="Встроенный виджет">Встроенный виджет</option>
            <option value="Instagram">Instagram</option>
            <option value="Telegram">Telegram</option>
            <option value="Звонок">Звонок</option>
          </select>
          <button type="button" className="btn-accent" onClick={() => setShowNew(true)}>
            <Plus size={15} /> Новая сделка
          </button>
        </div>
      </div>

      <div className="kanban-board">
        {DEAL_STAGES.map((stage, sIdx) => {
          const items = filteredDeals.filter((d) => d.stage === stage.key);
          const total = items.reduce((sum, d) => sum + Number(d.budget || 0), 0);

          return (
            <div
              key={stage.key}
              className="kanban-col"
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (!dragId) return;
                const d = projDeals.find((x) => x.id === dragId);
                if (d) moveDeal(d, stage.key);
                setDragId(null);
              }}
            >
              <div className="kanban-col-head" style={{ borderTopColor: stage.color }}>
                <div className="k-head-top">
                  <strong>{stage.label}</strong>
                  <span className="k-count mono">{items.length}</span>
                </div>
                <span className="k-sum mono">{formatMoney(total)}</span>
              </div>

              <div className="kanban-cards">
                {items.map((d) => {
                  const unit = d.unit_id ? unitMap.get(d.unit_id) : null;
                  const nextStage = DEAL_STAGES[sIdx + 1];

                  return (
                    <div
                      key={d.id}
                      className="deal-card"
                      draggable
                      onDragStart={() => setDragId(d.id)}
                      onClick={() => setActiveDeal({ ...d })}
                    >
                      <div className="deal-top">
                        <strong>{d.client_name}</strong>
                        <button
                          type="button"
                          className="icon-ghost danger"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeDeal(d);
                          }}
                          title="Удалить"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>

                      {d.phone && (
                        <div className="deal-meta mono">
                          <Phone size={11} /> {d.phone}
                        </div>
                      )}

                      {unit && (
                        <div className="deal-unit-pill">
                          <span>Кв. {unit.code} · {unit.rooms}К · {unit.area} м²</span>
                          <span style={{ color: STATUS_META[unit.status].color }}>●</span>
                        </div>
                      )}

                      {d.notes && <p className="deal-notes">{d.notes}</p>}

                      <div className="deal-foot">
                        <span className="mono deal-budget">{formatMoney(d.budget)}</span>
                        <span className="deal-source">{d.source}</span>
                      </div>

                      {nextStage && (
                        <button
                          type="button"
                          className="deal-advance-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveDeal(d, nextStage.key);
                          }}
                        >
                          В «{nextStage.label}» <ArrowRight size={12} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* DEAL DETAIL SLIDE-OVER DRAWER */}
      {activeDeal && (
        <div className="drawer-bg" onClick={() => setActiveDeal(null)}>
          <form className="drawer-panel" onClick={(e) => e.stopPropagation()} onSubmit={saveDrawer}>
            <div className="modal-head">
              <h3>Карточка сделки</h3>
              <button type="button" className="icon-ghost" onClick={() => setActiveDeal(null)}>
                <X size={17} />
              </button>
            </div>
            <label className="field">
              <span>Клиент</span>
              <input
                value={activeDeal.client_name}
                onChange={(e) => setActiveDeal({ ...activeDeal, client_name: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Телефон</span>
              <input
                value={activeDeal.phone}
                onChange={(e) => setActiveDeal({ ...activeDeal, phone: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Этап воронки</span>
              <select
                value={activeDeal.stage}
                onChange={(e) => setActiveDeal({ ...activeDeal, stage: e.target.value as DealStage })}
              >
                {DEAL_STAGES.map((st) => (
                  <option key={st.key} value={st.key}>{st.label}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Бюджет ($)</span>
              <input
                type="number"
                value={activeDeal.budget}
                onChange={(e) => setActiveDeal({ ...activeDeal, budget: Number(e.target.value) })}
              />
            </label>
            <label className="field">
              <span>Ответственный менеджер</span>
              <input
                value={activeDeal.manager}
                onChange={(e) => setActiveDeal({ ...activeDeal, manager: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Заметки по клиенту</span>
              <textarea
                rows={4}
                value={activeDeal.notes}
                onChange={(e) => setActiveDeal({ ...activeDeal, notes: e.target.value })}
              />
            </label>
            <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
              <button type="submit" className="btn-accent full">Сохранить изменения</button>
            </div>
          </form>
        </div>
      )}

      {/* NEW DEAL MODAL */}
      {showNew && (
        <div className="modal-backdrop" onClick={() => setShowNew(false)}>
          <form className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleCreate}>
            <div className="modal-head">
              <h3>Новая сделка</h3>
              <button type="button" className="icon-ghost" onClick={() => setShowNew(false)}>
                <X size={16} />
              </button>
            </div>
            <label className="field">
              <span>Имя клиента *</span>
              <input required value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Например, Азамат Алиев" />
            </label>
            <label className="field">
              <span>Телефон</span>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+996 555 ..." />
            </label>
            <label className="field">
              <span>Квартира</span>
              <select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                <option value="">— Без привязки —</option>
                {projUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code} · {u.rooms}К · {u.area} м² · {formatMoney(u.price)} ({STATUS_META[u.status].label})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Источник</span>
              <select value={source} onChange={(e) => setSource(e.target.value)}>
                <option>Telegram</option>
                <option>Instagram</option>
                <option>Виджет на сайте</option>
                <option>Звонок</option>
              </select>
            </label>
            <label className="field">
              <span>Комментарий</span>
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
            <button type="submit" className="btn-accent full">Создать сделку</button>
          </form>
        </div>
      )}
    </div>
  );
};
