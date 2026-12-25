import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calculator,
  ChevronRight,
  Heart,
  Layers,
  Maximize2,
  RotateCcw,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { formatMoney, STATUS_META, type PublicProjectState, type Unit } from "../types";
import { CompassRose, getRoomBreakdown, IndividualUnitBlueprint } from "./FloorplanPrimitives";

interface Props {
  data: PublicProjectState;
  filterRooms: number;
  filterMaxPrice: number;
  filterBuilding: string;
  shortlistIds: string[];
  onToggleShortlist: (unitId: string) => void;
  onOpenEstimate: (unit: Unit) => void;
  onBookUnit: (unit: Unit) => void;
  focusUnitId?: string | null;
  onConsumeFocusUnit?: () => void;
}

type StageStep = "masterplan" | "building" | "floor" | "unit";
type UnitViewTab = "cad" | "3d" | "rooms";

interface BlockSlot {
  points: string; // SVG polygon points in 1600x900
  badgeX: number;
  badgeY: number;
}

// Exact isometric building silhouettes traced to /masterplan-3d.jpg (1600x900)
const MASTERPLAN_SLOTS: BlockSlot[] = [
  {
    points: "574,104 747,206 736,484 402,650 250,556 233,286",
    badgeX: 485,
    badgeY: 225,
  },
  {
    points: "1036,111 1381,294 1355,562 1208,654 872,484 860,212",
    badgeX: 1120,
    badgeY: 230,
  },
];

