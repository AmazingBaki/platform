import React, { useState } from "react";
import { ArrowLeft, Calculator, Compass, Heart, RotateCcw, Sun, X, ZoomIn, ZoomOut } from "lucide-react";
import { api } from "../api";
import { formatMoney, STATUS_META, type PublicProjectState, type Unit } from "../types";
import { EstimateCalculator, type EstimateSummary } from "./EstimateCalculator";

interface Props {
  data: PublicProjectState;
  onDataChange: (next: PublicProjectState) => void;
  notify: (msg: string) => void;
  shortlistIds?: string[];
  onToggleShortlist?: (unitId: string) => void;
  externalFilterRooms?: number;
  externalFilterMaxPrice?: number;
  externalFilterBuilding?: string;
  hideFacadeTopBar?: boolean;
}

type Step = "facade" | "floor" | "unit";

function getRoomBreakdown(unit: Unit) {
  if (unit.rooms === 1) {
    return [
      { name: "Кухня-гостиная", area: +(unit.area * 0.44).toFixed(1) },
      { name: "Спальня", area: +(unit.area * 0.28).toFixed(1) },
      { name: "Прихожая", area: +(unit.area * 0.11).toFixed(1) },
      { name: "Санузел", area: +(unit.area * 0.09).toFixed(1) },
      { name: "Лоджия", area: +(unit.area * 0.08).toFixed(1) },
    ];
  }
  if (unit.rooms === 2) {
    return [
      { name: "Кухня-гостиная", area: +(unit.area * 0.34).toFixed(1) },
      { name: "Мастер-спальня", area: +(unit.area * 0.24).toFixed(1) },
      { name: "Детская / кабинет", area: +(unit.area * 0.19).toFixed(1) },
      { name: "Холл", area: +(unit.area * 0.10).toFixed(1) },
      { name: "Санузел", area: +(unit.area * 0.07).toFixed(1) },
      { name: "Лоджия", area: +(unit.area * 0.06).toFixed(1) },
    ];
  }
  return [
    { name: "Гостиная", area: +(unit.area * 0.27).toFixed(1) },
    { name: "Кухня-столовая", area: +(unit.area * 0.17).toFixed(1) },
    { name: "Мастер-спальня", area: +(unit.area * 0.18).toFixed(1) },
    { name: "Спальня 2", area: +(unit.area * 0.14).toFixed(1) },
    { name: "Гардеробная", area: +(unit.area * 0.07).toFixed(1) },
    { name: "Два санузла", area: +(unit.area * 0.10).toFixed(1) },
    { name: "Лоджия", area: +(unit.area * 0.07).toFixed(1) },
  ];
}

const CompassRose: React.FC = () => (
  <svg className="o2-compass" viewBox="0 0 84 84" width="76" height="76" aria-hidden="true">
    <circle cx="42" cy="42" r="24" fill="none" stroke="#F5F5F7" strokeWidth="1" strokeOpacity="0.25" />
    <polygon points="42,14 46,42 42,48 38,42" fill="#F5F5F7" />
    <polygon points="42,70 46,42 42,36 38,42" fill="rgba(255,255,255,0.2)" />
    <text x="42" y="10" textAnchor="middle" fill="#9CA3AF" fontSize="9" fontWeight="600">С</text>
    <text x="42" y="81" textAnchor="middle" fill="#9CA3AF" fontSize="9" fontWeight="600">Ю</text>
    <text x="77" y="45" textAnchor="middle" fill="#9CA3AF" fontSize="9" fontWeight="600">В</text>
    <text x="7" y="45" textAnchor="middle" fill="#9CA3AF" fontSize="9" fontWeight="600">З</text>
  </svg>
);

