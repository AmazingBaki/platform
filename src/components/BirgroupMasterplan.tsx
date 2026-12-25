import React, { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Building2, Calculator, ChevronRight, Heart, Layers, X } from "lucide-react";
import { formatMoney, STATUS_META, type PublicProjectState, type Unit } from "../types";

interface Props {
  data: PublicProjectState;
  filterRooms: number;
  filterMaxPrice: number;
  filterBuilding: string;
  onChangeFilterRooms?: (r: number) => void;
  shortlistIds: string[];
  onToggleShortlist: (unitId: string) => void;
  onOpenEstimate: (unit: Unit) => void;
  onBookUnit: (unit: Unit) => void;
}

type StageStep = "masterplan" | "building" | "floor";

interface BlockSlot {
  points: string; // SVG polygon points in 1600x900
  cardLeftPct: number;
  cardTopPct: number;
  badgeX: number;
  badgeY: number;
}

// Exact isometric building silhouettes traced to /masterplan-3d.jpg (1600x900)
const MASTERPLAN_SLOTS: BlockSlot[] = [
  {
    points: "574,104 747,206 736,484 402,650 250,556 233,286",
    cardLeftPct: 31,
    cardTopPct: 16,
    badgeX: 485,
    badgeY: 225,
  },
  {
    points: "1036,111 1381,294 1355,562 1208,654 872,484 860,212",
    cardLeftPct: 68,
    cardTopPct: 16,
    badgeX: 1120,
    badgeY: 230,
  },
];

