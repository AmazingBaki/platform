import React, { useState } from "react";
import { Plus, Phone, ArrowRight, Trash2, X } from "lucide-react";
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
  const [showNew, setShowNew] = useState(false);
  const [clientName, setClientName] = useState("");
  const [phone, setPhone] = useState("");
  const [unitId, setUnitId] = useState("");
  const [source, setSource] = useState("Telegram");
  const [notes, setNotes] = useState("");

  const unitMap = new Map(projUnits.map((u) => [u.id, u]));

  async function moveDeal(deal: Deal, stage: DealStage) {
    if (deal.stage === stage) return;
    const res = await api.updateDeal(deal.id, { stage });
    onStateChange(res);
    const label = DEAL_STAGES.find((s) => s.key === stage)?.label || stage;
    notify(`Сделка «${deal.client_name}» → ${label}`);
  }

  async function removeDeal(deal: Deal) {
    const res = await api.deleteDeal(deal.id);
    onStateChange(res);
    notify("Сделка удалена");
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!clientName.trim()) return;
    const unit = unitId ? unitMap.get(unitId) : null;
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
  }

  return (
    <div className="crm-shell">
      <div className="crm-header">
        <div>
          <h2>Воронка продаж (CRM)</h2>
          <p className="muted">
            Перетаскивайте сделки между этапами — перевод в «Бронь» или «Оплачено» автоматически обновляет статус квартиры на всех планах.
          </p>
        </div>
        <button type="button" className="btn-accent" onClick={() => setShowNew(true)}>
          <Plus size={15} /> Новая сделка
        </button>
      </div>

      <div className="kanban-board">
        {DEAL_STAGES.map((stage, sIdx) => {
          const items = projDeals.filter((d) => d.stage === stage.key);
          const total = items.reduce((sum, d) => sum + Number(d.budget || 0), 0);

          return (
            <div
              key={stage.key}
              className="kanban-col"
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (!dragId) return;
                const d = state.deals.find((x) => x.id === dragId);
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
                    >
                      <div className="deal-top">
                        <strong>{d.client_name}</strong>
                        <button type="button" className="icon-ghost danger" onClick={() => removeDeal(d)} title="Удалить">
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
                          onClick={() => moveDeal(d, nextStage.key)}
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
                <option>Витрина ЖК</option>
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