const IndividualUnitBlueprint: React.FC<{ unit: Unit }> = ({ unit }) => {
  const rooms = getRoomBreakdown(unit);
  return (
    <svg viewBox="0 0 680 440" className="unit-cad-svg" role="img" aria-label={`Планировка квартиры ${unit.code}`}>
      <rect width="680" height="440" fill="#FFFFFF" rx="4" />
      {/* Outer CAD walls */}
      <rect x="70" y="54" width="540" height="332" fill="#F5F5F3" stroke="#111111" strokeWidth="7" />
      {/* Balcony */}
      <rect x="70" y="24" width="220" height="30" fill="#FFFFFF" stroke="#9CA3AF" strokeWidth="1.5" />
      <text x="180" y="43" textAnchor="middle" fill="#555550" fontSize="11">Лоджия · {rooms[rooms.length - 1].area} м²</text>

      {/* Interior walls */}
      <line x1="330" y1="54" x2="330" y2="270" stroke="#111111" strokeWidth="3.5" />
      <line x1="70" y1="270" x2="450" y2="270" stroke="#111111" strokeWidth="3.5" />
      <line x1="450" y1="270" x2="450" y2="386" stroke="#111111" strokeWidth="3.5" />
      {unit.rooms >= 2 && <line x1="470" y1="54" x2="470" y2="270" stroke="#9CA3AF" strokeWidth="2" />}

      {/* Door swing arcs */}
      <path d="M292 270 A34 34 0 0 1 326 236" fill="none" stroke="#9CA3AF" strokeWidth="1.2" strokeDasharray="3 3" />
      <path d="M450 310 A34 34 0 0 1 484 344" fill="none" stroke="#9CA3AF" strokeWidth="1.2" strokeDasharray="3 3" />

      {/* Room labels + areas */}
      <text x="200" y="156" textAnchor="middle" fill="#111111" fontSize="15" fontWeight="600">{rooms[0].name}</text>
      <text x="200" y="178" textAnchor="middle" fill="#1D4D3B" fontSize="14" fontWeight="700">{rooms[0].area} м²</text>

      <text x={unit.rooms >= 2 ? 400 : 470} y="156" textAnchor="middle" fill="#111111" fontSize="14" fontWeight="600">{rooms[1].name}</text>
      <text x={unit.rooms >= 2 ? 400 : 470} y="178" textAnchor="middle" fill="#1D4D3B" fontSize="13" fontWeight="700">{rooms[1].area} м²</text>

      {unit.rooms >= 2 && rooms[2] && (
        <>
          <text x="540" y="156" textAnchor="middle" fill="#111111" fontSize="13" fontWeight="600">{rooms[2].name}</text>
          <text x="540" y="178" textAnchor="middle" fill="#1D4D3B" fontSize="13" fontWeight="700">{rooms[2].area} м²</text>
        </>
      )}

      <text x="260" y="330" textAnchor="middle" fill="#555550" fontSize="13" fontWeight="500">{rooms[unit.rooms >= 2 ? 3 : 2]?.name || "Холл"}</text>
      <text x="260" y="348" textAnchor="middle" fill="#555550" fontSize="12">{rooms[unit.rooms >= 2 ? 3 : 2]?.area || 6.4} м²</text>

      <text x="530" y="330" textAnchor="middle" fill="#555550" fontSize="13" fontWeight="500">Санузел</text>
      <text x="530" y="348" textAnchor="middle" fill="#555550" fontSize="12">{rooms[rooms.length - 2]?.area || 5.2} м²</text>

      {/* Dimension ticks */}
      <text x="340" y="416" textAnchor="middle" fill="#555550" fontSize="11" fontFamily="monospace">
        Общая площадь: {unit.area} м² · Высота потолков: 3.10 м
      </text>
    </svg>
  );
};

