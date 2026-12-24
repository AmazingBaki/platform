import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowUpRight, Heart, Lock, MapPin, Phone, X } from "lucide-react";
import { api } from "../api";
import { formatMoney, STATUS_META, type PublicProjectState, type PublicProjectSummary, type Unit } from "../types";
import { PublicViewer } from "./PublicViewer";
import { EstimateCalculator, type EstimateSummary } from "./EstimateCalculator";
import { CompareDrawer } from "./CompareDrawer";
import { LocationMap } from "./LocationMap";

const ARCH_GALLERY = [
  { id: "interior", label: "Интерьер", src: "/interior.jpg", caption: "Панорамная гостиная с тёплым травертином и потолками 3.10 м" },
  { id: "facade", label: "Фасад", src: "/facade.jpg", caption: "Шестиэтажный клубный фасад из натурального травертина и бронзы" },
  { id: "plan3d", label: "3D-планировка", src: "/unit-3d.jpg", caption: "Функциональное зонирование без лишних коридоров и тёмных углов" },
];

interface Props {
  data: PublicProjectState;
  projects?: PublicProjectSummary[];
  onSelectProjectSlug?: (slug: string) => void;
  onDataChange: (next: PublicProjectState) => void;
  notify: (msg: string) => void;
  onOpenCrm: () => void;
}