export const BirgroupMasterplan: React.FC<Props> = ({
  data,
  filterRooms,
  filterMaxPrice,
  filterBuilding,
  onChangeFilterRooms,
  shortlistIds,
  onToggleShortlist,
  onOpenEstimate,
  onBookUnit,
}) => {
  const { project, units, artboards, shapes } = data;
  const facadeArtboard = artboards.find((a) => a.kind === "masterplan") || artboards[0];
  const facadeImg = facadeArtboard?.image_url || "/facade.jpg";
  const facadeW = facadeArtboard?.width || 1600;
  const facadeH = facadeArtboard?.height || 900;

  const [step, setStep] = useState<StageStep>("masterplan");
  const [hoveredBlock, setHoveredBlock] = useState<string | null>(null);
  const [selectedBlock, setSelectedBlock] = useState<string | null>(null);
  const [hoveredFloor, setHoveredFloor] = useState<number | null>(null);
  const [selectedFloor, setSelectedFloor] = useState<number | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);

  const matchesFilter = useMemo(() => {
    return (u: Unit) => {
      if (filterRooms > 0 && u.rooms !== filterRooms) return false;
      if (filterMaxPrice > 0 && u.price > filterMaxPrice) return false;
      if (filterBuilding !== "all" && u.building !== filterBuilding) return false;
      return true;
    };
  }, [filterRooms, filterMaxPrice, filterBuilding]);

  const blocks = useMemo(() => {
    const names = Array.from(new Set(units.map((u) => u.building || "Блок А")));
    const list = names.length ? names : ["Блок А"];
    return list.map((name, idx) => {
      const bUnits = units.filter((u) => (u.building || "Блок А") === name);
      const free = bUnits.filter((u) => u.status === "available" && matchesFilter(u));
      const floorNums = Array.from(new Set(bUnits.map((u) => u.floor))).sort((a, b) => b - a);
      const maxFloor = floorNums[0] || project.floors_count || 6;
      const byRoom = [1, 2, 3]
        .map((r) => {
          const rf = free.filter((u) => u.rooms === r);
          return {
            rooms: r,
            count: rf.length,
            minPrice: rf.length ? Math.min(...rf.map((u) => u.price)) : 0,
          };
        })
        .filter((x) => x.count > 0);

      const slot = MASTERPLAN_SLOTS[idx % MASTERPLAN_SLOTS.length];
      return {
        name,
        slot,
        totalUnits: bUnits.length,
        freeCount: free.length,
        minPrice: free.length ? Math.min(...free.map((u) => u.price)) : 0,
        floorsCount: Math.max(maxFloor, project.floors_count || 6),
        floorNums,
        byRoom,
      };
    });
  }, [units, matchesFilter, project.floors_count]);

  const activeBlockName = selectedBlock || blocks[0]?.name || "Блок А";
  const activeBlockObj = blocks.find((b) => b.name === activeBlockName) || blocks[0];
  const focusedMasterplanBlock = hoveredBlock || selectedBlock;
  const cardBlock = selectedBlock ? blocks.find((b) => b.name === selectedBlock) || null : null;

  const blockUnits = useMemo(
    () => units.filter((u) => (u.building || "Блок А") === activeBlockName),
    [units, activeBlockName]
  );

  const blockFloors = useMemo(() => {
    const nums = Array.from(new Set(blockUnits.map((u) => u.floor))).sort((a, b) => b - a);
    const maxFree = Math.max(
      1,
      ...nums.map((fl) => blockUnits.filter((u) => u.floor === fl && u.status === "available" && matchesFilter(u)).length)
    );
    return nums.map((fl) => {
      const flUnits = blockUnits.filter((u) => u.floor === fl);
      const flFree = flUnits.filter((u) => u.status === "available" && matchesFilter(u));
      return {
        floor: fl,
        total: flUnits.length,
        freeCount: flFree.length,
        pct: Math.round((flFree.length / maxFree) * 100),
        minPrice: flFree.length ? Math.min(...flFree.map((u) => u.price)) : 0,
      };
    });
  }, [blockUnits, matchesFilter]);

  // Facade floor polygons: prefer real mapped shapes from DB, otherwise generate clean perspective bands
  const floorBands = useMemo(() => {
    const mapped = facadeArtboard
      ? shapes
          .filter((s) => s.artboard_id === facadeArtboard.id && s.visible && s.points.length >= 3)
          .map((s) => {
            const target = artboards.find((a) => a.id === s.target_artboard_id);
            return {
              floor: target?.floor_number || 0,
              points: s.points.map(([x, y]) => `${x},${y}`).join(" "),
            };
          })
          .filter((x) => x.floor > 0)
      : [];

    if (mapped.length >= blockFloors.length && blockFloors.every((bf) => mapped.some((m) => m.floor === bf.floor))) {
      return mapped;
    }

    // Auto-generate clean architectural floor bands spanning the building facade
    const count = Math.max(blockFloors.length, 1);
    const topY = facadeH * 0.16;
    const botY = facadeH * 0.82;
    const bandH = (botY - topY) / count;
    const leftX = facadeW * 0.14;
    const rightX = facadeW * 0.86;
    return blockFloors.map((bf, idx) => {
      const y1 = Math.round(topY + idx * bandH + 3);
      const y2 = Math.round(topY + (idx + 1) * bandH - 3);
      return {
        floor: bf.floor,
        points: `${Math.round(leftX)},${y1} ${Math.round(rightX)},${y1} ${Math.round(rightX)},${y2} ${Math.round(leftX)},${y2}`,
      };
    });
  }, [facadeArtboard, shapes, artboards, blockFloors, facadeW, facadeH]);

  const floorUnits = useMemo(() => {
    if (selectedFloor === null) return [];
    return blockUnits
      .filter((u) => u.floor === selectedFloor)
      .sort((a, b) => a.code.localeCompare(b.code, "ru"));
  }, [blockUnits, selectedFloor]);

  const selectedUnit = selectedUnitId ? units.find((u) => u.id === selectedUnitId) || null : null;
  const activeFacadeFloor = hoveredFloor ?? selectedFloor;

  function openBlock(blockName: string) {
    setSelectedBlock(blockName);
    setSelectedFloor(null);
    setSelectedUnitId(null);
    setHoveredBlock(null);
    setStep("building");
  }

  function openFloor(fl: number) {
    setSelectedFloor(fl);
    setSelectedUnitId(null);
    setStep("floor");
  }

  return (
    <div className="bg-stage-shell stage-enter">
      {/* LEFT: PHOTOREALISTIC 3D MASTERPLAN / FACADE WITH SVG MASK LIFT */}
      <div className="bg-visual-stage">
        {/* TOP BREADCRUMB */}
        <div className="bg-crumb-bar">
          {step !== "masterplan" && (
            <button
              type="button"
              className="bg-back-btn"
              onClick={() => {
                if (step === "floor") {
                  setSelectedFloor(null);
                  setSelectedUnitId(null);
                  setStep("building");
                } else {
                  setStep("masterplan");
                }
              }}
            >
              <ArrowLeft size={14} /> Назад
            </button>
          )}
          <div className="bg-crumbs">
            <button
              type="button"
              className={step === "masterplan" ? "active" : ""}
              onClick={() => {
                setStep("masterplan");
                setSelectedFloor(null);
                setSelectedUnitId(null);
              }}
            >
              {project.name}
            </button>
            {step !== "masterplan" && (
              <>
                <ChevronRight size={13} />
                <button
                  type="button"
                  className={step === "building" ? "active" : ""}
                  onClick={() => {
                    setStep("building");
                    setSelectedFloor(null);
                    setSelectedUnitId(null);
                  }}
                >
                  {activeBlockName}
                </button>
              </>
            )}
            {step === "floor" && selectedFloor !== null && (
              <>
                <ChevronRight size={13} />
                <span className="active">{selectedFloor} этаж</span>
              </>
            )}
          </div>
        </div>

        {/* STEP 1: AERIAL 3D MASTERPLAN */}
        {step === "masterplan" && (
          <div className="bg-picture-wrap">
            <img src="/masterplan-3d.jpg" alt="" className="bg-soft-backdrop" aria-hidden="true" />
            <img
              src="/masterplan-3d.jpg"
              alt={`3D-генплан ${project.name}`}
              className="bg-stage-img"
              draggable={false}
            />

            <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="bg-stage-svg">
              <defs>
                <mask id="bg-masterplan-mask">
                  <rect width="1600" height="900" fill="white" />
                  {blocks.map((b) =>
                    focusedMasterplanBlock === b.name ? (
                      <polygon key={b.name} points={b.slot.points} fill="black" />
                    ) : null
                  )}
                </mask>
              </defs>

              {/* Soft dim veil over all non-focused buildings (birgroup.uz signature effect) */}
              <rect
                width="1600"
                height="900"
                fill="rgba(9, 13, 24, 0.56)"
                mask="url(#bg-masterplan-mask)"
                className={`bg-dim-rect ${focusedMasterplanBlock ? "show" : ""}`}
              />

              {/* Interactive building hit polygons & luminous rim */}
              {blocks.map((b) => {
                const isLit = focusedMasterplanBlock === b.name;
                return (
                  <g
                    key={b.name}
                    className={`bg-block-poly ${isLit ? "lit" : ""}`}
                    onMouseEnter={() => setHoveredBlock(b.name)}
                    onMouseLeave={() => setHoveredBlock(null)}
                    onClick={() => setSelectedBlock(b.name)}
                  >
                    <polygon points={b.slot.points} />
                    {/* Subtle floating block badge on roof when nothing is selected */}
                    {!cardBlock && (
                      <g transform={`translate(${b.slot.badgeX}, ${b.slot.badgeY})`} className="bg-roof-tag">
                        <rect x="-56" y="-17" width="112" height="34" rx="17" />
                        <text x="0" y="5" textAnchor="middle">
                          {b.name} · {b.freeCount}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>

            {/* FLOATING FROSTED-GLASS BLOCK SUMMARY CARD (exact birgroup.uz style) */}
            {cardBlock && (
              <div
                className="bg-float-card stage-enter"
                style={{
                  left: `${cardBlock.slot.cardLeftPct}%`,
                  top: `${cardBlock.slot.cardTopPct}%`,
                }}
              >
                <div className="bg-fc-head">
                  <div>
                    <h3>{cardBlock.name}</h3>
                    <p>
                      {cardBlock.floorsCount} этажей · {cardBlock.freeCount} свободно
                    </p>
                  </div>
                  <button
                    type="button"
                    className="bg-fc-close"
                    aria-label="Закрыть карточку корпуса"
                    onClick={() => setSelectedBlock(null)}
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="bg-fc-rows">
                  {cardBlock.byRoom.length > 0 ? (
                    cardBlock.byRoom.map((row) => (
                      <div key={row.rooms} className="bg-fc-row">
                        <strong>{row.rooms}-комн.</strong>
                        <span>{row.count} кв.</span>
                        <b className="mono">от {formatMoney(row.minPrice)}</b>
                      </div>
                    ))
                  ) : (
                    <div className="bg-fc-empty">Нет свободных квартир по текущему фильтру</div>
                  )}
                </div>

                <button
                  type="button"
                  className="bg-gold-cta"
                  onClick={() => openBlock(cardBlock.name)}
                >
                  Смотреть этажи <ArrowRight size={15} />
                </button>
              </div>
            )}

            <div className="bg-stage-hint">
              Наведите или нажмите на корпус на 3D-генплане
            </div>
          </div>
        )}

        {/* STEP 2 & 3: FACADE WITH FLOOR BAND MASK ILLUMINATION */}
        {(step === "building" || step === "floor") && (
          <div className="bg-picture-wrap">
            <img src={facadeImg} alt="" className="bg-soft-backdrop" aria-hidden="true" />
            <img src={facadeImg} alt={`Фасад ${activeBlockName}`} className="bg-stage-img" draggable={false} />

            <svg
              viewBox={`0 0 ${facadeW} ${facadeH}`}
              preserveAspectRatio="xMidYMid slice"
              className="bg-stage-svg"
            >
              <defs>
                <mask id="bg-floor-mask">
                  <rect width={facadeW} height={facadeH} fill="white" />
                  {floorBands.map((fb) =>
                    activeFacadeFloor === fb.floor ? (
                      <polygon key={fb.floor} points={fb.points} fill="black" />
                    ) : null
                  )}
                </mask>
              </defs>

              <rect
                width={facadeW}
                height={facadeH}
                fill="rgba(9, 13, 24, 0.52)"
                mask="url(#bg-floor-mask)"
                className={`bg-dim-rect ${activeFacadeFloor !== null ? "show" : ""}`}
              />

              {floorBands.map((fb) => {
                const isLit = activeFacadeFloor === fb.floor;
                return (
                  <polygon
                    key={fb.floor}
                    points={fb.points}
                    className={`bg-floor-band ${isLit ? "lit" : ""}`}
                    onMouseEnter={() => setHoveredFloor(fb.floor)}
                    onMouseLeave={() => setHoveredFloor(null)}
                    onClick={() => openFloor(fb.floor)}
                  />
                );
              })}
            </svg>

            <div className="bg-stage-hint">
              {activeFacadeFloor
                ? `${activeBlockName} · ${activeFacadeFloor} этаж — нажмите для выбора квартиры`
                : `Выберите этаж на фасаде ${activeBlockName} или в списке справа`}
            </div>
          </div>
        )}
      </div>

      {/* RIGHT: PERSISTENT SPLIT-PANE SIDEBAR */}
      <aside className="bg-sidebar">
        <div className="bg-sb-head">
          <div className="bg-sb-title">
            {step === "masterplan" && (
              <>
                <Building2 size={15} /> Выберите корпус
              </>
            )}
            {step === "building" && (
              <>
                <Layers size={15} /> Выберите этаж · {activeBlockName}
              </>
            )}
            {step === "floor" && (
              <>
                <Layers size={15} /> {activeBlockName} · {selectedFloor} этаж
              </>
            )}
          </div>

          {onChangeFilterRooms && (
            <div className="bg-sb-rooms" role="group" aria-label="Комнатность">
              {[0, 1, 2, 3].map((r) => (
                <button
                  key={r}
                  type="button"
                  className={filterRooms === r ? "active" : ""}
                  onClick={() => onChangeFilterRooms(r)}
                >
                  {r === 0 ? "Все" : `${r}К`}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="bg-sb-body">
          {/* STEP 1 LIST: BLOCKS */}
          {step === "masterplan" && (
            <div className="bg-block-list">
              {blocks.map((b) => {
                const isHot = hoveredBlock === b.name || selectedBlock === b.name;
                return (
                  <button
                    key={b.name}
                    type="button"
                    className={`bg-block-row ${isHot ? "active" : ""}`}
                    onMouseEnter={() => setHoveredBlock(b.name)}
                    onMouseLeave={() => setHoveredBlock(null)}
                    onClick={() => setSelectedBlock(b.name)}
                    onDoubleClick={() => openBlock(b.name)}
                  >
                    <div className="bg-br-top">
                      <strong>{b.name}</strong>
                      <span className="bg-br-free mono">{b.freeCount} свободно</span>
                    </div>
                    <div className="bg-br-meta">
                      <span>{b.floorsCount} этажей</span>
                      {b.minPrice > 0 && <b className="mono">от {formatMoney(b.minPrice)}</b>}
                    </div>
                  </button>
                );
              })}

              {activeBlockObj && (
                <button
                  type="button"
                  className="bg-gold-cta"
                  style={{ marginTop: 6 }}
                  onClick={() => openBlock(activeBlockObj.name)}
                >
                  Перейти к этажам ({activeBlockObj.name}) <ArrowRight size={15} />
                </button>
              )}
            </div>
          )}

          {/* STEP 2 LIST: FLOORS WITH PROPORTIONAL AVAILABILITY BARS */}
          {step === "building" && (
            <div className="bg-floor-list">
              {blockFloors.map((bf) => {
                const isHot = hoveredFloor === bf.floor;
                return (
                  <button
                    key={bf.floor}
                    type="button"
                    className={`bg-floor-row ${isHot ? "active" : ""}`}
                    onMouseEnter={() => setHoveredFloor(bf.floor)}
                    onMouseLeave={() => setHoveredFloor(null)}
                    onClick={() => openFloor(bf.floor)}
                  >
                    <div className="bg-fl-top">
                      <strong>{bf.floor} этаж</strong>
                      <span className="mono">{bf.freeCount} свободно</span>
                    </div>
                    <div className="bg-fl-bar">
                      <i style={{ width: `${bf.freeCount ? Math.max(14, bf.pct) : 0}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* STEP 3 LIST: APARTMENT GRID + SELECTED UNIT ACTIONS */}
          {step === "floor" && (
            <div className="bg-units-panel">
              <div className="bg-units-grid">
                {floorUnits.map((u) => {
                  const isSel = selectedUnitId === u.id;
                  const statusColor = STATUS_META[u.status].color;
                  const dimmed = u.status === "available" && !matchesFilter(u);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      className={`bg-unit-tile ${isSel ? "active" : ""} ${dimmed ? "dimmed" : ""}`}
                      style={{ borderLeftColor: statusColor }}
                      onClick={() => setSelectedUnitId(u.id)}
                    >
                      <div className="bg-ut-top">
                        <strong className="mono">№ {u.code}</strong>
                        <span>{u.rooms}К · {u.area} м²</span>
                      </div>
                      <div className="bg-ut-price mono">
                        {u.status === "sold" ? "Продано" : formatMoney(u.price)}
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedUnit && (
                <div className="bg-unit-detail stage-enter">
                  <div className="bg-ud-head">
                    <div>
                      <span style={{ color: STATUS_META[selectedUnit.status].color }}>
                        {STATUS_META[selectedUnit.status].label}
                      </span>
                      <h4 className="mono">Кв. {selectedUnit.code} · {selectedUnit.rooms}К · {selectedUnit.area} м²</h4>
                    </div>
                    <strong className="mono">{formatMoney(selectedUnit.price)}</strong>
                  </div>

                  <div className="bg-ud-actions">
                    <button
                      type="button"
                      className="bg-gold-cta"
                      onClick={() => onOpenEstimate(selectedUnit)}
                    >
                      <Calculator size={15} /> Рассчитать смету
                    </button>
                    <div className="b3d-uc-subactions">
                      <button
                        type="button"
                        className={`b3d-sec-btn ${shortlistIds.includes(selectedUnit.id) ? "active" : ""}`}
                        onClick={() => onToggleShortlist(selectedUnit.id)}
                      >
                        <Heart size={14} fill={shortlistIds.includes(selectedUnit.id) ? "currentColor" : "none"} />
                        {shortlistIds.includes(selectedUnit.id) ? "В сравнении" : "Сравнить"}
                      </button>
                      {selectedUnit.status !== "sold" && (
                        <button
                          type="button"
                          className="b3d-sec-btn primary"
                          onClick={() => onBookUnit(selectedUnit)}
                        >
                          {selectedUnit.status === "available" ? "Забронировать" : "Оставить заявку"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
