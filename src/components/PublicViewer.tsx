import React, { useState } from "react";
import { ArrowLeft, Compass, Settings2, X } from "lucide-react";
import { api } from "../api";
import { formatMoney, STATUS_META, type AppState, type Unit } from "../types";

interface Props {
  state: AppState;
  onStateChange: (next: AppState) => void;
  notify: (msg: string) => void;
  onOpenAdmin: () => void;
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
    <circle cx="42" cy="42" r="24" fill="none" stroke="#CFA255" strokeWidth="1" strokeOpacity="0.45" />
    <polygon points="42,14 46,42 42,48 38,42" fill="#CFA255" />
    <polygon points="42,70 46,42 42,36 38,42" fill="#E5DEC9" />
    <text x="42" y="10" textAnchor="middle" fill="#8C7B5B" fontSize="9" fontWeight="600">С</text>
    <text x="42" y="81" textAnchor="middle" fill="#8C7B5B" fontSize="9" fontWeight="600">Ю</text>
    <text x="77" y="45" textAnchor="middle" fill="#8C7B5B" fontSize="9" fontWeight="600">В</text>
    <text x="7" y="45" textAnchor="middle" fill="#8C7B5B" fontSize="9" fontWeight="600">З</text>
  </svg>
);

const IndividualUnitBlueprint: React.FC<{ unit: Unit }> = ({ unit }) => {
  const rooms = getRoomBreakdown(unit);
  return (
    <svg viewBox="0 0 680 440" className="unit-cad-svg" role="img" aria-label={`Планировка квартиры ${unit.code}`}>
      <rect width="680" height="440" fill="#FFFFFF" rx="12" />
      {/* Outer CAD walls */}
      <rect x="70" y="54" width="540" height="332" fill="#FCFBF9" stroke="#181A1F" strokeWidth="7" />
      {/* Balcony */}
      <rect x="70" y="24" width="220" height="30" fill="#F4F3EE" stroke="#9CA3AF" strokeWidth="1.5" />
      <text x="180" y="43" textAnchor="middle" fill="#6B7280" fontSize="11">Лоджия · {rooms[rooms.length - 1].area} м²</text>

      {/* Interior walls */}
      <line x1="330" y1="54" x2="330" y2="270" stroke="#181A1F" strokeWidth="3.5" />
      <line x1="70" y1="270" x2="450" y2="270" stroke="#181A1F" strokeWidth="3.5" />
      <line x1="450" y1="270" x2="450" y2="386" stroke="#181A1F" strokeWidth="3.5" />
      {unit.rooms >= 2 && <line x1="470" y1="54" x2="470" y2="270" stroke="#9CA3AF" strokeWidth="2" />}

      {/* Door swing arcs */}
      <path d="M292 270 A34 34 0 0 1 326 236" fill="none" stroke="#9CA3AF" strokeWidth="1.2" strokeDasharray="3 3" />
      <path d="M450 310 A34 34 0 0 1 484 344" fill="none" stroke="#9CA3AF" strokeWidth="1.2" strokeDasharray="3 3" />

      {/* Room labels + areas */}
      <text x="200" y="156" textAnchor="middle" fill="#181A1F" fontSize="15" fontWeight="600">{rooms[0].name}</text>
      <text x="200" y="178" textAnchor="middle" fill="#CFA255" fontSize="14" fontWeight="700">{rooms[0].area} м²</text>

      <text x={unit.rooms >= 2 ? 400 : 470} y="156" textAnchor="middle" fill="#181A1F" fontSize="14" fontWeight="600">{rooms[1].name}</text>
      <text x={unit.rooms >= 2 ? 400 : 470} y="178" textAnchor="middle" fill="#CFA255" fontSize="13" fontWeight="700">{rooms[1].area} м²</text>

      {unit.rooms >= 2 && rooms[2] && (
        <>
          <text x="540" y="156" textAnchor="middle" fill="#181A1F" fontSize="13" fontWeight="600">{rooms[2].name}</text>
          <text x="540" y="178" textAnchor="middle" fill="#CFA255" fontSize="13" fontWeight="700">{rooms[2].area} м²</text>
        </>
      )}

      <text x="260" y="330" textAnchor="middle" fill="#4B5563" fontSize="13" fontWeight="500">{rooms[unit.rooms >= 2 ? 3 : 2]?.name || "Холл"}</text>
      <text x="260" y="348" textAnchor="middle" fill="#8C7B5B" fontSize="12">{rooms[unit.rooms >= 2 ? 3 : 2]?.area || 6.4} м²</text>

      <text x="530" y="330" textAnchor="middle" fill="#4B5563" fontSize="13" fontWeight="500">Санузел</text>
      <text x="530" y="348" textAnchor="middle" fill="#8C7B5B" fontSize="12">{rooms[rooms.length - 2]?.area || 5.2} м²</text>

      {/* Dimension ticks */}
      <text x="340" y="416" textAnchor="middle" fill="#9CA3AF" fontSize="11" fontFamily="monospace">
        ОБЩАЯ ПЛОЩАДЬ: {unit.area} м² · ВЫСОТА ПОТОЛКОВ: 3.10 м
      </text>
    </svg>
  );
};