export const DeveloperSite: React.FC<Props> = ({
  data,
  projects = [],
  onSelectProjectSlug,
  onDataChange,
  notify,
  onOpenCrm,
}) => {
  const { project, units } = data;
  const freeUnits = units.filter((u) => u.status === "available");
  const minPrice = freeUnits.length ? Math.min(...freeUnits.map((u) => u.price)) : 65000;
  const minArea = units.length ? Math.min(...units.map((u) => u.area)) : 48;
  const maxArea = units.length ? Math.max(...units.map((u) => u.area)) : 103;

  // Catalog filter, building filter, sort & pagination
  const [catRooms, setCatRooms] = useState<number>(0);
  const [catBuilding, setCatBuilding] = useState<string>("all");
  const [catSort, setCatSort] = useState<"price_asc" | "price_desc" | "area_desc" | "floor_asc">("price_asc");
  const [visibleCount, setVisibleCount] = useState<number>(6);

  const buildings = Array.from(new Set(units.map((u) => u.building).filter(Boolean)));
  const filteredCatalog = freeUnits
    .filter((u) => (catRooms === 0 ? true : u.rooms === catRooms))
    .filter((u) => (catBuilding === "all" ? true : u.building === catBuilding))
    .sort((a, b) => {
      if (catSort === "price_asc") return a.price - b.price;
      if (catSort === "price_desc") return b.price - a.price;
      if (catSort === "area_desc") return b.area - a.area;
      return a.floor - b.floor;
    });
  const catalogUnits = filteredCatalog.slice(0, visibleCount);

  // Architecture gallery (D2)
  const [galleryIdx, setGalleryIdx] = useState<number>(0);

  // Favorites / Compare Shortlist with URL sharing (?shortlist=...) (F2)
  const [shortlistIds, setShortlistIds] = useState<string[]>(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("shortlist");
    if (fromUrl) return fromUrl.split(",").filter(Boolean).slice(0, 3);
    try {
      const saved = JSON.parse(localStorage.getItem("planflow_shortlist") || "[]");
      return Array.isArray(saved) ? saved.slice(0, 3) : [];
    } catch {
      return [];
    }
  });
  const openedViaShareLink = Boolean(new URLSearchParams(window.location.search).get("shortlist"));

  useEffect(() => {
    try {
      localStorage.setItem("planflow_shortlist", JSON.stringify(shortlistIds));
    } catch {}
  }, [shortlistIds]);

  function toggleShortlist(unitId: string) {
    if (shortlistIds.includes(unitId)) {
      setShortlistIds((prev) => prev.filter((id) => id !== unitId));
      return;
    }
    if (shortlistIds.length >= 3) {
      notify("Для сравнения можно выбрать максимум 3 квартиры");
      return;
    }
    setShortlistIds((prev) => [...prev, unitId]);
    notify("Квартира добавлена в подборку сравнения");
  }

  // Full Estimate Calculator state
  const [estimateUnitId, setEstimateUnitId] = useState<string>(freeUnits[0]?.id || units[0]?.id || "");
  const selectedEstimateUnit: Unit | undefined =
    units.find((u) => u.id === estimateUnitId) || freeUnits[0] || units[0];

  const [pendingEstimate, setPendingEstimate] = useState<EstimateSummary | null>(null);
  const [leadName, setLeadName] = useState("");
  const [leadPhone, setLeadPhone] = useState("");
  const [leadEmail, setLeadEmail] = useState("");
  const [leadSending, setLeadSending] = useState(false);

  async function submitEstimateLead(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingEstimate || !leadName.trim() || !leadPhone.trim()) return;
    setLeadSending(true);
    try {
      const res = await api.submitPublicLead(project.slug, {
        client_name: leadName.trim(),
        phone: leadPhone.trim(),
        email: leadEmail.trim(),
        unit_id: pendingEstimate.unit.id,
        budget: pendingEstimate.totalUsd,
        source: "Калькулятор сметы",
        notes: pendingEstimate.notesText,
        reserve_unit: false,
      });
      onDataChange(res);
      setPendingEstimate(null);
      setLeadName("");
      setLeadPhone("");
      setLeadEmail("");
      notify(`Смета по кв. ${pendingEstimate.unit.code} отправлена в отдел продаж!`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось отправить смету");
    } finally {
      setLeadSending(false);
    }
  }

  return (
    <div className="site-root">
      {/* FULL-BLEED CINEMATIC ARCHITECTURAL HERO */}
      <section id="hero" className="lux-hero">
        <img src="/facade.jpg" alt={project.name} className="lux-hero-img" />
        <div className="lux-hero-scrim" aria-hidden="true" />

        <header className="lux-nav">
          <div className="site-wrap lux-nav-inner">
            <a href="#hero" className="lux-brand">
              <span className="lux-brand-mark" />
              <span>{project.name}</span>
            </a>

            <nav className="lux-links" aria-label="Навигация">
              <a href="#selector">Выбор на фасаде</a>
              <a href="#catalog">Планировки</a>
              <a href="#calculator">Расчёт сметы</a>
              <a href="#architecture">Архитектура</a>
              <a href="#location">Локация</a>
            </nav>

            <div className="lux-nav-right">
              <a href="#selector" className="lux-cta-pill">Подобрать квартиру</a>
              <button type="button" className="lux-crm-pill" onClick={onOpenCrm}>
                <Lock size={13} /> CRM
              </button>
            </div>
          </div>
        </header>

        <div className="site-wrap lux-hero-content">
          {projects.length > 1 && onSelectProjectSlug && (
            <div className="lux-portfolio-bar" role="group" aria-label="Объекты застройщика">
              <span className="lpb-label">Объекты ({projects.length}):</span>
              <div className="lpb-pills">
                {projects.map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    className={`lpb-pill ${pr.slug === project.slug ? "active" : ""}`}
                    onClick={() => onSelectProjectSlug(pr.slug)}
                  >
                    <strong>{pr.name}</strong>
                    <span className="mono">{pr.free_count} кв. · от {formatMoney(pr.min_price)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="lux-hero-bottom">
            <div className="lux-hero-left">
              <p className="lux-kicker">{project.address} · Сдача {project.delivery_date}</p>
              <h1>Клубный дом из натурального травертина</h1>
              <p className="lux-lead">
                Шесть этажей тишины, панорамное остекление и закрытый двор-парк. Планировки от {minArea} до {maxArea} м² с живыми статусами напрямую из отдела продаж.
              </p>
              <div className="lux-hero-btns">
                <a href="#selector" className="lux-btn-gold">
                  Выбрать этаж на фасаде <ArrowDown size={15} />
                </a>
                <a href="#catalog" className="lux-btn-glass">Каталог квартир ({freeUnits.length})</a>
              </div>
            </div>

            <div className="lux-hero-metrics">
              <div className="lux-hm-item">
                <span>Свободно сейчас</span>
                <strong className="mono">{freeUnits.length} кв.</strong>
              </div>
              <div className="lux-hm-item">
                <span>Стоимость от</span>
                <strong className="mono">{formatMoney(minPrice)}</strong>
              </div>
              <div className="lux-hm-item">
                <span>Высота потолков</span>
                <strong className="mono">3.10 м</strong>
              </div>
            </div>
          </div>

          {filteredCatalog.length > visibleCount && (
            <div className="lux-show-more-wrap">
              <button type="button" className="est-pdf-btn" style={{ maxWidth: 280 }} onClick={() => setVisibleCount((n) => n + 6)}>
                Показать ещё ({filteredCatalog.length - visibleCount} кв.)
              </button>
            </div>
          )}
        </div>
      </section>

      {/* INTERACTIVE 3-STEP APARTMENT SELECTOR */}
      <section id="selector" className="lux-sec">
        <div className="site-wrap">
          <div className="lux-sec-head split">
            <div>
              <h2>Выберите этаж, квартиру и планировку</h2>
            </div>
            <p className="lux-sec-desc">
              Наведите на этаж на фасаде, изучите план этажа и оставьте заявку — статус обновится в CRM отдела продаж мгновенно.
            </p>
          </div>

          <div className="site-widget-shell">
            <PublicViewer
              data={data}
              onDataChange={onDataChange}
              notify={notify}
              shortlistIds={shortlistIds}
              onToggleShortlist={toggleShortlist}
            />
          </div>

          {filteredCatalog.length > visibleCount && (
            <div className="lux-show-more-wrap">
              <button type="button" className="est-pdf-btn" style={{ maxWidth: 280 }} onClick={() => setVisibleCount((n) => n + 6)}>
                Показать ещё ({filteredCatalog.length - visibleCount} кв.)
              </button>
            </div>
          )}
        </div>
      </section>

      {/* FILTERABLE APARTMENT CATALOG */}
      <section id="catalog" className="lux-sec alt">
        <div className="site-wrap">
          <div className="lux-sec-head split">
            <div>
              <h2>Актуальные предложения</h2>
            </div>

            <div className="lux-catalog-toolbar">
              <div className="lux-cat-filters">
                {[0, 1, 2, 3].map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`lux-fbtn ${catRooms === r ? "active" : ""}`}
                    onClick={() => {
                      setCatRooms(r);
                      setVisibleCount(6);
                    }}
                  >
                    {r === 0 ? `Все (${freeUnits.length})` : `${r}-комнатные`}
                  </button>
                ))}
              </div>

              {buildings.length > 1 && (
                <div className="lux-cat-filters">
                  <button
                    type="button"
                    className={`lux-fbtn ${catBuilding === "all" ? "active" : ""}`}
                    onClick={() => {
                      setCatBuilding("all");
                      setVisibleCount(6);
                    }}
                  >
                    Все блоки
                  </button>
                  {buildings.map((b) => (
                    <button
                      key={b}
                      type="button"
                      className={`lux-fbtn ${catBuilding === b ? "active" : ""}`}
                      onClick={() => {
                        setCatBuilding(b);
                        setVisibleCount(6);
                      }}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              )}

              <select
                className="lux-sort-select"
                aria-label="Сортировка квартир"
                value={catSort}
                onChange={(e) => setCatSort(e.target.value as typeof catSort)}
              >
                <option value="price_asc">Сначала дешевле</option>
                <option value="price_desc">Сначала дороже</option>
                <option value="area_desc">По площади (больше)</option>
                <option value="floor_asc">По этажу (снизу вверх)</option>
              </select>
            </div>
          </div>

          <div className="lux-catalog-grid">
            {catalogUnits.map((u) => (
              <div key={u.id} className="lux-apt-card">
                <div className="lac-top">
                  <span className="mono lac-code">Кв. {u.code}</span>
                  <div className="lac-top-right">
                    <span className="lac-status" style={{ color: STATUS_META[u.status].color }}>
                      ● {STATUS_META[u.status].label}
                    </span>
                    <button
                      type="button"
                      className={`lac-heart-btn ${shortlistIds.includes(u.id) ? "active" : ""}`}
                      onClick={() => toggleShortlist(u.id)}
                      title={shortlistIds.includes(u.id) ? "Убрать из сравнения" : "Добавить в сравнение"}
                    >
                      <Heart size={14} fill={shortlistIds.includes(u.id) ? "currentColor" : "none"} />
                    </button>
                  </div>
                </div>

                {/* Photorealistic 3D apartment thumbnail */}
                <div className="lac-plan-box">
                  <img src="/unit-3d.jpg" alt={`Планировка ${u.code}`} className="lac-3d-thumb" />
                </div>

                <div className="lac-specs mono">
                  <span>{u.building}</span>
                  <span>·</span>
                  <span>{u.floor} эт.</span>
                  <span>·</span>
                  <span>{u.area} м²</span>
                  <span>·</span>
                  <span>{formatMoney(u.price_per_m2)}/м²</span>
                </div>

                <div className="lac-foot">
                  <strong className="mono">{formatMoney(u.price)}</strong>
                  <a
                    href="#calculator"
                    className="lac-calc-link"
                    onClick={() => setEstimateUnitId(u.id)}
                  >
                    Смета <ArrowUpRight size={14} />
                  </a>
                </div>
              </div>
            ))}
          </div>

          {filteredCatalog.length > visibleCount && (
            <div className="lux-show-more-wrap">
              <button type="button" className="est-pdf-btn" style={{ maxWidth: 280 }} onClick={() => setVisibleCount((n) => n + 6)}>
                Показать ещё ({filteredCatalog.length - visibleCount} кв.)
              </button>
            </div>
          )}
        </div>
      </section>

      {/* FULL ESTIMATE & RENOVATION CALCULATOR */}
      <section id="calculator" className="lux-sec">
        <div className="site-wrap">
          <div className="lux-sec-head split">
            <div>
              <h2>Рассчитайте полную смету покупки и ремонта</h2>
            </div>
            <p className="lux-sec-desc">
              Выберите квартиру, пакет отделки, паркинг и схему оплаты — получите постатейную смету в USD или сомах с выгрузкой в PDF и отправкой в отдел продаж.
            </p>
          </div>

          {selectedEstimateUnit && (
            <EstimateCalculator
              project={project}
              units={freeUnits.length ? freeUnits : units}
              selectedUnit={selectedEstimateUnit}
              onSelectUnit={(u) => setEstimateUnitId(u.id)}
              onAttachToLead={(summary) => setPendingEstimate(summary)}
            />
          )}
        </div>
      </section>

      {pendingEstimate && (
        <div className="o2-modal-bg" onClick={() => setPendingEstimate(null)}>
          <form className="o2-modal" onClick={(e) => e.stopPropagation()} onSubmit={submitEstimateLead}>
            <button type="button" className="o2-modal-close" onClick={() => setPendingEstimate(null)} aria-label="Закрыть">
              <X size={18} />
            </button>
            <span className="o2-m-sub">Заявка со сметой</span>
            <h2 className="o2-m-title">{project.name} · Кв. {pendingEstimate.unit.code}</h2>
            <div className="o2-m-est-badge">
              <strong>Итого под ключ: {formatMoney(pendingEstimate.totalUsd)}</strong>
              <span>{pendingEstimate.finishLabel} · {pendingEstimate.paymentLabel}</span>
            </div>
            <div className="o2-m-fields">
              <input required placeholder="Ваше имя *" value={leadName} onChange={(e) => setLeadName(e.target.value)} />
              <input required placeholder="Телефон (+996 ...) *" value={leadPhone} onChange={(e) => setLeadPhone(e.target.value)} />
              <input type="email" placeholder="E-mail для отправки PDF (необязательно)" value={leadEmail} onChange={(e) => setLeadEmail(e.target.value)} />
            </div>
            <button type="submit" className="o2-m-submit" disabled={leadSending}>
              {leadSending ? "Отправка..." : "Отправить смету менеджеру"}
            </button>
          </form>
        </div>
      )}

      {/* EDITORIAL ARCHITECTURE LOOKBOOK WITH REAL INTERIOR PHOTOGRAPHY */}
      <section id="architecture" className="lux-sec alt">
        <div className="site-wrap">
          <div className="lux-editorial-grid">
            <div className="lux-ed-photo">
              <img src={ARCH_GALLERY[galleryIdx].src} alt={ARCH_GALLERY[galleryIdx].caption} />
              <div className="lux-gallery-bar">
                <div className="lux-gallery-tabs">
                  {ARCH_GALLERY.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      className={galleryIdx === idx ? "active" : ""}
                      onClick={() => setGalleryIdx(idx)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <p>{ARCH_GALLERY[galleryIdx].caption}</p>
              </div>
            </div>
            <div className="lux-ed-copy">
              <h2>Дом, который красиво стареет</h2>
              <p className="lux-sec-desc" style={{ marginBottom: 28 }}>
                Натуральный травертин, панорамный алюминиевый профиль и светлые пропорции комнат — каждая деталь рассчитана на десятилетия.
              </p>

              <div className="lux-ed-specs">
                <div>
                  <strong className="lux-big-num">100%</strong>
                  <span>Натуральный травертин и бронза</span>
                </div>
                <div>
                  <strong className="lux-big-num">3.10 м</strong>
                  <span>Высота потолков и панорамный свет</span>
                </div>
                <div>
                  <strong className="lux-big-num">0</strong>
                  <span>Машин во внутреннем дворе-парке</span>
                </div>
              </div>
            </div>
          </div>

          {filteredCatalog.length > visibleCount && (
            <div className="lux-show-more-wrap">
              <button type="button" className="est-pdf-btn" style={{ maxWidth: 280 }} onClick={() => setVisibleCount((n) => n + 6)}>
                Показать ещё ({filteredCatalog.length - visibleCount} кв.)
              </button>
            </div>
          )}
        </div>
      </section>

      {/* INTERACTIVE LOCATION & INFRASTRUCTURE MAP (D3) */}
      <LocationMap projectName={project.name} address={project.address} />

      {/* SHORTLIST & SIDE-BY-SIDE COMPARISON (F2) */}
      <CompareDrawer
        project={project}
        units={units}
        shortlistIds={shortlistIds}
        onToggleUnit={toggleShortlist}
        onClear={() => setShortlistIds([])}
        onSelectForEstimate={(u) => setEstimateUnitId(u.id)}
        notify={notify}
        initialOpen={openedViaShareLink}
      />

      {/* SALES OFFICE & FOOTER */}
      <footer className="lux-footer">
        <div className="site-wrap lux-footer-grid">
          <div>
            <div className="lux-brand dark">
              <span className="lux-brand-mark" />
              <span>{project.name}</span>
            </div>
            <p className="muted" style={{ maxWidth: 380, marginTop: 12 }}>
              Офис продаж открыт ежедневно с 09:00 до 19:00. Покажем макет дома и рассчитаем персональные условия.
            </p>
            <div className="lux-contacts">
              <span><MapPin size={15} /> {project.address}, Бишкек</span>
              <span className="mono"><Phone size={15} /> +996 555 000 120</span>
            </div>
          </div>

          <div className="lux-crm-box">
            <h4>Для отдела продаж и застройщиков</h4>
            <p className="muted">
              Управляйте проектами, рисуйте планировки, принимайте заявки в CRM и получайте Embed-код для любого сайта.
            </p>
            <button type="button" className="lux-btn-dark" onClick={onOpenCrm}>
              <Lock size={14} /> Войти в PlanFlow CRM
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
