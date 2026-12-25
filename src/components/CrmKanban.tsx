import React, { useEffect, useState } from "react";
import { Plus, Phone, ArrowRight, Trash2, X, Search, FileDown, FileSpreadsheet } from "lucide-react";
import { api } from "../api";
import { DEAL_STAGES, formatMoney, STATUS_META, type AppState, type Deal, type DealStage } from "../types";

interface Props {
  state: AppState;
  projectId: string;
  onStateChange: (next: AppState) => void;
  notify: (msg: string) => void;
}

export const CrmKanban: React.FC<Props> = ({ state, projectId, onStateChange, notify }) => {
  const projDeals = projectId ? state.deals.filter((d) => d.project_id === projectId) : state.deals;
  const projUnits = projectId ? state.units.filter((u) => u.project_id === projectId) : state.units;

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
    const targetProjectId = unit ? unit.project_id : projectId || state.projects[0]?.id || "";
    try {
      const res = await api.createDeal({
        project_id: targetProjectId,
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

  function escapeHtml(val: unknown): string {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function printDealProposal(deal: Deal) {
    const u = deal.unit_id ? unitMap.get(deal.unit_id) : null;
    const proj = state.projects.find((p) => p.id === deal.project_id);
    const win = window.open("", "_blank", "width=820,height=900");
    if (!win) return;
    win.opener = null;
    const today = new Date().toLocaleDateString("ru-RU");
    win.document.write(`<!doctype html><html lang="ru"><head><meta charset="utf-8" />
<title>Коммерческое предложение — ${escapeHtml(proj?.name || "ЖК")}</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#14161A;margin:40px;line-height:1.5}
  .head{display:flex;justify-content:space-between;border-bottom:2px solid #14161A;padding-bottom:14px;margin-bottom:24px}
  h1{margin:0;font-size:24px} .sub{color:#6B7280;font-size:13px}
  .box{background:#F6F5F1;border:1px solid #E5E2DA;border-radius:10px;padding:16px 20px;margin-bottom:18px}
  .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:14px 0}
  .grid div{background:#fff;border:1px solid #E5E2DA;border-radius:8px;padding:10px}
  .grid span{display:block;font-size:11px;color:#6B7280} .grid strong{font-size:15px}
  .price{background:#14161A;color:#fff;padding:18px 20px;border-radius:10px;display:flex;justify-content:space-between;align-items:center}
  .price strong{font-size:24px;font-family:monospace;color:#E4C382}
</style></head><body>
  <div class="head">
    <div><div class="sub">Персональное коммерческое предложение</div><h1>${escapeHtml(proj?.name || "Жилой комплекс")}</h1></div>
    <div class="sub" style="text-align:right">Дата: ${escapeHtml(today)}<br/>Менеджер: ${escapeHtml(deal.manager)}</div>
  </div>
  <div class="box">
    <strong>Клиент:</strong> ${escapeHtml(deal.client_name)} · ${escapeHtml(deal.phone || deal.email)}<br/>
    <strong>Адрес объекта:</strong> ${escapeHtml(proj?.address || "")} · Сдача: ${escapeHtml(proj?.delivery_date || "")}
  </div>
  ${u ? `<div class="grid">
    <div><span>Квартира</span><strong>№ ${escapeHtml(u.code)}</strong></div>
    <div><span>Этаж</span><strong>${escapeHtml(u.floor)}</strong></div>
    <div><span>Комнат</span><strong>${escapeHtml(u.rooms)}</strong></div>
    <div><span>Площадь</span><strong>${escapeHtml(u.area)} м²</strong></div>
  </div>` : ""}
  <div class="price"><span>Итоговая стоимость по предложению</span><strong>${escapeHtml(formatMoney(deal.budget || u?.price || 0))}</strong></div>
  ${deal.notes ? `<div class="box" style="margin-top:18px"><strong>Детали расчёта и условия:</strong><pre style="white-space:pre-wrap;font-family:inherit;margin:8px 0 0">${escapeHtml(deal.notes)}</pre></div>` : ""}
  <script>window.onload=function(){window.print();};</script>
</body></html>`);
    win.document.close();
  }

  async function handleExportDeals() {
    try {
      await api.downloadExportCsv("deals", projectId);
      notify("Сделки экспортированы в CSV для Excel");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Ошибка экспорта");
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
          <button type="button" className="mini-btn" onClick={handleExportDeals}>
            <FileSpreadsheet size={14} /> Excel (.csv)
          </button>
          <button type="button" className="btn-accent" onClick={() => setShowNew(true)}>
            <Plus size={15} /> Новая сделка
          </button>
        </div>
      </div>

      <div className="kanban-board">
        {DEAL_STAGES.map((stage, sIdx) => {
          const items = filteredDeals.filter((d) => d.stage === stage.key);
          const total = items.reduce((sum, d) => sum + Number(d.budget || 0), 0);

          function escapeHtml(val: unknown): string {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function printDealProposal(deal: Deal) {
    const u = deal.unit_id ? unitMap.get(deal.unit_id) : null;
    const proj = state.projects.find((p) => p.id === deal.project_id);
    const win = window.open("", "_blank", "width=820,height=900");
    if (!win) return;
    win.opener = null;
    const today = new Date().toLocaleDateString("ru-RU");
    win.document.write(`<!doctype html><html lang="ru"><head><meta charset="utf-8" />
<title>Коммерческое предложение — ${escapeHtml(proj?.name || "ЖК")}</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#14161A;margin:40px;line-height:1.5}
  .head{display:flex;justify-content:space-between;border-bottom:2px solid #14161A;padding-bottom:14px;margin-bottom:24px}
  h1{margin:0;font-size:24px} .sub{color:#6B7280;font-size:13px}
  .box{background:#F6F5F1;border:1px solid #E5E2DA;border-radius:10px;padding:16px 20px;margin-bottom:18px}
  .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:14px 0}
  .grid div{background:#fff;border:1px solid #E5E2DA;border-radius:8px;padding:10px}
  .grid span{display:block;font-size:11px;color:#6B7280} .grid strong{font-size:15px}
  .price{background:#14161A;color:#fff;padding:18px 20px;border-radius:10px;display:flex;justify-content:space-between;align-items:center}
  .price strong{font-size:24px;font-family:monospace;color:#E4C382}
</style></head><body>
  <div class="head">
    <div><div class="sub">Персональное коммерческое предложение</div><h1>${escapeHtml(proj?.name || "Жилой комплекс")}</h1></div>
    <div class="sub" style="text-align:right">Дата: ${escapeHtml(today)}<br/>Менеджер: ${escapeHtml(deal.manager)}</div>
  </div>
  <div class="box">
    <strong>Клиент:</strong> ${escapeHtml(deal.client_name)} · ${escapeHtml(deal.phone || deal.email)}<br/>
    <strong>Адрес объекта:</strong> ${escapeHtml(proj?.address || "")} · Сдача: ${escapeHtml(proj?.delivery_date || "")}
  </div>
  ${u ? `<div class="grid">
    <div><span>Квартира</span><strong>№ ${escapeHtml(u.code)}</strong></div>
    <div><span>Этаж</span><strong>${escapeHtml(u.floor)}</strong></div>
    <div><span>Комнат</span><strong>${escapeHtml(u.rooms)}</strong></div>
    <div><span>Площадь</span><strong>${escapeHtml(u.area)} м²</strong></div>
  </div>` : ""}
  <div class="price"><span>Итоговая стоимость по предложению</span><strong>${escapeHtml(formatMoney(deal.budget || u?.price || 0))}</strong></div>
  ${deal.notes ? `<div class="box" style="margin-top:18px"><strong>Детали расчёта и условия:</strong><pre style="white-space:pre-wrap;font-family:inherit;margin:8px 0 0">${escapeHtml(deal.notes)}</pre></div>` : ""}
  <script>window.onload=function(){window.print();};</script>
</body></html>`);
    win.document.close();
  }

  async function handleExportDeals() {
    try {
      await api.downloadExportCsv("deals", projectId);
      notify("Сделки экспортированы в CSV для Excel");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Ошибка экспорта");
    }
  }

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

                  function escapeHtml(val: unknown): string {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function printDealProposal(deal: Deal) {
    const u = deal.unit_id ? unitMap.get(deal.unit_id) : null;
    const proj = state.projects.find((p) => p.id === deal.project_id);
    const win = window.open("", "_blank", "width=820,height=900");
    if (!win) return;
    win.opener = null;
    const today = new Date().toLocaleDateString("ru-RU");
    win.document.write(`<!doctype html><html lang="ru"><head><meta charset="utf-8" />
<title>Коммерческое предложение — ${escapeHtml(proj?.name || "ЖК")}</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#14161A;margin:40px;line-height:1.5}
  .head{display:flex;justify-content:space-between;border-bottom:2px solid #14161A;padding-bottom:14px;margin-bottom:24px}
  h1{margin:0;font-size:24px} .sub{color:#6B7280;font-size:13px}
  .box{background:#F6F5F1;border:1px solid #E5E2DA;border-radius:10px;padding:16px 20px;margin-bottom:18px}
  .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:14px 0}
  .grid div{background:#fff;border:1px solid #E5E2DA;border-radius:8px;padding:10px}
  .grid span{display:block;font-size:11px;color:#6B7280} .grid strong{font-size:15px}
  .price{background:#14161A;color:#fff;padding:18px 20px;border-radius:10px;display:flex;justify-content:space-between;align-items:center}
  .price strong{font-size:24px;font-family:monospace;color:#E4C382}
</style></head><body>
  <div class="head">
    <div><div class="sub">Персональное коммерческое предложение</div><h1>${escapeHtml(proj?.name || "Жилой комплекс")}</h1></div>
    <div class="sub" style="text-align:right">Дата: ${escapeHtml(today)}<br/>Менеджер: ${escapeHtml(deal.manager)}</div>
  </div>
  <div class="box">
    <strong>Клиент:</strong> ${escapeHtml(deal.client_name)} · ${escapeHtml(deal.phone || deal.email)}<br/>
    <strong>Адрес объекта:</strong> ${escapeHtml(proj?.address || "")} · Сдача: ${escapeHtml(proj?.delivery_date || "")}
  </div>
  ${u ? `<div class="grid">
    <div><span>Квартира</span><strong>№ ${escapeHtml(u.code)}</strong></div>
    <div><span>Этаж</span><strong>${escapeHtml(u.floor)}</strong></div>
    <div><span>Комнат</span><strong>${escapeHtml(u.rooms)}</strong></div>
    <div><span>Площадь</span><strong>${escapeHtml(u.area)} м²</strong></div>
  </div>` : ""}
  <div class="price"><span>Итоговая стоимость по предложению</span><strong>${escapeHtml(formatMoney(deal.budget || u?.price || 0))}</strong></div>
  ${deal.notes ? `<div class="box" style="margin-top:18px"><strong>Детали расчёта и условия:</strong><pre style="white-space:pre-wrap;font-family:inherit;margin:8px 0 0">${escapeHtml(deal.notes)}</pre></div>` : ""}
  <script>window.onload=function(){window.print();};</script>
</body></html>`);
    win.document.close();
  }

  async function handleExportDeals() {
    try {
      await api.downloadExportCsv("deals", projectId);
      notify("Сделки экспортированы в CSV для Excel");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Ошибка экспорта");
    }
  }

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
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: "auto" }}>
              <button type="button" className="est-pdf-btn" onClick={() => printDealProposal(activeDeal)}>
                <FileDown size={15} /> Сформировать КП (PDF)
              </button>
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
