import React, { useState } from "react";
import { ArrowUpRight, Check, Columns3, Heart, Share2, Sun, Trash2, X } from "lucide-react";
import { formatMoney, STATUS_META, type Project, type Unit } from "../types";

interface Props {
  project: Project;
  units: Unit[];
  shortlistIds: string[];
  onToggleUnit: (id: string) => void;
  onClear: () => void;
  onSelectForEstimate: (unit: Unit) => void;
  notify: (msg: string) => void;
  initialOpen?: boolean;
}

export const CompareDrawer: React.FC<Props> = ({
  project,
  units,
  shortlistIds,
  onToggleUnit,
  onClear,
  onSelectForEstimate,
  notify,
  initialOpen = false,
}) => {
  const [open, setOpen] = useState(initialOpen);
  const [copied, setCopied] = useState(false);

  const selected = shortlistIds
    .map((id) => units.find((u) => u.id === id))
    .filter((u): u is Unit => Boolean(u))
    .slice(0, 3);

  if (selected.length === 0) return null;

  const minPpm = Math.min(...selected.map((u) => u.price_per_m2));
  const maxArea = Math.max(...selected.map((u) => u.area));
  const minPrice = Math.min(...selected.map((u) => u.price));

  async function handleShare() {
    const url = new URL(window.location.href);
    url.searchParams.set("shortlist", selected.map((u) => u.id).join(","));
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
      notify("Ссылка на подборку скопирована — отправьте её семье или партнёру");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      notify("Не удалось скопировать ссылку");
    }
  }

  return (
    <>
      <div className="shortlist-dock" role="region" aria-label="Избранное и сравнение квартир">
        <div className="sd-left">
          <span className="sd-badge">
            <Heart size={14} fill="currentColor" /> {selected.length} / 3
          </span>
          <div className="sd-pills">
            {selected.map((u) => (
              <span key={u.id} className="sd-unit-chip mono">
                Кв. {u.code} ({u.area} м²)
                <button type="button" onClick={() => onToggleUnit(u.id)} aria-label={`Убрать кв. ${u.code}`}>
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        </div>

        <div className="sd-actions">
          <button type="button" className="sd-btn-ghost" onClick={handleShare}>
            {copied ? <Check size={14} /> : <Share2 size={14} />}
            {copied ? "Скопировано" : "Поделиться"}
          </button>
          <button type="button" className="sd-btn-gold" onClick={() => setOpen(true)}>
            <Columns3 size={14} /> Сравнить ({selected.length})
          </button>
          <button type="button" className="sd-icon-clear" onClick={onClear} title="Очистить подборку">
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      {open && (
        <div className="o2-modal-bg" onClick={() => setOpen(false)}>
          <div className="cmp-modal" onClick={(e) => e.stopPropagation()}>
            <div className="cmp-head">
              <div>
                <span className="cmp-kicker">{project.name} · Персональная подборка</span>
                <h2>Сравнение планировок ({selected.length})</h2>
              </div>
              <div className="cmp-head-right">
                <button type="button" className="est-pdf-btn cmp-share-btn" onClick={handleShare}>
                  {copied ? <Check size={14} /> : <Share2 size={14} />}
                  {copied ? "Ссылка скопирована" : "Поделиться подборкой"}
                </button>
                <button type="button" className="o2-modal-close static" onClick={() => setOpen(false)} aria-label="Закрыть">
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="cmp-grid" style={{ gridTemplateColumns: `repeat(${selected.length}, minmax(0, 1fr))` }}>
              {selected.map((u) => (
                <div key={u.id} className="cmp-col">
                  <div className="cmp-col-top">
                    <div>
                      <strong>Кв. {u.code}</strong>
                      <span>{u.rooms}-комн. · {u.floor} этаж</span>
                    </div>
                    <button type="button" className="icon-btn" onClick={() => onToggleUnit(u.id)} title="Убрать">
                      <X size={14} />
                    </button>
                  </div>

                  <div className="cmp-thumb">
                    <img src="/unit-3d.jpg" alt={`3D план ${u.code}`} />
                  </div>

                  <div className="cmp-rows">
                    <div className={`cmp-row ${u.price === minPrice && selected.length > 1 ? "win" : ""}`}>
                      <span>Стоимость</span>
                      <strong className="mono">{formatMoney(u.price)}</strong>
                    </div>
                    <div className={`cmp-row ${u.price_per_m2 === minPpm && selected.length > 1 ? "win" : ""}`}>
                      <span>Цена за м²</span>
                      <strong className="mono">{formatMoney(u.price_per_m2)}</strong>
                    </div>
                    <div className={`cmp-row ${u.area === maxArea && selected.length > 1 ? "win" : ""}`}>
                      <span>Площадь</span>
                      <strong className="mono">{u.area} м²</strong>
                    </div>
                    <div className="cmp-row">
                      <span>Этаж</span>
                      <strong>{u.floor} из {project.floors_count}</strong>
                    </div>
                    <div className="cmp-row">
                      <span>Статус</span>
                      <strong style={{ color: STATUS_META[u.status].color }}>{STATUS_META[u.status].label}</strong>
                    </div>
                    <div className="cmp-row">
                      <span><Sun size={12} /> Окна и вид</span>
                      <strong>{u.orientation || "Юг"}</strong>
                    </div>
                  </div>

                  {u.view_label && <p className="cmp-view-note">{u.view_label}</p>}

                  <button
                    type="button"
                    className="lux-btn-gold full"
                    onClick={() => {
                      onSelectForEstimate(u);
                      setOpen(false);
                    }}
                  >
                    Рассчитать смету <ArrowUpRight size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