export const PublicViewer: React.FC<Props> = ({ state, onStateChange, notify, onOpenAdmin }) => {
  const facadeArtboard = state.artboards.find((a) => a.kind === "masterplan") || state.artboards[0];
  const floorArtboards = state.artboards.filter((a) => a.kind === "floor").sort((a, b) => a.floor_number - b.floor_number);

  const [step, setStep] = useState<Step>("facade");
  const [activeFloorId, setActiveFloorId] = useState<string>(floorArtboards[0]?.id || "");
  const [hoveredFloorNum, setHoveredFloorNum] = useState<number | null>(null);
  const [hoveredUnitId, setHoveredUnitId] = useState<string | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [unitTab, setUnitTab] = useState<"cad" | "rooms">("cad");
  const [showBookingModal, setShowBookingModal] = useState(false);

  // Booking form state
  const [clientName, setClientName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [reserveNow, setReserveNow] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const unitMap = new Map(state.units.map((u) => [u.id, u]));
  const activeFloor = floorArtboards.find((a) => a.id === activeFloorId) || floorArtboards[0];
  const hoveredUnit = hoveredUnitId ? unitMap.get(hoveredUnitId) || null : null;
  const selectedUnit = selectedUnitId ? unitMap.get(selectedUnitId) || null : null;

  function getFreeCountForFloor(floorNum: number): number {
    return state.units.filter((u) => u.floor === floorNum && u.status === "available").length;
  }

  async function handleBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedUnit || !clientName.trim() || !phone.trim()) return;
    setSubmitting(true);
    try {
      const res = await api.createDeal({
        client_name: clientName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        unit_id: selectedUnit.id,
        stage: reserveNow && selectedUnit.status === "available" ? "reserved" : "new",
        budget: selectedUnit.price,
        source: "Витрина ЖК",
        notes: `Заявка с планировки кв. ${selectedUnit.code} (${selectedUnit.floor} этаж)`,
        reserve_unit: reserveNow,
      });
      onStateChange(res);
      setShowBookingModal(false);
      setClientName("");
      setPhone("");
      setEmail("");
      notify(`Заявка по кв. ${selectedUnit.code} принята и передана в CRM`);
    } finally {
      setSubmitting(false);
    }
  }

  // =========================================================================
  // STEP 1 — FULL-VIEWPORT PHOTOREALISTIC FACADE (o2.kg style)
  // =========================================================================
  if (step === "facade" && facadeArtboard) {
    const facadeShapes = state.shapes.filter((s) => s.artboard_id === facadeArtboard.id && s.visible);

    return (
      <div className="o2-facade-screen">
        <img src={facadeArtboard.image_url} alt={facadeArtboard.name} className="o2-facade-bg" draggable={false} />
        <div className="o2-facade-vignette" aria-hidden="true" />

        {/* Minimal Floating Header Chrome */}
        <div className="o2-facade-top">
          <div className="o2-project-badge">ЖК «АЛА-ТОО»</div>
          <p className="o2-facade-hint">Наведите мышкой и нажмите на выбранный этаж</p>
          <button type="button" className="o2-admin-pill" onClick={onOpenAdmin}>
            <Settings2 size={14} /> CRM · Редактор
          </button>
        </div>

        {/* Exact SVG Floor Bands Overlay */}
        <svg
          viewBox={`0 0 ${facadeArtboard.width} ${facadeArtboard.height}`}
          preserveAspectRatio="xMidYMid slice"
          className="o2-facade-svg"
        >
          {facadeShapes.map((s) => {
            const targetFloor = state.artboards.find((a) => a.id === s.target_artboard_id);
            const flNum = targetFloor?.floor_number || 0;
            const isHot = hoveredFloorNum === flNum;
            const polyStr = s.points.map(([x, y]) => `${x},${y}`).join(" ");

            return (
              <polygon
                key={s.id}
                points={polyStr}
                className={`o2-floor-band ${isHot ? "hot" : ""}`}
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

        {/* Crisp White Floating Floor Info Card (appears on hover) */}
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

        {/* Bottom-Left Subtle Complex Specs */}
        <div className="o2-facade-foot">
          <span>Этажей: 6</span>
          <span>·</span>
          <span>Сдача: IV квартал 2026</span>
          <span>·</span>
          <span>Свободно квартир: {state.units.filter((u) => u.status === "available").length}</span>
        </div>
      </div>
    );
  }

  // =========================================================================
  // STEP 2 — PURE-WHITE ARCHITECTURAL FLOOR PLAN (o2.kg style)
  // =========================================================================
  if (step === "floor" && activeFloor) {
    const floorShapes = state.shapes.filter((s) => s.artboard_id === activeFloor.id && s.visible);

    return (
      <div className="o2-floor-screen">
        {/* Top Navigation Row */}
        <header className="o2-floor-header">
          <button
            type="button"
            className="o2-back-btn green"
            onClick={() => {
              setStep("facade");
              setHoveredUnitId(null);
            }}
          >
            <ArrowLeft size={15} /> К выбору этажа
          </button>

          {/* Horizontal Floor Switcher */}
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

          <button type="button" className="o2-admin-pill light" onClick={onOpenAdmin}>
            <Settings2 size={14} /> CRM · Редактор
          </button>
        </header>

        {/* Main White Blueprint + Right Info Sidebar */}
        <div className="o2-floor-body">
          <div className="o2-floor-canvas-area">
            <div className="o2-blueprint-frame">
              <img src={activeFloor.image_url} alt={activeFloor.name} className="o2-blueprint-img" draggable={false} />
              <svg viewBox="0 0 1000 640" preserveAspectRatio="none" className="o2-blueprint-svg">
                {floorShapes.map((s) => {
                  const u = s.unit_id ? unitMap.get(s.unit_id) : null;
                  if (!u) return null;
                  const polyStr = s.points.map(([x, y]) => `${x},${y}`).join(" ");
                  const cx = s.points.reduce((a, p) => a + p[0], 0) / s.points.length;
                  const cy = s.points.reduce((a, p) => a + p[1], 0) / s.points.length;
                  const isSold = u.status === "sold";
                  const isReserved = u.status === "reserved";
                  const badgeColor = isSold ? "#94A3B8" : isReserved ? "#CFA255" : u.rooms >= 3 ? "#2563EB" : "#1E7E5A";

                  return (
                    <g
                      key={s.id}
                      className={`o2-apt-poly status-${u.status}`}
                      onMouseEnter={() => setHoveredUnitId(u.id)}
                      onMouseLeave={() => setHoveredUnitId(null)}
                      onClick={() => {
                        if (isSold) return;
                        setSelectedUnitId(u.id);
                        setUnitTab("cad");
                        setStep("unit");
                      }}
                    >
                      <polygon points={polyStr} />
                      <circle cx={cx} cy={cy} r={19} fill={badgeColor} stroke="#FFFFFF" strokeWidth="2.5" />
                      <text x={cx} y={cy + 5} textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="700" pointerEvents="none">
                        {u.rooms}
                      </text>
                      <text x={cx} y={cy + 36} textAnchor="middle" fill="#374151" fontSize="12" fontWeight="600" pointerEvents="none">
                        {u.code} · {u.area} м²
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Right Architectural Sidebar */}
          <aside className="o2-floor-sidebar">
            <CompassRose />

            <div className="o2-metrics-stack">
              <div className="o2-metric-row">
                <span>Подъезд</span>
                <strong>{hoveredUnit ? hoveredUnit.building : "—"}</strong>
              </div>
              <div className="o2-metric-row">
                <span>№ квартиры</span>
                <strong>{hoveredUnit ? hoveredUnit.code : "—"}</strong>
              </div>
              <div className="o2-metric-row">
                <span>Площадь</span>
                <strong>{hoveredUnit ? `${hoveredUnit.area} м²` : "—"}</strong>
              </div>
              <div className="o2-metric-row">
                <span>Комнат</span>
                <strong>{hoveredUnit ? hoveredUnit.rooms : "—"}</strong>
              </div>
              <div className="o2-metric-row">
                <span>Стоимость</span>
                <strong>{hoveredUnit ? formatMoney(hoveredUnit.price) : "—"}</strong>
              </div>
              <div className="o2-metric-row subtle">
                <span>Сдача проекта</span>
                <strong>IV кв. 2026</strong>
              </div>
            </div>

            <div className="o2-legend">
              <div><span className="dot" style={{ background: "#1E7E5A" }} /> Доступно к продаже</div>
              <div><span className="dot" style={{ background: "#CFA255" }} /> Забронировано</div>
              <div><span className="dot" style={{ background: "#94A3B8" }} /> Продано</div>
            </div>

            <div className="o2-address">Адрес: ул. Токомбаева, 26</div>
          </aside>
        </div>
      </div>
    );
  }

  // =========================================================================
  // STEP 3 — INDIVIDUAL APARTMENT DETAIL GALLERY (o2.kg warm off-white)
  // =========================================================================
  if (step === "unit" && selectedUnit) {
    const breakdown = getRoomBreakdown(selectedUnit);
    const wingIdx = Number(selectedUnit.code.slice(-1)) || 1;

    return (
      <div className="o2-unit-screen">
        <header className="o2-unit-header">
          <button type="button" className="o2-back-btn gold" onClick={() => setStep("floor")}>
            <ArrowLeft size={15} /> Назад к этажу {selectedUnit.floor}
          </button>

          <div className="o2-unit-tabs">
            <button
              type="button"
              className={`o2-utab ${unitTab === "cad" ? "active" : ""}`}
              onClick={() => setUnitTab("cad")}
            >
              2D Планировка
            </button>
            <button
              type="button"
              className={`o2-utab ${unitTab === "rooms" ? "active" : ""}`}
              onClick={() => setUnitTab("rooms")}
            >
              Экспликация комнат
            </button>
          </div>

          <button type="button" className="o2-admin-pill light" onClick={onOpenAdmin}>
            <Settings2 size={14} /> CRM · Редактор
          </button>
        </header>

        <div className="o2-unit-body">
          {/* Left/Center CAD Drawing + Street Key-Plan */}
          <div className="o2-unit-visual-col">
            <div className="o2-unit-stage">
              {unitTab === "cad" ? (
                <IndividualUnitBlueprint unit={selectedUnit} />
              ) : (
                <div className="o2-explication">
                  <h3>Экспликация помещений — Кв. {selectedUnit.code}</h3>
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

            {/* Bottom-Left Orientation Key-Plan with Streets */}
            <div className="o2-keyplan">
              <CompassRose />
              <div className="o2-keyplan-map">
                <svg viewBox="0 0 180 110" width="160" height="98">
                  <rect x="20" y="14" width="66" height="36" fill={wingIdx === 1 ? "#CFA255" : "#E5E7EB"} stroke="#9CA3AF" />
                  <rect x="92" y="14" width="66" height="36" fill={wingIdx === 2 ? "#CFA255" : "#E5E7EB"} stroke="#9CA3AF" />
                  <rect x="20" y="56" width="66" height="36" fill={wingIdx === 3 ? "#CFA255" : "#E5E7EB"} stroke="#9CA3AF" />
                  <rect x="92" y="56" width="66" height="36" fill={wingIdx === 4 ? "#CFA255" : "#E5E7EB"} stroke="#9CA3AF" />
                </svg>
                <span className="o2-street">ул. Токомбаева · ул. Байтик Баатыра</span>
              </div>
            </div>
          </div>

          {/* Right White Summary Card */}
          <aside className="o2-unit-summary">
            <div className="o2-us-head">
              <span className="o2-room-circle">{selectedUnit.rooms}</span>
              <div>
                <span className="o2-us-kicker">ЖК «Ала-Тоо»</span>
                <h1>Квартира № {selectedUnit.code}</h1>
              </div>
            </div>

            <div className="o2-us-status" style={{ color: STATUS_META[selectedUnit.status].color }}>
              ● {STATUS_META[selectedUnit.status].label}
            </div>

            <div className="o2-us-grid">
              <div><span>Подъезд</span><strong>{selectedUnit.building}</strong></div>
              <div><span>Этаж</span><strong>{selectedUnit.floor} из 6</strong></div>
              <div><span>Площадь</span><strong>{selectedUnit.area} м²</strong></div>
              <div><span>Комнат</span><strong>{selectedUnit.rooms}</strong></div>
            </div>

            <div className="o2-us-price-box">
              <span>Стоимость квартиры</span>
              <strong className="mono">{formatMoney(selectedUnit.price)}</strong>
              <small className="mono">{formatMoney(selectedUnit.price_per_m2)} / м²</small>
            </div>

            {selectedUnit.notes && <p className="o2-us-notes">{selectedUnit.notes}</p>}

            <button
              type="button"
              className="o2-gold-cta"
              onClick={() => setShowBookingModal(true)}
            >
              Оставить заявку →
            </button>
          </aside>
        </div>

        {/* Centered White Booking Modal (Pre-filled CRM Handoff) */}
        {showBookingModal && (
          <div className="o2-modal-bg" onClick={() => setShowBookingModal(false)}>
            <form className="o2-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleBooking}>
              <button type="button" className="o2-modal-close" onClick={() => setShowBookingModal(false)} aria-label="Закрыть">
                <X size={18} />
              </button>
              <span className="o2-m-sub">Жилой комплекс</span>
              <h2 className="o2-m-title">ЖК «АЛА-ТОО»</h2>

              <div className="o2-m-specs">
                <div><span>Этаж</span><strong>{selectedUnit.floor}</strong></div>
                <div><span>№</span><strong>{selectedUnit.code}</strong></div>
                <div><span>Комнат</span><strong>{selectedUnit.rooms}</strong></div>
                <div><span>Площадь</span><strong>{selectedUnit.area} м²</strong></div>
              </div>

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