export const PublicViewer: React.FC<Props> = ({
  data,
  onDataChange,
  notify,
  shortlistIds = [],
  onToggleShortlist,
  externalFilterRooms,
  externalFilterMaxPrice,
  externalFilterBuilding,
  hideFacadeTopBar = false,
}) => {
  const { project } = data;
  const facadeArtboard = data.artboards.find((a) => a.kind === "masterplan") || data.artboards[0];
  const floorArtboards = data.artboards.filter((a) => a.kind === "floor").sort((a, b) => a.floor_number - b.floor_number);

  const [step, setStep] = useState<Step>("facade");
  const [activeFloorId, setActiveFloorId] = useState<string>(floorArtboards[0]?.id || "");
  const [hoveredFloorNum, setHoveredFloorNum] = useState<number | null>(null);
  const [hoveredUnitId, setHoveredUnitId] = useState<string | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [unitTab, setUnitTab] = useState<"3d" | "cad" | "rooms" | "estimate">("3d");
  const [attachedEstimate, setAttachedEstimate] = useState<EstimateSummary | null>(null);
  const [showBookingModal, setShowBookingModal] = useState(false);

  // Smart filters overlay (F1) + Floor zoom (D1)
  const [localFilterRooms, setFilterRooms] = useState<number>(0);
  const [localFilterMaxPrice, setFilterMaxPrice] = useState<number>(0);
  const filterRooms = externalFilterRooms !== undefined ? externalFilterRooms : localFilterRooms;
  const filterMaxPrice = externalFilterMaxPrice !== undefined ? externalFilterMaxPrice : localFilterMaxPrice;
  const filterBuilding = externalFilterBuilding || "all";
  const [floorZoom, setFloorZoom] = useState<number>(1);

  const [clientName, setClientName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [reserveNow, setReserveNow] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const unitMap = new Map(data.units.map((u) => [u.id, u]));
  const activeFloor = floorArtboards.find((a) => a.id === activeFloorId) || floorArtboards[0];
  const hoveredUnit = hoveredUnitId ? unitMap.get(hoveredUnitId) || null : null;
  const selectedUnit = selectedUnitId ? unitMap.get(selectedUnitId) || null : null;

  const hasActiveFilter = filterRooms > 0 || filterMaxPrice > 0 || filterBuilding !== "all";
  function matchesFilter(u: Unit): boolean {
    if (filterRooms > 0 && u.rooms !== filterRooms) return false;
    if (filterMaxPrice > 0 && u.price > filterMaxPrice) return false;
    if (filterBuilding !== "all" && u.building !== filterBuilding) return false;
    return true;
  }

  const totalMatchingAvailable = data.units.filter((u) => u.status === "available" && matchesFilter(u)).length;

  function getFreeCountForFloor(floorNum: number): number {
    return data.units.filter((u) => u.floor === floorNum && u.status === "available" && matchesFilter(u)).length;
  }

  async function handleBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedUnit || !clientName.trim() || !phone.trim()) return;
    setSubmitting(true);
    try {
      const res = await api.submitPublicLead(project.slug, {
        client_name: clientName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        unit_id: selectedUnit.id,
        budget: attachedEstimate ? attachedEstimate.totalUsd : selectedUnit.price,
        source: attachedEstimate ? "Калькулятор сметы" : "Встроенный виджет",
        notes: attachedEstimate
          ? attachedEstimate.notesText
          : `Заявка с планировки кв. ${selectedUnit.code} (${selectedUnit.floor} этаж)`,
        reserve_unit: selectedUnit.status === "available" && reserveNow,
      });
      onDataChange(res);
      setShowBookingModal(false);
      setAttachedEstimate(null);
      setClientName("");
      setPhone("");
      setEmail("");
      notify(`Заявка по кв. ${selectedUnit.code} принята!`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось отправить заявку");
    } finally {
      setSubmitting(false);
    }
  }

  if (step === "facade" && facadeArtboard) {
    const facadeShapes = data.shapes.filter((s) => s.artboard_id === facadeArtboard.id && s.visible);

    return (
      <div className="o2-facade-screen stage-enter">
        <img src={facadeArtboard.image_url} alt={facadeArtboard.name} className="o2-facade-bg" draggable={false} />
        <div className="o2-facade-vignette" aria-hidden="true" />

        {!hideFacadeTopBar && (
          <div className="o2-facade-top">
            <div className="o2-project-badge">{project.name}</div>
            <div className="o2-smart-bar" role="group" aria-label="Умный фильтр по фасаду">
              {[0, 1, 2, 3].map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`o2-sb-pill ${filterRooms === r ? "active" : ""}`}
                  onClick={() => setFilterRooms(r)}
                >
                  {r === 0 ? "Все" : `${r}К`}
                </button>
              ))}
              <select
                className="o2-sb-select"
                aria-label="Бюджет"
                value={filterMaxPrice}
                onChange={(e) => setFilterMaxPrice(Number(e.target.value))}
              >
                <option value={0}>Любой бюджет</option>
                <option value={75000}>До $75 000</option>
                <option value={105000}>До $105 000</option>
                <option value={145000}>До $145 000</option>
              </select>
              <span className="o2-sb-count mono">Подходит: {totalMatchingAvailable}</span>
            </div>
          </div>
        )}

        <svg
          viewBox={`0 0 ${facadeArtboard.width} ${facadeArtboard.height}`}
          preserveAspectRatio="xMidYMid slice"
          className="o2-facade-svg"
        >
          {facadeShapes.map((s) => {
            const targetFloor = data.artboards.find((a) => a.id === s.target_artboard_id);
            const flNum = targetFloor?.floor_number || 0;
            const isHot = hoveredFloorNum === flNum;
            const floorMatches = getFreeCountForFloor(flNum);
            const isDimmed = hasActiveFilter && floorMatches === 0;
            const polyStr = s.points.map(([x, y]) => `${x},${y}`).join(" ");

            return (
              <polygon
                key={s.id}
                points={polyStr}
                className={`o2-floor-band ${isHot ? "hot" : ""} ${isDimmed ? "is-dimmed" : ""}`}
                onMouseEnter={() => setHoveredFloorNum(flNum)}
                onMouseLeave={() => setHoveredFloorNum(null)}
                onClick={() => {
                  if (s.target_artboard_id) {
                    setActiveFloorId(s.target_artboard_id);
                    setHoveredFloorNum(null);
                    setStep("floor");
                  }
                }}
              />
            );
          })}
        </svg>

        <div className={`o2-floor-float ${hoveredFloorNum ? "show" : ""}`}>
          <div className="o2-ff-block">
            <span className="o2-ff-label">Этаж</span>
            <strong className="o2-ff-val">{hoveredFloorNum ?? "—"}</strong>
          </div>
          <div className="o2-ff-div" />
          <div className="o2-ff-block">
            <span className="o2-ff-label">В продаже</span>
            <strong className="o2-ff-val emerald">
              {hoveredFloorNum ? getFreeCountForFloor(hoveredFloorNum) : "—"}
            </strong>
          </div>
        </div>

        <div className="o2-facade-foot">
          <div className="o2-facade-meta">
            <span>Этажей: {project.floors_count}</span>
            <span>·</span>
            <span>Сдача: {project.delivery_date}</span>
            <span>·</span>
            <span>Свободно квартир: {data.units.filter((u) => u.status === "available").length}</span>
          </div>
          {floorArtboards.length > 0 && (
            <div className="o2-facade-floors" role="group" aria-label="Выбор этажа">
              <span className="o2-ff-bar-label">Этажи:</span>
              {floorArtboards.map((fl) => {
                const freeCount = getFreeCountForFloor(fl.floor_number);
                const isHot = hoveredFloorNum === fl.floor_number;
                return (
                  <button
                    key={fl.id}
                    type="button"
                    className={`o2-facade-floor-btn ${isHot ? "hot" : ""}`}
                    onMouseEnter={() => setHoveredFloorNum(fl.floor_number)}
                    onMouseLeave={() => setHoveredFloorNum(null)}
                    onFocus={() => setHoveredFloorNum(fl.floor_number)}
                    onBlur={() => setHoveredFloorNum(null)}
                    onClick={() => {
                      setActiveFloorId(fl.id);
                      setHoveredFloorNum(null);
                      setStep("floor");
                    }}
                  >
                    <span>{fl.floor_number} эт.</span>
                    <small className="mono">{freeCount}</small>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (step === "floor" && activeFloor) {
    const floorShapes = data.shapes.filter((s) => s.artboard_id === activeFloor.id && s.visible);

    return (
      <div className="o2-floor-screen stage-enter">
        <header className="o2-floor-header">
          <button
            type="button"
            className="o2-back-btn green"
            onClick={() => {
              setStep("facade");
              setHoveredUnitId(null);
              setFloorZoom(1);
            }}
          >
            <ArrowLeft size={15} /> К выбору этажа
          </button>

          <div className="o2-floor-switcher">
            <span className="o2-fs-label">Этажи</span>
            <div className="o2-fs-pills">
              {floorArtboards.map((fl) => (
                <button
                  key={fl.id}
                  type="button"
                  className={`o2-fs-pill ${fl.id === activeFloor.id ? "active" : ""}`}
                  onClick={() => {
                    setActiveFloorId(fl.id);
                    setHoveredUnitId(null);
                  }}
                >
                  {fl.floor_number}
                </button>
              ))}
            </div>
          </div>

          <div className="o2-zoom-bar" aria-label="Масштаб плана">
            <button type="button" onClick={() => setFloorZoom((z) => Math.max(1, +(z - 0.2).toFixed(1)))} title="Уменьшить">
              <ZoomOut size={14} />
            </button>
            <span className="mono">{Math.round(floorZoom * 100)}%</span>
            <button type="button" onClick={() => setFloorZoom((z) => Math.min(1.8, +(z + 0.2).toFixed(1)))} title="Увеличить">
              <ZoomIn size={14} />
            </button>
            {floorZoom > 1 && (
              <button type="button" onClick={() => setFloorZoom(1)} title="Сбросить масштаб">
                <RotateCcw size={13} />
              </button>
            )}
          </div>
        </header>

        <div className="o2-floor-body">
          <div className="o2-floor-canvas-area">
            <div
              className="o2-blueprint-frame"
              style={{
                aspectRatio: `${activeFloor.width} / ${activeFloor.height}`,
                transform: `scale(${floorZoom})`,
                transformOrigin: "center center",
              }}
            >
              <img src={activeFloor.image_url} alt={activeFloor.name} className="o2-blueprint-img" draggable={false} />
              <svg viewBox={`0 0 ${activeFloor.width} ${activeFloor.height}`} preserveAspectRatio="none" className="o2-blueprint-svg">
                {floorShapes.map((s) => {
                  const u = s.unit_id ? unitMap.get(s.unit_id) : null;
                  if (!u || s.points.length === 0) return null;
                  const polyStr = s.points.map(([x, y]) => `${x},${y}`).join(" ");
                  const cx = s.points.reduce((a, p) => a + p[0], 0) / s.points.length;
                  const cy = s.points.reduce((a, p) => a + p[1], 0) / s.points.length;
                  const isSold = u.status === "sold";
                  const isReserved = u.status === "reserved";
                  const isDimmed = hasActiveFilter && !matchesFilter(u);
                  const badgeColor = isSold ? "#64748B" : isReserved ? "#D4A853" : u.rooms >= 3 ? "#090A0D" : "#22C55E";

                  return (
                    <g
                      key={s.id}
                      className={`o2-apt-poly status-${u.status} ${isDimmed ? "is-dimmed" : ""}`}
                      onMouseEnter={() => setHoveredUnitId(u.id)}
                      onMouseLeave={() => setHoveredUnitId(null)}
                      onClick={() => {
                        if (isSold) return;
                        setSelectedUnitId(u.id);
                        setReserveNow(u.status === "available");
                        setUnitTab("3d");
                        setStep("unit");
                      }}
                    >
                      <polygon points={polyStr} />
                      <circle cx={cx} cy={cy - 4} r={19} fill={badgeColor} stroke="#FFFFFF" strokeWidth="2.5" />
                      <text x={cx} y={cy + 1} textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="700" pointerEvents="none">
                        {u.rooms}
                      </text>
                      <rect
                        x={cx - 58}
                        y={cy + 20}
                        width={116}
                        height={22}
                        rx={3}
                        fill="rgba(255, 255, 255, 0.94)"
                        stroke="rgba(17, 24, 39, 0.14)"
                        strokeWidth="1"
                        pointerEvents="none"
                      />
                      <text x={cx} y={cy + 35} textAnchor="middle" fill="#14161A" fontSize="11.5" fontWeight="600" pointerEvents="none">
                        {u.code} · {u.area} м²
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          <aside className="o2-floor-sidebar">
            <CompassRose />
            <div className="o2-sun-card">
              <div className="o2-sun-top">
                <Sun size={14} />
                <strong>{hoveredUnit ? `Окна: ${hoveredUnit.orientation || "Юг"}` : "Ориентация и вид"}</strong>
              </div>
              <p>{hoveredUnit ? hoveredUnit.view_label || hoveredUnit.notes : "Наведите на квартиру, чтобы увидеть солнечную сторону и вид из окон"}</p>
            </div>
            <div className="o2-metrics-stack">
              <div className="o2-metric-row"><span>Подъезд</span><strong>{hoveredUnit ? hoveredUnit.building : "—"}</strong></div>
              <div className="o2-metric-row"><span>№ квартиры</span><strong>{hoveredUnit ? hoveredUnit.code : "—"}</strong></div>
              <div className="o2-metric-row"><span>Площадь</span><strong>{hoveredUnit ? `${hoveredUnit.area} м²` : "—"}</strong></div>
              <div className="o2-metric-row"><span>Комнат</span><strong>{hoveredUnit ? hoveredUnit.rooms : "—"}</strong></div>
              <div className="o2-metric-row"><span>Стоимость</span><strong>{hoveredUnit ? formatMoney(hoveredUnit.price) : "—"}</strong></div>
              <div className="o2-metric-row subtle"><span>Сдача проекта</span><strong>{project.delivery_date}</strong></div>
            </div>
            <div className="o2-legend">
              <div><span className="dot" style={{ background: "#22C55E" }} /> Доступно к продаже</div>
              <div><span className="dot" style={{ background: "#D4A853" }} /> Забронировано</div>
              <div><span className="dot" style={{ background: "#64748B" }} /> Продано</div>
            </div>
            <div className="o2-address">Адрес: {project.address}</div>
          </aside>
        </div>
      </div>
    );
  }

  if (step === "unit" && selectedUnit) {
    const breakdown = getRoomBreakdown(selectedUnit);
    const wingIdx = Number(selectedUnit.code.slice(-1)) || 1;

    const isShortlisted = shortlistIds.includes(selectedUnit.id);

    return (
      <div className="o2-unit-screen stage-enter">
        <header className="o2-unit-header">
          <button type="button" className="o2-back-btn gold" onClick={() => setStep("floor")}>
            <ArrowLeft size={15} /> Назад к этажу {selectedUnit.floor}
          </button>

          <div className="o2-unit-tabs">
            <button type="button" className={`o2-utab ${unitTab === "3d" ? "active" : ""}`} onClick={() => setUnitTab("3d")}>
              3D-вид
            </button>
            <button type="button" className={`o2-utab ${unitTab === "cad" ? "active" : ""}`} onClick={() => setUnitTab("cad")}>
              План с размерами
            </button>
            <button type="button" className={`o2-utab ${unitTab === "rooms" ? "active" : ""}`} onClick={() => setUnitTab("rooms")}>
              Площади комнат
            </button>
            <button type="button" className={`o2-utab ${unitTab === "estimate" ? "active" : ""}`} onClick={() => setUnitTab("estimate")}>
              Смета и ремонт
            </button>
          </div>

          <span className="muted small">{project.name}</span>
        </header>

        <div className="o2-unit-body">
          <div className="o2-unit-visual-col">
            <div className="o2-unit-stage">
              {unitTab === "3d" ? (
                <img src="/unit-3d.jpg" alt={`3D планировка квартиры ${selectedUnit.code}`} className="unit-3d-img" />
              ) : unitTab === "cad" ? (
                <IndividualUnitBlueprint unit={selectedUnit} />
              ) : unitTab === "estimate" ? (
                <EstimateCalculator
                  project={project}
                  selectedUnit={selectedUnit}
                  compact
                  onAttachToLead={(summary) => {
                    setAttachedEstimate(summary);
                    setReserveNow(selectedUnit.status === "available");
                    setShowBookingModal(true);
                  }}
                />
              ) : (
                <div className="o2-explication">
                  <h3>Площади комнат — Кв. {selectedUnit.code}</h3>
                  <div className="o2-exp-grid">
                    {breakdown.map((r) => (
                      <div key={r.name} className="o2-exp-row">
                        <span>{r.name}</span>
                        <strong className="mono">{r.area} м²</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="o2-keyplan">
              <CompassRose />
              <div className="o2-keyplan-map">
                <svg viewBox="0 0 180 110" width="160" height="98">
                  <rect x="20" y="14" width="66" height="36" rx="4" fill={wingIdx === 1 ? "#F5F5F7" : "rgba(255,255,255,0.08)"} stroke="rgba(255,255,255,0.2)" />
                  <rect x="92" y="14" width="66" height="36" rx="4" fill={wingIdx === 2 ? "#F5F5F7" : "rgba(255,255,255,0.08)"} stroke="rgba(255,255,255,0.2)" />
                  <rect x="20" y="56" width="66" height="36" rx="4" fill={wingIdx === 3 ? "#F5F5F7" : "rgba(255,255,255,0.08)"} stroke="rgba(255,255,255,0.2)" />
                  <rect x="92" y="56" width="66" height="36" rx="4" fill={wingIdx === 4 ? "#F5F5F7" : "rgba(255,255,255,0.08)"} stroke="rgba(255,255,255,0.2)" />
                </svg>
                <span className="o2-street">{project.address}</span>
              </div>
            </div>
          </div>

          <aside className="o2-unit-summary">
            <div className="o2-us-head">
              <span className="o2-room-circle">{selectedUnit.rooms}</span>
              <div>
                <span className="o2-us-kicker">{project.name}</span>
                <h1>Квартира № {selectedUnit.code}</h1>
              </div>
            </div>

            <div className="o2-us-status" style={{ color: STATUS_META[selectedUnit.status].color }}>
              ● {STATUS_META[selectedUnit.status].label}
            </div>

            <div className="o2-us-grid">
              <div><span>Подъезд</span><strong>{selectedUnit.building}</strong></div>
              <div><span>Этаж</span><strong>{selectedUnit.floor} из {project.floors_count}</strong></div>
              <div><span>Площадь</span><strong>{selectedUnit.area} м²</strong></div>
              <div><span>Комнат</span><strong>{selectedUnit.rooms}</strong></div>
            </div>

            <div className="o2-us-price-box">
              <span>Стоимость квартиры</span>
              <strong className="mono">{formatMoney(selectedUnit.price)}</strong>
              <small className="mono">{formatMoney(selectedUnit.price_per_m2)} / м²</small>
            </div>

            {selectedUnit.view_label && (
              <div className="o2-sun-card">
                <div className="o2-sun-top">
                  <Sun size={14} />
                  <strong>Окна: {selectedUnit.orientation || "Юг"}</strong>
                </div>
                <p>{selectedUnit.view_label}</p>
              </div>
            )}

            {selectedUnit.notes && <p className="o2-us-notes">{selectedUnit.notes}</p>}

            {onToggleShortlist && (
              <button
                type="button"
                className={`o2-outline-cta ${isShortlisted ? "active-heart" : ""}`}
                onClick={() => onToggleShortlist(selectedUnit.id)}
              >
                <Heart size={15} fill={isShortlisted ? "currentColor" : "none"} />
                {isShortlisted ? "В подборке сравнения" : "Добавить в сравнение"}
              </button>
            )}

            <button
              type="button"
              className="o2-outline-cta"
              onClick={() => setUnitTab(unitTab === "estimate" ? "3d" : "estimate")}
            >
              <Calculator size={15} /> {unitTab === "estimate" ? "Вернуться к 3D-виду" : "Рассчитать смету и ремонт"}
            </button>

            <button
              type="button"
              className="o2-gold-cta"
              onClick={() => {
                setAttachedEstimate(null);
                setReserveNow(selectedUnit.status === "available");
                setShowBookingModal(true);
              }}
            >
              Оставить заявку
            </button>
          </aside>
        </div>

        {showBookingModal && (
          <div className="o2-modal-bg" onClick={() => setShowBookingModal(false)}>
            <form className="o2-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleBooking}>
              <button type="button" className="o2-modal-close" onClick={() => setShowBookingModal(false)} aria-label="Закрыть">
                <X size={18} />
              </button>
              <span className="o2-m-sub">Жилой комплекс</span>
              <h2 className="o2-m-title">{project.name}</h2>

              <div className="o2-m-specs">
                <div><span>Этаж</span><strong>{selectedUnit.floor}</strong></div>
                <div><span>№</span><strong>{selectedUnit.code}</strong></div>
                <div><span>Комнат</span><strong>{selectedUnit.rooms}</strong></div>
                <div><span>Площадь</span><strong>{selectedUnit.area} м²</strong></div>
              </div>

              {attachedEstimate && (
                <div className="o2-m-est-badge">
                  <strong>Смета прикреплена: {formatMoney(attachedEstimate.totalUsd)}</strong>
                  <span>{attachedEstimate.finishLabel} · {attachedEstimate.paymentLabel}</span>
                </div>
              )}

              <div className="o2-m-fields">
                <input required placeholder="Ваше имя *" value={clientName} onChange={(e) => setClientName(e.target.value)} />
                <input required placeholder="Телефон (+996 ...) *" value={phone} onChange={(e) => setPhone(e.target.value)} />
                <input type="email" placeholder="E-mail (необязательно)" value={email} onChange={(e) => setEmail(e.target.value)} />
                {selectedUnit.status === "available" && (
                  <label className="o2-m-check">
                    <input type="checkbox" checked={reserveNow} onChange={(e) => setReserveNow(e.target.checked)} />
                    <span>Забронировать квартиру сразу в системе продаж</span>
                  </label>
                )}
              </div>

              <button type="submit" className="o2-m-submit" disabled={submitting}>
                {submitting ? "Отправка..." : "Отправить заявку"}
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="loading-box">
      <Compass size={20} /> Загрузка планов...
    </div>
  );
};