export const BirgroupMasterplan: React.FC<Props> = ({
  data,
  filterRooms,
  filterMaxPrice,
  filterBuilding,
  shortlistIds,
  onToggleShortlist,
  onOpenEstimate,
  onBookUnit,
  focusUnitId,
  onConsumeFocusUnit,
}) => {
  const { project, units, artboards, shapes } = data;
  const facadeArtboard = artboards.find((a) => a.kind === "masterplan") || artboards[0];
  const facadeImg = facadeArtboard?.image_url || "/facade.jpg";
  const facadeW = facadeArtboard?.width || 1600;
  const facadeH = facadeArtboard?.height || 900;

  const initialBlockNames = useMemo(() => {
    const names = Array.from(new Set(units.map((u) => u.building || "Блок А")));
    return names.length ? names : ["Блок А"];
  }, [units]);

  const isMultiBlock = initialBlockNames.length > 1;

  const [step, setStep] = useState<StageStep>(() => (isMultiBlock ? "masterplan" : "building"));
  const [hoveredBlock, setHoveredBlock] = useState<string | null>(null);
  const [selectedBlock, setSelectedBlock] = useState<string | null>(() =>
    isMultiBlock ? null : initialBlockNames[0] || "Блок А"
  );
  const [hoveredFloor, setHoveredFloor] = useState<number | null>(null);
  const [selectedFloor, setSelectedFloor] = useState<number | null>(null);
  const [hoveredUnitId, setHoveredUnitId] = useState<string | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [floorZoom, setFloorZoom] = useState<number>(1);
  const [unitTab, setUnitTab] = useState<UnitViewTab>("cad");

  // Reset state cleanly when switching projects
  useEffect(() => {
    const names = Array.from(new Set(units.map((u) => u.building || "Блок А")));
    const multi = names.length > 1;
    setStep(multi ? "masterplan" : "building");
    setSelectedBlock(multi ? null : names[0] || "Блок А");
    setHoveredBlock(null);
    setHoveredFloor(null);
    setSelectedFloor(null);
    setHoveredUnitId(null);
    setSelectedUnitId(null);
    setFloorZoom(1);
    setUnitTab("cad");
  }, [project.id]);

  // Sync external building filter (AC-4)
  useEffect(() => {
    if (filterBuilding !== "all") {
      setSelectedBlock(filterBuilding);
      setSelectedUnitId(null);
      setHoveredUnitId(null);
      setStep((prev) => (prev === "unit" ? "building" : prev));
    }
  }, [filterBuilding]);

  // Support external deep-link into Step 4 (e.g. from Table View "Планировка" button)
  useEffect(() => {
    if (!focusUnitId) return;
    const target = units.find((u) => u.id === focusUnitId);
    if (target) {
      setSelectedBlock(target.building || "Блок А");
      setSelectedFloor(target.floor);
      setSelectedUnitId(target.id);
      setHoveredUnitId(null);
      setFloorZoom(1);
      setUnitTab("cad");
      setStep("unit");
    }
    onConsumeFocusUnit?.();
  }, [focusUnitId, units, onConsumeFocusUnit]);

  const hasActiveFilter = filterRooms > 0 || filterMaxPrice > 0 || filterBuilding !== "all";

  const matchesFilter = useMemo(() => {
    return (u: Unit) => {
      if (filterRooms > 0 && u.rooms !== filterRooms) return false;
      if (filterMaxPrice > 0 && u.price > filterMaxPrice) return false;
      if (filterBuilding !== "all" && u.building !== filterBuilding) return false;
      return true;
    };
  }, [filterRooms, filterMaxPrice, filterBuilding]);

  const blocks = useMemo(() => {
    return initialBlockNames.map((name, idx) => {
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
        idx,
        slot,
        totalUnits: bUnits.length,
        freeCount: free.length,
        minPrice: free.length ? Math.min(...free.map((u) => u.price)) : 0,
        floorsCount: Math.max(maxFloor, project.floors_count || 6),
        floorNums,
        byRoom,
      };
    });
  }, [initialBlockNames, units, matchesFilter, project.floors_count]);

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

  // Facade floor polygons: prefer real mapped shapes from DB whenever mapped.length > 0, fallback only for unmapped floors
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

    const mappedByFloor = new Map(mapped.map((m) => [m.floor, m]));
    const count = Math.max(blockFloors.length, 1);
    const topY = facadeH * 0.16;
    const botY = facadeH * 0.82;
    const bandH = (botY - topY) / count;
    const leftX = facadeW * 0.14;
    const rightX = facadeW * 0.86;

    return blockFloors.map((bf, idx) => {
      const realShape = mappedByFloor.get(bf.floor);
      if (realShape) return realShape;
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

  const activeFloorArtboard = useMemo(() => {
    if (selectedFloor === null) return artboards.find((a) => a.kind === "floor") || null;
    return (
      artboards.find((a) => a.kind === "floor" && a.floor_number === selectedFloor) ||
      artboards.find((a) => a.kind === "floor") ||
      null
    );
  }, [artboards, selectedFloor]);

  const floorShapes = useMemo(() => {
    if (!activeFloorArtboard) return [];
    return shapes.filter((s) => s.artboard_id === activeFloorArtboard.id && s.visible && s.points.length >= 3);
  }, [shapes, activeFloorArtboard]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const selectedUnit = selectedUnitId ? unitMap.get(selectedUnitId) || null : null;
  const activeFacadeFloor = hoveredFloor ?? selectedFloor;
  const hoveredFloorMeta = hoveredFloor !== null ? blockFloors.find((bf) => bf.floor === hoveredFloor) || null : null;

  // Sidebar header context metrics
  const contextStats = useMemo(() => {
    if (step === "masterplan") {
      const free = units.filter((u) => u.status === "available" && matchesFilter(u));
      return {
        freeCount: free.length,
        minPrice: free.length ? Math.min(...free.map((u) => u.price)) : 0,
      };
    }
    if (step === "building") {
      const free = blockUnits.filter((u) => u.status === "available" && matchesFilter(u));
      return {
        freeCount: free.length,
        minPrice: free.length ? Math.min(...free.map((u) => u.price)) : 0,
      };
    }
    const free = floorUnits.filter((u) => u.status === "available" && matchesFilter(u));
    return {
      freeCount: free.length,
      minPrice: free.length ? Math.min(...free.map((u) => u.price)) : 0,
    };
  }, [step, units, blockUnits, floorUnits, matchesFilter]);

  function openBlock(blockName: string) {
    setSelectedBlock(blockName);
    setSelectedFloor(null);
    setSelectedUnitId(null);
    setHoveredUnitId(null);
    setHoveredBlock(null);
    setStep("building");
  }

  function openFloor(fl: number) {
    setSelectedFloor(fl);
    setSelectedUnitId(null);
    setHoveredUnitId(null);
    setFloorZoom(1);
    setStep("floor");
  }

  function openUnit(u: Unit) {
    setSelectedBlock(u.building || activeBlockName);
    setSelectedFloor(u.floor);
    setSelectedUnitId(u.id);
    setHoveredUnitId(null);
    setUnitTab("cad");
    setStep("unit");
  }

  const showBackBtn =
    (isMultiBlock && step !== "masterplan") || (!isMultiBlock && (step === "floor" || step === "unit"));

  const stageModeClass = step === "floor" || step === "unit" ? "is-blueprint-stage" : "";

  return (
    <div className="bg-stage-shell stage-enter">
      {/* LEFT: 4-STEP INTERACTIVE STAGE (MASTERPLAN -> FACADE -> FLOORPLAN -> UNIT CAD/3D) */}
      <div className={`bg-visual-stage ${stageModeClass}`}>
        {/* TOP BREADCRUMB */}
        <div className="bg-crumb-bar">
          {showBackBtn && (
            <button
              type="button"
              className="bg-back-btn"
              onClick={() => {
                if (step === "unit") {
                  setStep("floor");
                } else if (step === "floor") {
                  setSelectedFloor(null);
                  setSelectedUnitId(null);
                  setHoveredUnitId(null);
                  setFloorZoom(1);
                  setStep("building");
                } else if (isMultiBlock) {
                  setStep("masterplan");
                }
              }}
            >
              <ArrowLeft size={14} /> {step === "unit" ? "Назад к этажу" : "Назад"}
            </button>
          )}
          <div className="bg-crumbs">
            {isMultiBlock ? (
              <button
                type="button"
                className={step === "masterplan" ? "active" : ""}
                onClick={() => {
                  setStep("masterplan");
                  setSelectedFloor(null);
                  setSelectedUnitId(null);
                  setHoveredUnitId(null);
                }}
              >
                {project.name}
              </button>
            ) : (
              <button
                type="button"
                className={step === "building" ? "active" : ""}
                onClick={() => {
                  setStep("building");
                  setSelectedFloor(null);
                  setSelectedUnitId(null);
                  setHoveredUnitId(null);
                }}
              >
                {project.name}
              </button>
            )}

            {isMultiBlock && step !== "masterplan" && (
              <>
                <ChevronRight size={13} />
                <button
                  type="button"
                  className={step === "building" ? "active" : ""}
                  onClick={() => {
                    setStep("building");
                    setSelectedFloor(null);
                    setSelectedUnitId(null);
                    setHoveredUnitId(null);
                  }}
                >
                  {activeBlockName}
                </button>
              </>
            )}

            {(step === "floor" || step === "unit") && selectedFloor !== null && (
              <>
                <ChevronRight size={13} />
                {step === "unit" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setStep("floor");
                    }}
                  >
                    {selectedFloor} этаж
                  </button>
                ) : (
                  <span className="active">{selectedFloor} этаж</span>
                )}
              </>
            )}

            {step === "unit" && selectedUnit && (
              <>
                <ChevronRight size={13} />
                <span className="active mono">Кв. {selectedUnit.code}</span>
              </>
            )}
          </div>
        </div>

        {/* STEP 1: AERIAL 3D MASTERPLAN (MULTI-BLOCK ONLY) */}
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

              <rect
                width="1600"
                height="900"
                fill="rgba(9, 10, 13, 0.58)"
                mask="url(#bg-masterplan-mask)"
                className={`bg-dim-rect ${focusedMasterplanBlock ? "show" : ""}`}
              />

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
                    {!cardBlock && (
                      <g transform={`translate(${b.slot.badgeX}, ${b.slot.badgeY})`} className="bg-roof-tag">
                        <rect x="-60" y="-17" width="120" height="34" rx="17" />
                        <text x="0" y="5" textAnchor="middle">
                          {b.name} · {b.freeCount}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>

            <div className="bg-stage-hint">
              Наведите или нажмите на корпус на 3D-генплане
            </div>
          </div>
        )}

        {/* FLOATING CARD ANCHORED ON OPPOSITE DIMMED SIDE (DAC-3) — SIBLING FOR CLEAN MOBILE STACKING */}
        {step === "masterplan" && cardBlock && (
          <div
            className={`bg-float-card stage-enter ${cardBlock.idx % 2 === 0 ? "anchor-right" : "anchor-left"}`}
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

        {/* STEP 2: FACADE WITH REAL MAPPED FLOOR BANDS + FLOATING FLOOR TOOLTIP */}
        {step === "building" && (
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
                fill="rgba(9, 10, 13, 0.54)"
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

            {hoveredFloorMeta && (
              <div className="bg-facade-tooltip stage-enter">
                <span className="bg-ft-floor">Этаж {hoveredFloorMeta.floor}</span>
                <span className="bg-ft-sep">·</span>
                <strong className="mono">{hoveredFloorMeta.freeCount} свободно</strong>
              </div>
            )}

            <div className="bg-stage-hint">
              {activeFacadeFloor
                ? `${activeBlockName} · ${activeFacadeFloor} этаж — нажмите для открытия плана этажа`
                : `Выберите этаж на фасаде ${activeBlockName} или в списке справа`}
            </div>
          </div>
        )}

        {/* STEP 3: REAL INTERACTIVE FLOOR PLAN ARTBOARD (AC-1, DAC-1, DAC-4) */}
        {step === "floor" && activeFloorArtboard && (
          <div className="bg-floor-stage stage-enter">
            <div className="bg-floor-topbar">
              <div className="bg-floor-pills" role="group" aria-label="Переключение этажей">
                {blockFloors
                  .slice()
                  .sort((a, b) => a.floor - b.floor)
                  .map((bf) => (
                    <button
                      key={bf.floor}
                      type="button"
                      className={`bg-fp-pill ${bf.floor === selectedFloor ? "active" : ""}`}
                      onClick={() => openFloor(bf.floor)}
                      title={`${bf.floor} этаж · ${bf.freeCount} свободно`}
                    >
                      {bf.floor} эт.
                    </button>
                  ))}
              </div>

              <div className="bg-zoom-bar" aria-label="Масштаб плана этажа">
                <button
                  type="button"
                  onClick={() => setFloorZoom((z) => Math.max(1, +(z - 0.2).toFixed(1)))}
                  title="Уменьшить"
                  aria-label="Уменьшить масштаб"
                >
                  <ZoomOut size={14} />
                </button>
                <span className="mono">{Math.round(floorZoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setFloorZoom((z) => Math.min(1.8, +(z + 0.2).toFixed(1)))}
                  title="Увеличить"
                  aria-label="Увеличить масштаб"
                >
                  <ZoomIn size={14} />
                </button>
                {floorZoom > 1 && (
                  <button
                    type="button"
                    onClick={() => setFloorZoom(1)}
                    title="Сбросить масштаб"
                    aria-label="Сбросить масштаб"
                  >
                    <RotateCcw size={13} />
                  </button>
                )}
              </div>
            </div>

            <div className="bg-floor-canvas">
              <div
                className="bg-blueprint-frame"
                style={{
                  aspectRatio: `${activeFloorArtboard.width} / ${activeFloorArtboard.height}`,
                  transform: `scale(${floorZoom})`,
                  transformOrigin: floorZoom > 1 ? "top left" : "center center",
                }}
              >
                <img
                  src={activeFloorArtboard.image_url}
                  alt={activeFloorArtboard.name}
                  className="o2-blueprint-img"
                  draggable={false}
                />
                <svg
                  viewBox={`0 0 ${activeFloorArtboard.width} ${activeFloorArtboard.height}`}
                  preserveAspectRatio="none"
                  className="o2-blueprint-svg"
                >
                  {floorShapes.map((s) => {
                    const u = s.unit_id ? unitMap.get(s.unit_id) : null;
                    if (!u || s.points.length === 0) return null;
                    const polyStr = s.points.map(([x, y]) => `${x},${y}`).join(" ");
                    const cx = s.points.reduce((acc, p) => acc + p[0], 0) / s.points.length;
                    const cy = s.points.reduce((acc, p) => acc + p[1], 0) / s.points.length;
                    const isOtherBlock = isMultiBlock && (u.building || "Блок А") !== activeBlockName;
                    const isSold = u.status === "sold";
                    const isReserved = u.status === "reserved";
                    const isFilterDimmed = !isOtherBlock && hasActiveFilter && !matchesFilter(u);
                    const isHovered = !isOtherBlock && (hoveredUnitId === u.id || selectedUnitId === u.id);
                    const badgeColor = isSold ? "#64748B" : isReserved ? "#D4A853" : "#22C55E";

                    return (
                      <g
                        key={s.id}
                        className={`bg-apt-poly status-${u.status} ${isHovered ? "is-hot" : ""} ${
                          isOtherBlock ? "is-other-block" : ""
                        } ${isFilterDimmed ? "is-dimmed" : ""}`}
                        style={isOtherBlock ? { opacity: 0.25, pointerEvents: "none" } : undefined}
                        onMouseEnter={() => {
                          if (!isOtherBlock) setHoveredUnitId(u.id);
                        }}
                        onMouseLeave={() => {
                          if (!isOtherBlock) setHoveredUnitId(null);
                        }}
                        onClick={() => {
                          if (isOtherBlock || isFilterDimmed) return;
                          if (isSold) {
                            setSelectedUnitId(u.id);
                            return;
                          }
                          openUnit(u);
                        }}
                      >
                        <polygon points={polyStr} />
                        <circle cx={cx} cy={cy - 4} r={19} fill={badgeColor} stroke="#FFFFFF" strokeWidth="2.5" />
                        <text
                          x={cx}
                          y={cy + 1}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="13"
                          fontWeight="700"
                          pointerEvents="none"
                        >
                          {u.rooms}К
                        </text>
                        <rect
                          x={cx - 60}
                          y={cy + 20}
                          width={120}
                          height={22}
                          rx={4}
                          fill="rgba(255, 255, 255, 0.95)"
                          stroke={isHovered ? "#D4A853" : "rgba(17, 24, 39, 0.16)"}
                          strokeWidth={isHovered ? "1.6" : "1"}
                          pointerEvents="none"
                        />
                        <text
                          x={cx}
                          y={cy + 35}
                          textAnchor="middle"
                          fill="#14161A"
                          fontSize="11.5"
                          fontWeight="600"
                          pointerEvents="none"
                        >
                          {u.code} · {u.area} м²
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: FULL APARTMENT FLOORPLAN & BLUEPRINT VIEW (AC-2, DAC-1) */}
        {step === "unit" && selectedUnit && (
          <div className="bg-unit-stage stage-enter">
            <div className="bg-unit-topbar">
              <div className="bg-unit-tabs" role="tablist" aria-label="Режим просмотра квартиры">
                <button
                  type="button"
                  role="tab"
                  aria-selected={unitTab === "cad"}
                  className={`bg-utab ${unitTab === "cad" ? "active" : ""}`}
                  onClick={() => setUnitTab("cad")}
                >
                  План с размерами
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={unitTab === "3d"}
                  className={`bg-utab ${unitTab === "3d" ? "active" : ""}`}
                  onClick={() => setUnitTab("3d")}
                >
                  3D-вид
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={unitTab === "rooms"}
                  className={`bg-utab ${unitTab === "rooms" ? "active" : ""}`}
                  onClick={() => setUnitTab("rooms")}
                >
                  Площади комнат
                </button>
              </div>
            </div>

            <div className="bg-unit-canvas">
              {unitTab === "cad" ? (
                <div className="bg-blueprint-frame bg-unit-cad-frame">
                  <IndividualUnitBlueprint unit={selectedUnit} />
                </div>
              ) : unitTab === "3d" ? (
                <div className="bg-blueprint-frame bg-unit-cad-frame">
                  <img
                    src="/unit-3d.jpg"
                    alt={`3D-вид квартиры ${selectedUnit.code}`}
                    className="bg-unit-3d-img"
                    draggable={false}
                  />
                </div>
              ) : (
                <div className="bg-rooms-table-card">
                  <h4>Экспликация помещений · Кв. {selectedUnit.code}</h4>
                  <div className="bg-rooms-grid">
                    {getRoomBreakdown(selectedUnit).map((r) => (
                      <div key={r.name} className="bg-room-row">
                        <span>{r.name}</span>
                        <strong className="mono">{r.area} м²</strong>
                      </div>
                    ))}
                  </div>
                  <div className="bg-rooms-total">
                    <span>Общая площадь</span>
                    <strong className="mono">{selectedUnit.area} м²</strong>
                  </div>
                </div>
              )}

              <div className="bg-unit-compass-bar">
                <CompassRose size={54} />
                <div className="bg-unit-orient">
                  <div className="bg-uo-top">
                    <Sun size={13} />
                    <strong>Окна: {selectedUnit.orientation || "Юг"}</strong>
                  </div>
                  <p>{selectedUnit.view_label || selectedUnit.notes || "Панорамное остекление, потолки 3.10 м"}</p>
                </div>
              </div>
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
                <Layers size={15} /> Этажи · {activeBlockName}
              </>
            )}
            {step === "floor" && (
              <>
                <Layers size={15} /> {activeBlockName} · {selectedFloor} этаж
              </>
            )}
            {step === "unit" && selectedUnit && (
              <>
                <Maximize2 size={15} /> Квартира {selectedUnit.code}
              </>
            )}
          </div>

          {step !== "unit" ? (
            <div className="bg-sb-context">
              <span className="bg-sb-summary mono">
                {contextStats.freeCount} свободно
                {contextStats.minPrice > 0 ? ` · от ${formatMoney(contextStats.minPrice)}` : ""}
              </span>
              {step === "floor" && (
                <div className="bg-sb-legend" aria-label="Статусы квартир">
                  <span>
                    <i style={{ background: "#22C55E" }} /> Свободно
                  </span>
                  <span>
                    <i style={{ background: "#D4A853" }} /> Бронь
                  </span>
                  <span>
                    <i style={{ background: "#64748B" }} /> Продано
                  </span>
                </div>
              )}
            </div>
          ) : (
            selectedUnit && (
              <div className="bg-sb-context">
                <span
                  className="bg-status-pill"
                  style={{
                    color: STATUS_META[selectedUnit.status].color,
                    background: STATUS_META[selectedUnit.status].bg,
                  }}
                >
                  ● {STATUS_META[selectedUnit.status].label}
                </span>
              </div>
            )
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

          {/* STEP 3 LIST: APARTMENT TILES (WITH STATUS BADGES & BIDIRECTIONAL HOVER) */}
          {step === "floor" && (
            <div className="bg-units-panel">
              <div className="bg-units-grid">
                {floorUnits.map((u) => {
                  const isSel = selectedUnitId === u.id;
                  const isHov = hoveredUnitId === u.id;
                  const meta = STATUS_META[u.status];
                  const dimmed = u.status === "available" && !matchesFilter(u);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      className={`bg-unit-tile ${isSel || isHov ? "active" : ""} ${dimmed ? "dimmed" : ""}`}
                      style={{ borderLeftColor: meta.color }}
                      onMouseEnter={() => setHoveredUnitId(u.id)}
                      onMouseLeave={() => setHoveredUnitId(null)}
                      onClick={() => setSelectedUnitId(u.id)}
                      onDoubleClick={() => {
                        if (u.status !== "sold") openUnit(u);
                      }}
                    >
                      <div className="bg-ut-head">
                        <strong className="mono">№ {u.code}</strong>
                        <span
                          className="bg-ut-badge"
                          style={{ color: meta.color, background: meta.bg }}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <div className="bg-ut-specs">{u.rooms}К · {u.area} м²</div>
                      <div className="bg-ut-price mono">
                        {u.status === "sold" ? "Продано" : formatMoney(u.price)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 4 SIDEBAR: FULL APARTMENT SPECS & ACTIONS */}
          {step === "unit" && selectedUnit && (
            <div className="bg-unit-sidebar-body">
              <div className="bg-us-price-card">
                <span>Стоимость квартиры</span>
                <strong className="mono">{formatMoney(selectedUnit.price)}</strong>
                <small className="mono">{formatMoney(selectedUnit.price_per_m2)} / м²</small>
              </div>

              <div className="bg-us-specs-grid">
                <div>
                  <span>Корпус</span>
                  <strong>{selectedUnit.building}</strong>
                </div>
                <div>
                  <span>Этаж</span>
                  <strong className="mono">{selectedUnit.floor} из {project.floors_count}</strong>
                </div>
                <div>
                  <span>Площадь</span>
                  <strong className="mono">{selectedUnit.area} м²</strong>
                </div>
                <div>
                  <span>Комнат</span>
                  <strong className="mono">{selectedUnit.rooms}К</strong>
                </div>
              </div>

              {selectedUnit.notes && <p className="bg-us-note">{selectedUnit.notes}</p>}

              <div className="bg-ud-actions" style={{ marginTop: "auto" }}>
                <button
                  type="button"
                  className="bg-gold-cta"
                  onClick={() => onOpenEstimate(selectedUnit)}
                >
                  <Calculator size={15} /> Рассчитать смету
                </button>
                {selectedUnit.status !== "sold" && (
                  <button
                    type="button"
                    className="b3d-sec-btn primary"
                    style={{ width: "100%", height: 40 }}
                    onClick={() => onBookUnit(selectedUnit)}
                  >
                    {selectedUnit.status === "available" ? "Забронировать" : "Оставить заявку"}
                  </button>
                )}
                <button
                  type="button"
                  className={`b3d-sec-btn ${shortlistIds.includes(selectedUnit.id) ? "active" : ""}`}
                  style={{ width: "100%", height: 38 }}
                  onClick={() => onToggleShortlist(selectedUnit.id)}
                >
                  <Heart size={14} fill={shortlistIds.includes(selectedUnit.id) ? "currentColor" : "none"} />
                  {shortlistIds.includes(selectedUnit.id) ? "В сравнении" : "В сравнение"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* PINNED FOOTER ON STEP 3 SO SELECTED APARTMENT ACTIONS NEVER NEED SCROLLING */}
        {step === "floor" && selectedUnit && (
          <div className="bg-sb-footer stage-enter">
            <div className="bg-ud-head">
              <div className="bg-ud-row">
                <span
                  className="bg-ut-badge"
                  style={{
                    color: STATUS_META[selectedUnit.status].color,
                    background: STATUS_META[selectedUnit.status].bg,
                  }}
                >
                  {STATUS_META[selectedUnit.status].label}
                </span>
                <strong className="mono">{formatMoney(selectedUnit.price)}</strong>
              </div>
              <h4 className="mono">
                Кв. {selectedUnit.code} · {selectedUnit.rooms}К · {selectedUnit.area} м²
              </h4>
            </div>

            <div className="bg-ud-actions">
              <button
                type="button"
                className="bg-gold-cta"
                onClick={() => openUnit(selectedUnit)}
              >
                <Maximize2 size={14} /> Планировка и 3D
              </button>
              <div className="b3d-uc-subactions">
                <button
                  type="button"
                  className="b3d-sec-btn"
                  onClick={() => onOpenEstimate(selectedUnit)}
                >
                  <Calculator size={13} /> Смета
                </button>
                {selectedUnit.status !== "sold" ? (
                  <button
                    type="button"
                    className="b3d-sec-btn primary"
                    onClick={() => onBookUnit(selectedUnit)}
                  >
                    {selectedUnit.status === "available" ? "Забронировать" : "Заявка"}
                  </button>
                ) : (
                  <button
                    type="button"
                    className={`b3d-sec-btn ${shortlistIds.includes(selectedUnit.id) ? "active" : ""}`}
                    onClick={() => onToggleShortlist(selectedUnit.id)}
                  >
                    <Heart size={13} fill={shortlistIds.includes(selectedUnit.id) ? "currentColor" : "none"} />
                    Сравнить
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
