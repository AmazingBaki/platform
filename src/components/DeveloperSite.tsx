import React, { Suspense, useEffect, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUpRight, Box, Building2, Clock, Heart, LayoutGrid, MapPin, Phone, Rows2, X } from "lucide-react";
import { api } from "../api";
import { formatMoney, getSiteContent, STATUS_META, type PublicProjectState, type PublicProjectSummary, type Unit } from "../types";
import { BirgroupMasterplan } from "./BirgroupMasterplan";
import { EstimateCalculator, type EstimateSummary } from "./EstimateCalculator";
import { CompareDrawer } from "./CompareDrawer";
import { LocationMap } from "./LocationMap";

const Building3DExplorer = React.lazy(() =>
  import("./Building3DExplorer").then((m) => ({ default: m.Building3DExplorer }))
);

interface Props {
  data: PublicProjectState;
  projects?: PublicProjectSummary[];
  onSelectProjectSlug?: (slug: string) => void;
  onBackToHome?: () => void;
  onDataChange: (next: PublicProjectState) => void;
  notify: (msg: string) => void;
}

export const DeveloperSite: React.FC<Props> = ({
  data,
  onBackToHome,
  onDataChange,
  notify,
}) => {
  const { project, units } = data;
  const cms = getSiteContent(project);
  const heroFacadeUrl = data.artboards.find((a) => a.kind === "masterplan")?.image_url || "/facade.jpg";
  const archGallery = [
    { id: "interior", label: "Интерьер", src: "/interior.jpg", caption: "Панорамная гостиная с тёплым травертином и потолками 3.10 м" },
    { id: "facade", label: "Фасад", src: heroFacadeUrl, caption: "Клубный фасад из натурального травертина и бронзы" },
    { id: "plan3d", label: "3D-планировка", src: "/unit-3d.jpg", caption: "Функциональное зонирование без лишних коридоров и тёмных углов" },
  ];
  const freeUnits = units.filter((u) => u.status === "available");
  const minPrice = freeUnits.length ? Math.min(...freeUnits.map((u) => u.price)) : 65000;

  // Unified selector view mode: Photorealistic 3D Masterplan (default, birgroup.uz style) vs 3D Orbit vs Table
  const [selectorView, setSelectorView] = useState<"masterplan" | "3d" | "table">("masterplan");
  const [focusUnitId, setFocusUnitId] = useState<string | null>(null);

  // Shared filter, building filter, budget, sort & pagination (works for both Facade and Table views)
  const [catRooms, setCatRooms] = useState<number>(0);
  const [catMaxPrice, setCatMaxPrice] = useState<number>(0);
  const [catBuilding, setCatBuilding] = useState<string>("all");
  const [catSort, setCatSort] = useState<"price_asc" | "price_desc" | "area_desc" | "floor_asc">("price_asc");
  const [visibleCount, setVisibleCount] = useState<number>(10);

  const buildings = Array.from(new Set(units.map((u) => u.building).filter(Boolean)));
  const filteredCatalog = freeUnits
    .filter((u) => (catRooms === 0 ? true : u.rooms === catRooms))
    .filter((u) => (catMaxPrice === 0 ? true : u.price <= catMaxPrice))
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
  const shortlistKey = `planflow_shortlist_${project.id}`;
  const validUnitIds = new Set(units.map((u) => u.id));
  const [shortlistIds, setShortlistIds] = useState<string[]>(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("shortlist");
    if (fromUrl) {
      return fromUrl
        .split(",")
        .filter((id) => Boolean(id) && validUnitIds.has(id))
        .slice(0, 3);
    }
    try {
      const saved = JSON.parse(localStorage.getItem(shortlistKey) || "[]");
      return Array.isArray(saved)
        ? saved.filter((id): id is string => typeof id === "string" && validUnitIds.has(id)).slice(0, 3)
        : [];
    } catch {
      return [];
    }
  });
  const openedViaShareLink = Boolean(new URLSearchParams(window.location.search).get("shortlist"));

  useEffect(() => {
    document.title = `${project.name} — Официальный сайт застройщика`;
  }, [project.name]);

  useEffect(() => {
    setShortlistIds((prev) => {
      const filtered = prev.filter((id) => validUnitIds.has(id));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [project.id, units]);

  useEffect(() => {
    try {
      localStorage.setItem(shortlistKey, JSON.stringify(shortlistIds));
    } catch {}
  }, [shortlistKey, shortlistIds]);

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

  // Slide-Over Estimate Drawer state
  const [estimateDrawerOpen, setEstimateDrawerOpen] = useState(false);
  const [estimateUnitId, setEstimateUnitId] = useState<string>(freeUnits[0]?.id || units[0]?.id || "");
  const selectedEstimateUnit: Unit | undefined =
    units.find((u) => u.id === estimateUnitId) || freeUnits[0] || units[0];

  function openEstimateFor(unit: Unit) {
    setEstimateUnitId(unit.id);
    setEstimateDrawerOpen(true);
  }

  const [pendingEstimate, setPendingEstimate] = useState<EstimateSummary | null>(null);
  const [leadName, setLeadName] = useState("");
  const [leadPhone, setLeadPhone] = useState("");
  const [leadEmail, setLeadEmail] = useState("");
  const [reserveNow, setReserveNow] = useState(true);
  const [leadSending, setLeadSending] = useState(false);

  useEffect(() => {
    if (pendingEstimate) {
      setReserveNow(pendingEstimate.unit.status === "available");
    }
  }, [pendingEstimate]);

  async function submitEstimateLead(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingEstimate || !leadName.trim() || !leadPhone.trim()) return;
    setLeadSending(true);
    try {
      const shouldReserve = pendingEstimate.unit.status === "available" && reserveNow;
      const res = await api.submitPublicLead(project.slug, {
        client_name: leadName.trim(),
        phone: leadPhone.trim(),
        email: leadEmail.trim(),
        unit_id: pendingEstimate.unit.id,
        budget: pendingEstimate.totalUsd,
        source: "Калькулятор сметы",
        notes: pendingEstimate.notesText,
        reserve_unit: shouldReserve,
      });
      onDataChange(res);
      setPendingEstimate(null);
      setLeadName("");
      setLeadPhone("");
      setLeadEmail("");
      notify(
        shouldReserve
          ? `Квартира ${pendingEstimate.unit.code} забронирована на 48 часов!`
          : `Заявка по кв. ${pendingEstimate.unit.code} отправлена в отдел продаж!`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось отправить смету");
    } finally {
      setLeadSending(false);
    }
  }

  return (
    <div className="site-root">
      {/* CLEAN ARCHITECTURAL HEADER (NO EXTRA TOP BAR) */}
      <header className="lux-nav">
        <div className="site-wrap lux-nav-inner">
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            {onBackToHome && (
              <button type="button" className="lux-back-home-btn" onClick={onBackToHome}>
                <ArrowLeft size={14} /> Все объекты
              </button>
            )}
            <a href="#hero" className="lux-brand">
              <span>{project.name}</span>
            </a>
          </div>

          <nav className="lux-links" aria-label="Навигация">
            <a href="#selector" onClick={() => setSelectorView("masterplan")}>3D-генплан</a>
            <a href="#selector" onClick={() => setSelectorView("3d")}>3D-модель</a>
            <a href="#selector" onClick={() => setSelectorView("table")}>Таблица</a>
            <button
              type="button"
              className="lux-nav-link-btn"
              onClick={() => setEstimateDrawerOpen(true)}
            >
              Смета
            </button>
            <a href="#architecture">Архитектура</a>
            <a href="#location">Локация</a>
          </nav>

          <div className="lux-nav-right">
            <a href="#selector" className="lux-cta-pill">Подобрать квартиру</a>
          </div>
        </div>
      </header>

      {/* LIGHT ARCHITECTURAL SPLIT HERO */}
      <section id="hero" className="dev-hero">
        <div className="site-wrap dev-hero-grid">
          <div className="dev-hero-copy">
            <p className="dev-hero-kicker">{project.address} · Сдача {project.delivery_date}</p>
            <h1>{cms.hero_title}</h1>
            <p className="dev-hero-lead">
              {cms.hero_lead}
            </p>
            <div className="lux-hero-btns">
              <a href="#selector" className="lux-btn-gold" onClick={() => setSelectorView("masterplan")}>
                Выбрать на 3D-генплане <ArrowDown size={15} />
              </a>
              <a href="#selector" className="lux-btn-glass" onClick={() => setSelectorView("table")}>
                Таблица квартир ({freeUnits.length})
              </a>
            </div>

            <div className="dev-hero-facts">
              <div className="dev-hf-item">
                <span>Свободно сейчас</span>
                <strong className="mono">{freeUnits.length} кв.</strong>
              </div>
              <div className="dev-hf-item">
                <span>Стоимость от</span>
                <strong className="mono">{formatMoney(minPrice)}</strong>
              </div>
              <div className="dev-hf-item">
                <span>Высота потолков</span>
                <strong className="mono">{cms.ceiling_height}</strong>
              </div>
            </div>
          </div>

          <div className="dev-hero-media">
            <img src={heroFacadeUrl} alt={project.name} />
          </div>
        </div>
      </section>

      {/* UNIFIED APARTMENT SELECTOR: FACADE VIEW OR TABLE VIEW */}
      <section id="selector" className="lux-sec alt">
        <div className="site-wrap">
          <div className="lux-sec-head" style={{ marginBottom: 16 }}>
            <h2>{cms.selector_title}</h2>
            <p className="lux-sec-desc" style={{ marginTop: 6 }}>
              {cms.selector_desc}
            </p>
          </div>

          {/* UNIFIED COMPACT FILTER + VIEW BAR (ABOVE FACADE/TABLE — NEVER BLOCKS THE BUILDING PHOTO) */}
          <div className="selector-unified-bar">
            <div className="selector-bar-left">
              <div className="selector-rooms-pill" role="group" aria-label="Количество комнат">
                {[0, 1, 2, 3].map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={catRooms === r ? "active" : ""}
                    onClick={() => {
                      setCatRooms(r);
                      setVisibleCount(10);
                    }}
                  >
                    {r === 0 ? "Все" : `${r}К`}
                  </button>
                ))}
              </div>

              <select
                className="selector-sort-pill"
                aria-label="Бюджет"
                value={catMaxPrice}
                onChange={(e) => {
                  setCatMaxPrice(Number(e.target.value));
                  setVisibleCount(10);
                }}
              >
                <option value={0}>Любой бюджет</option>
                <option value={75000}>До $75 000</option>
                <option value={105000}>До $105 000</option>
                <option value={145000}>До $145 000</option>
              </select>

              {buildings.length > 1 && (
                <select
                  className="selector-sort-pill"
                  aria-label="Корпус"
                  value={catBuilding}
                  onChange={(e) => {
                    setCatBuilding(e.target.value);
                    setVisibleCount(10);
                  }}
                >
                  <option value="all">Все блоки</option>
                  {buildings.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              )}

              <span className="selector-count-badge mono">
                <i />
                {filteredCatalog.length} кв.
              </span>
            </div>

            <div className="selector-head-controls">
              {selectorView === "table" && (
                <label className="selector-sort-wrap">
                  <span>Сортировка</span>
                  <select
                    className="selector-sort-pill"
                    aria-label="Сортировка квартир"
                    value={catSort}
                    onChange={(e) => setCatSort(e.target.value as typeof catSort)}
                  >
                    <option value="price_asc">Сначала дешевле</option>
                    <option value="price_desc">Сначала дороже</option>
                    <option value="area_desc">По площади</option>
                    <option value="floor_asc">По этажу</option>
                  </select>
                </label>
              )}

              <div className="view-icon-pill" role="tablist" aria-label="Вид выбора квартир">
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectorView === "masterplan"}
                  aria-label="3D-генплан комплекса"
                  title="3D-генплан (корпуса и этажи)"
                  className={selectorView === "masterplan" ? "active" : ""}
                  onClick={() => setSelectorView("masterplan")}
                >
                  <Building2 size={15} />
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectorView === "3d"}
                  aria-label="Интерактивная 3D-модель 360°"
                  title="3D-модель 360°"
                  className={selectorView === "3d" ? "active" : ""}
                  onClick={() => setSelectorView("3d")}
                >
                  <Box size={15} />
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectorView === "table"}
                  aria-label="Табличный вид"
                  title={`Табличный вид (${filteredCatalog.length})`}
                  className={selectorView === "table" ? "active" : ""}
                  onClick={() => setSelectorView("table")}
                >
                  <Rows2 size={15} />
                </button>
              </div>
            </div>
          </div>

          {selectorView === "masterplan" ? (
            <div className="site-widget-shell">
              <BirgroupMasterplan
                data={data}
                filterRooms={catRooms}
                filterMaxPrice={catMaxPrice}
                filterBuilding={catBuilding}
                shortlistIds={shortlistIds}
                onToggleShortlist={toggleShortlist}
                onOpenEstimate={(unit) => openEstimateFor(unit)}
                focusUnitId={focusUnitId}
                onConsumeFocusUnit={() => setFocusUnitId(null)}
                onBookUnit={(unit) => {
                  setPendingEstimate({
                    unit,
                    totalUsd: unit.price,
                    monthlyUsd: 0,
                    downPaymentUsd: unit.price,
                    finishLabel: "Без ремонта (черновая)",
                    paymentLabel: "Запрос с 3D-генплана",
                    notesText: `Заявка с 3D-генплана: кв. ${unit.code} (${unit.building}, ${unit.floor} этаж, ${unit.rooms}К, ${unit.area} м²)`,
                  });
                }}
              />
            </div>
          ) : selectorView === "3d" ? (
            <div className="site-widget-shell">
              <Suspense fallback={<div className="b3d-fallback"><p>Загрузка 3D-карты здания…</p></div>}>
                <Building3DExplorer
                  data={data}
                  filterRooms={catRooms}
                  filterMaxPrice={catMaxPrice}
                  filterBuilding={catBuilding}
                  shortlistIds={shortlistIds}
                  onToggleShortlist={toggleShortlist}
                  onOpenEstimate={(unit) => openEstimateFor(unit)}
                  onBookUnit={(unit) => {
                    setPendingEstimate({
                      unit,
                      totalUsd: unit.price,
                      monthlyUsd: 0,
                      downPaymentUsd: unit.price,
                      finishLabel: "Без ремонта (черновая)",
                      paymentLabel: "Запрос с 3D-карты",
                      notesText: `Заявка с 3D-карты: кв. ${unit.code} (${unit.building}, ${unit.floor} этаж, ${unit.rooms}К, ${unit.area} м²)`,
                    });
                  }}
                />
              </Suspense>
            </div>
          ) : (
            <div className="stage-enter">
              {filteredCatalog.length === 0 ? (
                <div className="dev-table-empty">
                  <p>По выбранным фильтрам свободных квартир нет</p>
                  <button
                    type="button"
                    className="lux-btn-glass"
                    onClick={() => {
                      setCatRooms(0);
                      setCatMaxPrice(0);
                      setCatBuilding("all");
                      setVisibleCount(10);
                    }}
                  >
                    Сбросить фильтры
                  </button>
                </div>
              ) : (
                <>
                  <div className="dev-table-wrap">
                    <table className="dev-catalog-table">
                      <thead>
                        <tr>
                          <th>Квартира</th>
                          <th>Корпус</th>
                          <th>Этаж</th>
                          <th>Комнат</th>
                          <th>Площадь</th>
                          <th>Цена за м²</th>
                          <th>Стоимость</th>
                          <th>Действия</th>
                        </tr>
                      </thead>
                      <tbody>
                        {catalogUnits.map((u) => {
                          const isSaved = shortlistIds.includes(u.id);
                          return (
                            <tr key={u.id}>
                              <td>
                                <div className="dct-unit-cell">
                                  <strong className="mono">Кв. {u.code}</strong>
                                  <span className="dct-status" style={{ color: STATUS_META[u.status].color }}>
                                    {STATUS_META[u.status].label}
                                  </span>
                                </div>
                              </td>
                              <td>{u.building}</td>
                              <td className="mono">{u.floor} эт.</td>
                              <td className="mono">{u.rooms}К</td>
                              <td className="mono">{u.area} м²</td>
                              <td className="mono">{formatMoney(u.price_per_m2)}</td>
                              <td className="mono dct-price">{formatMoney(u.price)}</td>
                              <td>
                                <div className="dct-actions">
                                  <button
                                    type="button"
                                    className={`lac-heart-btn ${isSaved ? "active" : ""}`}
                                    onClick={() => toggleShortlist(u.id)}
                                    title={isSaved ? "Убрать из сравнения" : "Добавить в сравнение"}
                                    aria-label={isSaved ? "Убрать из сравнения" : "Добавить в сравнение"}
                                  >
                                    <Heart size={14} fill={isSaved ? "currentColor" : "none"} />
                                  </button>
                                  <button
                                    type="button"
                                    className="dct-plan-btn"
                                    onClick={() => {
                                      setFocusUnitId(u.id);
                                      setSelectorView("masterplan");
                                    }}
                                  >
                                    <LayoutGrid size={13} /> Планировка
                                  </button>
                                  <button
                                    type="button"
                                    className="dct-est-btn"
                                    onClick={() => openEstimateFor(u)}
                                  >
                                    Смета <ArrowUpRight size={13} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {filteredCatalog.length > visibleCount && (
                    <div className="lux-show-more-wrap">
                      <button
                        type="button"
                        className="est-pdf-btn"
                        style={{ maxWidth: 280 }}
                        onClick={() => setVisibleCount((n) => n + 10)}
                      >
                        Показать ещё ({filteredCatalog.length - visibleCount} кв.)
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </section>

      {/* SLIDE-OVER ESTIMATE DRAWER (REPLACES HEAVY INLINE CALCULATOR SECTION) */}
      {estimateDrawerOpen && selectedEstimateUnit && (
        <div className="est-drawer-bg" onClick={() => setEstimateDrawerOpen(false)}>
          <div className="est-drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div className="est-drawer-head">
              <div>
                <span className="o2-m-sub">{project.name}</span>
                <h2>{cms.calc_title}</h2>
              </div>
              <button
                type="button"
                className="o2-modal-close static"
                onClick={() => setEstimateDrawerOpen(false)}
                aria-label="Закрыть"
              >
                <X size={18} />
              </button>
            </div>

            <div className="est-drawer-body">
              <EstimateCalculator
                project={project}
                units={freeUnits.length ? freeUnits : units}
                selectedUnit={selectedEstimateUnit}
                onSelectUnit={(u) => setEstimateUnitId(u.id)}
                compact
                onAttachToLead={(summary) => {
                  setEstimateDrawerOpen(false);
                  setPendingEstimate(summary);
                }}
              />
            </div>
          </div>
        </div>
      )}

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
              {pendingEstimate.unit.status === "available" && (
                <label className="o2-m-check">
                  <input type="checkbox" checked={reserveNow} onChange={(e) => setReserveNow(e.target.checked)} />
                  <span>Забронировать квартиру на 48 часов</span>
                </label>
              )}
            </div>
            <button type="submit" className="o2-m-submit" disabled={leadSending}>
              {leadSending
                ? "Отправка..."
                : pendingEstimate.unit.status === "available" && reserveNow
                  ? "Забронировать и отправить"
                  : "Отправить заявку менеджеру"}
            </button>
          </form>
        </div>
      )}

      {/* EDITORIAL ARCHITECTURE LOOKBOOK WITH REAL INTERIOR PHOTOGRAPHY */}
      <section id="architecture" className="lux-sec">
        <div className="site-wrap">
          <div className="lux-editorial-grid">
            <div className="lux-ed-photo">
              <img src={archGallery[galleryIdx].src} alt={archGallery[galleryIdx].caption} />
              <div className="lux-gallery-bar">
                <div className="lux-gallery-tabs">
                  {archGallery.map((item, idx) => (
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
                <p>{archGallery[galleryIdx].caption}</p>
              </div>
            </div>
            <div className="lux-ed-copy">
              <h2>{cms.arch_title}</h2>
              <p className="lux-sec-desc" style={{ marginBottom: 28 }}>
                {cms.arch_desc}
              </p>

              <div className="lux-ed-specs">
                <div>
                  <strong className="lux-big-num mono">{cms.arch_stat1_val}</strong>
                  <span>{cms.arch_stat1_lbl}</span>
                </div>
                <div>
                  <strong className="lux-big-num mono">{cms.arch_stat2_val}</strong>
                  <span>{cms.arch_stat2_lbl}</span>
                </div>
                <div>
                  <strong className="lux-big-num mono">{cms.arch_stat3_val}</strong>
                  <span>{cms.arch_stat3_lbl}</span>
                </div>
              </div>
            </div>
          </div>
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
        onSelectForEstimate={(u) => openEstimateFor(u)}
        notify={notify}
        initialOpen={openedViaShareLink}
      />

      {/* SALES OFFICE & FOOTER */}
      <footer className="lux-footer">
        <div className="site-wrap lux-footer-grid">
          <div>
            <div className="lux-brand dark">
              <span>{project.name}</span>
            </div>
            <p className="muted" style={{ maxWidth: 380, marginTop: 12 }}>
              {cms.office_desc}
            </p>
          </div>

          <div className="dev-office-box">
            <h4>Отдел продаж</h4>
            <p className="muted">
              Запишитесь на просмотр шоурума или получите персональный расчёт рассрочки и ипотеки.
            </p>
            <div className="dev-office-meta">
              <span><Clock size={14} /> {cms.office_hours}</span>
              <span><MapPin size={14} /> {project.address}, Бишкек</span>
              <span className="mono"><Phone size={14} /> {cms.office_phone}</span>
            </div>
            <a href="#selector" className="lux-btn-gold" style={{ marginTop: 16 }}>
              Выбрать квартиру
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
