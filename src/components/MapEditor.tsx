import React, { useEffect, useRef, useState } from "react";
import {
  MousePointer2,
  Pentagon,
  Square,
  MapPin,
  Eye,
  EyeOff,
  Trash2,
  Upload,
  Check,
  X,
  ImagePlus,
} from "lucide-react";
import { api } from "../api";
import { STATUS_META, type AppState, type MapShape } from "../types";

type Tool = "select" | "polygon" | "rect" | "pin";

interface Props {
  state: AppState;
  projectId: string;
  onStateChange: (next: AppState) => void;
  notify: (msg: string) => void;
}

export const MapEditor: React.FC<Props> = ({ state, projectId, onStateChange, notify }) => {
  const projArtboards = state.artboards.filter((a) => a.project_id === projectId);
  const projUnits = state.units.filter((u) => u.project_id === projectId);
  const [artboardId, setArtboardId] = useState<string>(projArtboards[0]?.id || "");
  const [tool, setTool] = useState<Tool>("select");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftPts, setDraftPts] = useState<[number, number][]>([]);
  const [rectStart, setRectStart] = useState<[number, number] | null>(null);
  const [rectCur, setRectCur] = useState<[number, number] | null>(null);
  const [dragVertex, setDragVertex] = useState<{ shapeId: string; idx: number } | null>(null);
  const [localPts, setLocalPts] = useState<[number, number][] | null>(null);

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [upKind, setUpKind] = useState<"masterplan" | "floor">("masterplan");
  const [upName, setUpName] = useState("");
  const [upFloor, setUpFloor] = useState<number>(() => {
    const floorArtboards = projArtboards.filter((a) => a.kind === "floor");
    return Math.max(1, ...floorArtboards.map((a) => a.floor_number)) + 1;
  });
  const [upImg, setUpImg] = useState<{ url: string; width: number; height: number } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const replaceFileRef = useRef<HTMLInputElement | null>(null);
  const debounceRef = useRef<number | null>(null);
  const pendingPatchRef = useRef<{ shapeId: string; patch: Partial<MapShape> } | null>(null);

  const [draft, setDraft] = useState({
    label: "",
    tooltip_title: "",
    tooltip_body: "",
    color: "#22C55E",
  });

  const artboard = projArtboards.find((a) => a.id === artboardId) || projArtboards[0];
  const shapes = state.shapes.filter((s) => s.artboard_id === artboard?.id);
  const selected = shapes.find((s) => s.id === selectedId) || null;
  const unitMap = new Map(projUnits.map((u) => [u.id, u]));

  useEffect(() => {
    const nextArtboards = state.artboards.filter((a) => a.project_id === projectId);
    setArtboardId(nextArtboards[0]?.id || "");
    setSelectedId(null);
    setDraftPts([]);
    setRectStart(null);
    setRectCur(null);
    setDragVertex(null);
    setLocalPts(null);
  }, [projectId]);

  useEffect(() => {
    setRectStart(null);
    setRectCur(null);
    setDragVertex(null);
    setLocalPts(null);
  }, [artboardId]);

  useEffect(() => {
    flushDraftPatch();
    if (selected) {
      setDraft({
        label: selected.label || "",
        tooltip_title: selected.tooltip_title || "",
        tooltip_body: selected.tooltip_body || "",
        color: selected.color || "#22C55E",
      });
    }
  }, [selected?.id]);

  useEffect(() => {
    return () => {
      flushDraftPatch();
    };
  }, []);

  function getSvgPoint(e: React.MouseEvent<SVGSVGElement>): [number, number] {
    const svg = svgRef.current!;
    const rect = svg.getBoundingClientRect();
    const w = artboard?.width || 1000;
    const h = artboard?.height || 562;
    const x = Math.round(((e.clientX - rect.left) / rect.width) * w);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * h);
    return [Math.max(0, Math.min(w, x)), Math.max(0, Math.min(h, y))];
  }

  function getShapeColor(s: MapShape): string {
    if (s.unit_id) {
      const u = unitMap.get(s.unit_id);
      if (u) return STATUS_META[u.status].color;
    }
    return s.color || "#22C55E";
  }

  async function finishPolygon() {
    if (!artboard || draftPts.length < 3) {
      setDraftPts([]);
      return;
    }
    try {
      const res = await api.createShape({
        artboard_id: artboard.id,
        type: "polygon",
        label: `Область ${shapes.length + 1}`,
        points: draftPts,
        color: "#22C55E",
      });
      onStateChange(res);
      setSelectedId(res.id);
      setDraftPts([]);
      setTool("select");
      notify("Область добавлена на план");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось создать область");
    }
  }

  async function handleSvgClick(e: React.MouseEvent<SVGSVGElement>) {
    if (!artboard) return;
    const pt = getSvgPoint(e);
    if (tool === "polygon") {
      if (e.detail > 1) return;
      setDraftPts((prev) => {
        if (prev.length > 0) {
          const last = prev[prev.length - 1];
          const dist = Math.hypot(pt[0] - last[0], pt[1] - last[1]);
          if (dist < 3) return prev;
        }
        return [...prev, pt];
      });
      return;
    }
    if (tool === "pin") {
      try {
        const res = await api.createShape({
          artboard_id: artboard.id,
          type: "pin",
          label: `Точка ${shapes.length + 1}`,
          points: [pt],
          color: "#D4A853",
        });
        onStateChange(res);
        setSelectedId(res.id);
        setTool("select");
        notify("Точка добавлена");
      } catch (err) {
        notify(err instanceof Error ? err.message : "Не удалось добавить точку");
      }
    }
  }

  function handleSvgMouseDown(e: React.MouseEvent<SVGSVGElement>) {
    if (tool === "rect") {
      const pt = getSvgPoint(e);
      setRectStart(pt);
      setRectCur(pt);
    }
  }

  function handleSvgMouseMove(e: React.MouseEvent<SVGSVGElement>) {
    const pt = getSvgPoint(e);
    if (tool === "rect" && rectStart) {
      setRectCur(pt);
      return;
    }
    if (dragVertex && selected) {
      const base = localPts || selected.points;
      setLocalPts(base.map((p, i) => (i === dragVertex.idx ? pt : p)));
    }
  }

  async function handleSvgMouseUp() {
    if (tool === "rect" && rectStart && rectCur && artboard) {
      const [x1, y1] = rectStart;
      const [x2, y2] = rectCur;
      try {
        if (Math.abs(x2 - x1) > 12 && Math.abs(y2 - y1) > 12) {
          const pts: [number, number][] = [
            [Math.min(x1, x2), Math.min(y1, y2)],
            [Math.max(x1, x2), Math.min(y1, y2)],
            [Math.max(x1, x2), Math.max(y1, y2)],
            [Math.min(x1, x2), Math.max(y1, y2)],
          ];
          const res = await api.createShape({
            artboard_id: artboard.id,
            type: "rect",
            label: `Область ${shapes.length + 1}`,
            points: pts,
            color: "#22C55E",
          });
          onStateChange(res);
          setSelectedId(res.id);
          setTool("select");
          notify("Прямоугольник добавлен");
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : "Не удалось создать прямоугольник");
      } finally {
        setRectStart(null);
        setRectCur(null);
      }
      return;
    }

    if (dragVertex && localPts) {
      try {
        const res = await api.updateShape(dragVertex.shapeId, { points: localPts });
        onStateChange(res);
      } catch (err) {
        notify(err instanceof Error ? err.message : "Не удалось сохранить точки");
      } finally {
        setDragVertex(null);
        setLocalPts(null);
      }
    }
  }

  const mouseUpRef = useRef(handleSvgMouseUp);
  mouseUpRef.current = handleSvgMouseUp;

  useEffect(() => {
    if (!dragVertex && !rectStart) return;
    const onWindowMouseUp = () => {
      void mouseUpRef.current();
    };
    window.addEventListener("mouseup", onWindowMouseUp);
    return () => {
      window.removeEventListener("mouseup", onWindowMouseUp);
    };
  }, [dragVertex, rectStart]);

  function readImageWithSize(file: File): Promise<{ url: string; width: number; height: number }> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const url = String(reader.result);
        const img = new Image();
        img.onload = () => {
          const w = 1000;
          const h = Math.max(360, Math.min(1200, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * w)));
          resolve({ url, width: w, height: h });
        };
        img.onerror = () => resolve({ url, width: 1000, height: 562 });
        img.src = url;
      };
      reader.onerror = () => reject(new Error("Ошибка чтения файла"));
      reader.readAsDataURL(file);
    });
  }

  async function handlePickUploadFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const imgData = await readImageWithSize(file);
      setUpImg(imgData);
      if (!upName.trim()) {
        setUpName(upKind === "masterplan" ? "Новый фасад" : `Этаж ${upFloor}`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось прочитать фото");
    }
    e.target.value = "";
  }

  async function handleCreateArtboardSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!upImg) {
      notify("Выберите картинку фасада или этажа");
      return;
    }
    try {
      const res = await api.createArtboard({
        project_id: projectId,
        name: upName.trim() || (upKind === "masterplan" ? "Фасад" : `Этаж ${upFloor}`),
        kind: upKind,
        floor_number: upKind === "masterplan" ? 0 : upFloor,
        image_url: upImg.url,
        width: upImg.width,
        height: upImg.height,
      });
      onStateChange(res);
      setArtboardId(res.id);
      setTool("polygon");
      setShowUploadModal(false);
      setUpImg(null);
      setUpName("");
      notify("План добавлен — можно сразу обводить области");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось создать план");
    }
  }

  async function handleReplaceArtboardImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !artboard) return;
    try {
      const imgData = await readImageWithSize(file);
      const oldH = artboard.height || 562;
      const newH = imgData.height;
      let latestState = await api.updateArtboard(artboard.id, {
        image_url: imgData.url,
        width: imgData.width,
        height: newH,
      });
      if (oldH > 0 && newH !== oldH) {
        const ratio = newH / oldH;
        const artboardShapes = state.shapes.filter((s) => s.artboard_id === artboard.id && s.points.length > 0);
        for (const s of artboardShapes) {
          const scaledPts: [number, number][] = s.points.map(([x, y]) => [
            x,
            Math.max(0, Math.min(newH, Math.round(y * ratio))),
          ]);
          latestState = await api.updateShape(s.id, { points: scaledPts });
        }
      }
      onStateChange(latestState);
      notify(`Фото для «${artboard.name}» обновлено`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось заменить фото");
    }
    e.target.value = "";
  }

  async function handleDeleteCurrentArtboard() {
    if (!artboard) return;
    if (projArtboards.length <= 1) {
      notify("В объекте должен остаться хотя бы один план");
      return;
    }
    try {
      const res = await api.deleteArtboard(artboard.id);
      onStateChange(res);
      const next = res.artboards.find((a) => a.project_id === projectId);
      setArtboardId(next?.id || "");
      setSelectedId(null);
      notify(`План «${artboard.name}» удалён`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось удалить план");
    }
  }

  async function patchShapeById(shapeId: string, patch: Partial<MapShape>) {
    try {
      const res = await api.updateShape(shapeId, patch);
      onStateChange(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось обновить область");
    }
  }

  async function patchSelected(patch: Partial<MapShape>) {
    if (!selected) return;
    await patchShapeById(selected.id, patch);
  }

  function scheduleDraftPatch<K extends "label" | "tooltip_title" | "tooltip_body" | "color">(field: K, value: string) {
    setDraft((prev) => ({ ...prev, [field]: value }));
    if (!selected) return;
    const shapeId = selected.id;
    const prevPatch = pendingPatchRef.current?.shapeId === shapeId ? pendingPatchRef.current.patch : {};
    pendingPatchRef.current = { shapeId, patch: { ...prevPatch, [field]: value } };
    if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      const pending = pendingPatchRef.current;
      pendingPatchRef.current = null;
      if (pending) void patchShapeById(pending.shapeId, pending.patch);
    }, 380);
  }

  function flushDraftPatch() {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    const pending = pendingPatchRef.current;
    pendingPatchRef.current = null;
    if (pending) void patchShapeById(pending.shapeId, pending.patch);
  }

  async function deleteSelected() {
    if (!selected) return;
    try {
      const res = await api.deleteShape(selected.id);
      onStateChange(res);
      setSelectedId(null);
      notify("Область удалена");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось удалить область");
    }
  }

  return (
    <div className="dash-shell simple-editor-wrap">
      {/* TOP BAR: TITLE + PLAN TABS + SIMPLE ACTIONS */}
      <div className="wp-title-row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h1>Фасад и этажи</h1>
          <button
            type="button"
            className="btn-accent sm"
            onClick={() => {
              const floorArtboards = projArtboards.filter((a) => a.kind === "floor");
              setUpFloor(Math.max(1, ...floorArtboards.map((a) => a.floor_number)) + 1);
              setUpName("");
              setUpImg(null);
              setShowUploadModal(true);
            }}
          >
            <Upload size={13} /> + Добавить фасад / этаж
          </button>
        </div>

        {artboard && (
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="mini-btn" onClick={() => replaceFileRef.current?.click()}>
              <ImagePlus size={13} /> Заменить фото
            </button>
            <input ref={replaceFileRef} type="file" accept="image/*" hidden onChange={handleReplaceArtboardImage} />
            {projArtboards.length > 1 && (
              <button type="button" className="mini-btn" onClick={handleDeleteCurrentArtboard}>
                <Trash2 size={13} /> Удалить этот план
              </button>
            )}
          </div>
        )}
      </div>

      {/* SIMPLE HORIZONTAL TABS FOR FACADE & FLOORS */}
      <div className="simple-plan-tabs">
        {projArtboards.map((a) => (
          <button
            key={a.id}
            type="button"
            className={`mini-btn ${a.id === artboard?.id ? "active-plan-tab" : ""}`}
            onClick={() => {
              setArtboardId(a.id);
              setSelectedId(null);
              setDraftPts([]);
            }}
          >
            {a.name}
          </button>
        ))}
      </div>

      {/* SPACIOUS 2-COLUMN WORKSPACE: BIG CANVAS + COMPACT INSPECTOR */}
      <div className="simple-editor-grid">
        <div className="panel" style={{ padding: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}>
          <div className="editor-toolbar">
            <div className="tool-group">
              <button type="button" className={`tool-btn ${tool === "select" ? "active" : ""}`} onClick={() => { setTool("select"); setDraftPts([]); }}>
                <MousePointer2 size={14} /> Выбор
              </button>
              <button type="button" className={`tool-btn ${tool === "polygon" ? "active" : ""}`} onClick={() => { setTool("polygon"); setSelectedId(null); setDraftPts([]); }}>
                <Pentagon size={14} /> Обвести
              </button>
              <button type="button" className={`tool-btn ${tool === "rect" ? "active" : ""}`} onClick={() => { setTool("rect"); setSelectedId(null); setDraftPts([]); }}>
                <Square size={14} /> Прямоугольник
              </button>
              <button type="button" className={`tool-btn ${tool === "pin" ? "active" : ""}`} onClick={() => { setTool("pin"); setSelectedId(null); setDraftPts([]); }}>
                <MapPin size={14} /> Точка
              </button>
            </div>

            {tool === "polygon" ? (
              <div className="tool-hint">
                <span>Кликайте углы на фото ({draftPts.length})</span>
                {draftPts.length >= 3 && (
                  <button type="button" className="btn-accent sm" onClick={finishPolygon}>
                    <Check size={13} /> Готово
                  </button>
                )}
                {draftPts.length > 0 && (
                  <button type="button" className="mini-btn" onClick={() => setDraftPts([])}>
                    <X size={13} /> Сброс
                  </button>
                )}
              </div>
            ) : (
              <span className="tool-hint muted">
                {tool === "rect"
                  ? "Зажмите мышь и растяните прямоугольник на фото"
                  : tool === "pin"
                    ? "Кликните в нужную точку на фото"
                    : "Кликните по области, чтобы настроить её или потянуть углы"}
              </span>
            )}
          </div>

          <div className="canvas-stage">
            {artboard && (
              <div className="canvas-frame" style={{ aspectRatio: `${artboard.width} / ${artboard.height}` }}>
                <img src={artboard.image_url} alt={artboard.name} className="canvas-img" draggable={false} />
                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${artboard.width} ${artboard.height}`}
                  preserveAspectRatio="none"
                  className={`canvas-svg tool-${tool}`}
                  onClick={handleSvgClick}
                  onDoubleClick={tool === "polygon" ? finishPolygon : undefined}
                  onMouseDown={handleSvgMouseDown}
                  onMouseMove={handleSvgMouseMove}
                >
                  {shapes.filter((s) => s.visible).map((s) => {
                    const col = getShapeColor(s);
                    const isSel = s.id === selectedId;
                    const pts = isSel && localPts ? localPts : s.points;

                    if (s.type === "pin" && pts[0]) {
                      const [px, py] = pts[0];
                      return (
                        <g
                          key={s.id}
                          className="svg-shape"
                          onClick={(e) => {
                            if (tool !== "select") return;
                            e.stopPropagation();
                            setSelectedId(s.id);
                          }}
                        >
                          <circle cx={px} cy={py} r={isSel ? 18 : 13} fill={col} fillOpacity={0.28} />
                          <circle cx={px} cy={py} r={7} fill={col} stroke="#FFFFFF" strokeWidth={isSel ? 2.5 : 1.6} />
                        </g>
                      );
                    }

                    const polyStr = pts.map(([x, y]) => `${x},${y}`).join(" ");
                    const cx = pts.reduce((a, p) => a + p[0], 0) / Math.max(1, pts.length);
                    const cy = pts.reduce((a, p) => a + p[1], 0) / Math.max(1, pts.length);

                    return (
                      <g key={s.id}>
                        <polygon
                          points={polyStr}
                          fill={col}
                          fillOpacity={isSel ? 0.36 : 0.22}
                          stroke={isSel ? "#FFFFFF" : col}
                          strokeWidth={isSel ? 2.4 : 1.6}
                          className="svg-shape"
                          onClick={(e) => {
                            if (tool !== "select") return;
                            e.stopPropagation();
                            setSelectedId(s.id);
                          }}
                        />
                        <text x={cx} y={cy} textAnchor="middle" fill="#F8FAFC" fontSize="13" fontWeight="600" pointerEvents="none">
                          {s.label}
                        </text>
                        {isSel &&
                          pts.map(([vx, vy], idx) => (
                            <circle
                              key={idx}
                              cx={vx}
                              cy={vy}
                              r={6}
                              fill="#FFFFFF"
                              stroke="#22C55E"
                              strokeWidth={2}
                              style={{ cursor: "grab" }}
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                setDragVertex({ shapeId: s.id, idx });
                                setLocalPts(pts);
                              }}
                            />
                          ))}
                      </g>
                    );
                  })}

                  {draftPts.length > 0 && (
                    <g>
                      <polyline
                        points={draftPts.map(([x, y]) => `${x},${y}`).join(" ")}
                        fill="rgba(34,197,94,0.22)"
                        stroke="#22C55E"
                        strokeWidth={2}
                        strokeDasharray="6 4"
                      />
                      {draftPts.map(([x, y], i) => (
                        <circle key={i} cx={x} cy={y} r={5} fill="#22C55E" stroke="#FFF" strokeWidth={1.5} />
                      ))}
                    </g>
                  )}

                  {rectStart && rectCur && (
                    <rect
                      x={Math.min(rectStart[0], rectCur[0])}
                      y={Math.min(rectStart[1], rectCur[1])}
                      width={Math.abs(rectCur[0] - rectStart[0])}
                      height={Math.abs(rectCur[1] - rectStart[1])}
                      fill="rgba(34,197,94,0.22)"
                      stroke="#22C55E"
                      strokeWidth={2}
                      strokeDasharray="6 4"
                    />
                  )}
                </svg>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COMPACT PANEL: SELECTED SHAPE OR LIST OF SHAPES */}
        <aside className="panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {selected ? (
            <>
              <div className="panel-head" style={{ marginBottom: 4 }}>
                <span className="panel-title">Настройка области</span>
                <button type="button" className="mini-btn" onClick={() => setSelectedId(null)}>
                  ← Список ({shapes.length})
                </button>
              </div>

              <label className="field">
                <span>Подпись</span>
                <input
                  value={draft.label}
                  onChange={(e) => scheduleDraftPatch("label", e.target.value)}
                  onBlur={flushDraftPatch}
                />
              </label>

              {artboard?.kind === "masterplan" ? (
                <label className="field">
                  <span>Открывать этаж при клике</span>
                  <select
                    value={selected.target_artboard_id || ""}
                    onChange={(e) => patchSelected({ target_artboard_id: e.target.value || null })}
                  >
                    <option value="">— не выбрано —</option>
                    {projArtboards
                      .filter((a) => a.kind === "floor" && a.id !== artboard.id)
                      .map((a) => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                  </select>
                </label>
              ) : (
                <label className="field">
                  <span>Привязать к квартире</span>
                  <select
                    value={selected.unit_id || ""}
                    onChange={(e) => patchSelected({ unit_id: e.target.value || null })}
                  >
                    <option value="">— не привязана —</option>
                    {(() => {
                      const curFloorUnits = projUnits.filter((u) => u.floor === artboard?.floor_number);
                      const otherFloorUnits = projUnits.filter((u) => u.floor !== artboard?.floor_number);
                      return (
                        <>
                          {curFloorUnits.length > 0 && (
                            <optgroup label={`Текущий этаж (${artboard?.floor_number} эт.)`}>
                              {curFloorUnits.map((u) => (
                                <option key={u.id} value={u.id}>
                                  Кв. {u.code} · {u.building} · {u.floor} эт. · {u.rooms}К · {u.area} м²
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {otherFloorUnits.length > 0 && (
                            <optgroup label="Другие этажи">
                              {otherFloorUnits.map((u) => (
                                <option key={u.id} value={u.id}>
                                  Кв. {u.code} · {u.building} · {u.floor} эт. · {u.rooms}К · {u.area} м²
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </>
                      );
                    })()}
                  </select>
                </label>
              )}

              <div className="field">
                <span>Цвет области</span>
                {selected.unit_id && unitMap.get(selected.unit_id) ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "8px 10px",
                      borderRadius: 8,
                      background: "rgba(255,255,255,0.04)",
                      border: "1px solid rgba(255,255,255,0.09)",
                      fontSize: 12.5,
                    }}
                  >
                    <span
                      className="item-dot"
                      style={{ background: STATUS_META[unitMap.get(selected.unit_id)!.status].color }}
                    />
                    <strong>{STATUS_META[unitMap.get(selected.unit_id)!.status].label}</strong>
                    <span className="muted" style={{ marginLeft: "auto", fontSize: 11 }}>из раздела «Квартиры»</span>
                  </div>
                ) : (
                  <p className="muted small" style={{ margin: 0 }}>
                    {artboard?.kind === "masterplan"
                      ? "Этаж подсвечивается автоматически при наведении на сайте."
                      : "Привяжите квартиру выше — цвет будет меняться сам: зелёный (свободна), золотой (бронь), серый (продана)."}
                  </p>
                )}
              </div>

              <button type="button" className="mini-btn" style={{ color: "#F87171", marginTop: "auto" }} onClick={deleteSelected}>
                <Trash2 size={14} /> Удалить область
              </button>
            </>
          ) : (
            <>
              <div className="panel-head" style={{ marginBottom: 4 }}>
                <span className="panel-title">Области на этом плане ({shapes.length})</span>
              </div>
              {shapes.length === 0 ? (
                <p className="muted small">
                  На этом плане пока нет выделенных областей. Выберите «Обвести» или «Прямоугольник» слева, чтобы отметить этаж или квартиру.
                </p>
              ) : (
                <div className="list-col">
                  {shapes.map((s) => (
                    <div key={s.id} className="layer-row" onClick={() => setSelectedId(s.id)}>
                      <span className="item-dot" style={{ background: getShapeColor(s) }} />
                      <span className="truncate" style={{ flex: 1 }}>{s.label}</span>
                      <button
                        type="button"
                        className="icon-ghost"
                        onClick={async (ev) => {
                          ev.stopPropagation();
                          try {
                            const res = await api.updateShape(s.id, { visible: !s.visible });
                            onStateChange(res);
                          } catch (err) {
                            notify(err instanceof Error ? err.message : "Ошибка");
                          }
                        }}
                      >
                        {s.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </aside>
      </div>

      {/* UPLOAD NEW FACADE / FLOOR MODAL */}
      {showUploadModal && (
        <div className="o2-modal-bg" onClick={() => setShowUploadModal(false)}>
          <form className="o2-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateArtboardSubmit}>
            <button type="button" className="o2-modal-close" onClick={() => setShowUploadModal(false)} aria-label="Закрыть">
              <X size={18} />
            </button>
            <span className="o2-m-sub">Фасад и этажи</span>
            <h2 className="o2-m-title">Добавить фасад или план этажа</h2>

            <div className="o2-m-fields">
              <label className="field">
                <span>Что добавляем?</span>
                <select value={upKind} onChange={(e) => setUpKind(e.target.value as "masterplan" | "floor")}>
                  <option value="masterplan">Фасад здания (главный вид)</option>
                  <option value="floor">План этажа (квартиры)</option>
                </select>
              </label>

              <label className="field">
                <span>Название</span>
                <input
                  required
                  value={upName}
                  onChange={(e) => setUpName(e.target.value)}
                  placeholder={upKind === "masterplan" ? "Например, Фасад Корпус Б" : `Например, Этаж ${upFloor}`}
                />
              </label>

              {upKind === "floor" && (
                <label className="field">
                  <span>Номер этажа</span>
                  <input type="number" min={1} max={35} value={upFloor} onChange={(e) => setUpFloor(Number(e.target.value))} />
                </label>
              )}

              <label className="field">
                <span>Картинка</span>
                <button type="button" className="mini-btn" onClick={() => fileRef.current?.click()}>
                  <Upload size={14} /> {upImg ? "Файл выбран — заменить" : "Выбрать файл с компьютера"}
                </button>
                <input ref={fileRef} type="file" accept="image/*" hidden onChange={handlePickUploadFile} />
              </label>

              {upImg && (
                <div style={{ borderRadius: 10, overflow: "hidden", border: "1px solid rgba(255,255,255,0.12)", maxHeight: 150 }}>
                  <img src={upImg.url} alt="Превью" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                </div>
              )}
            </div>

            <button type="submit" className="o2-m-submit">
              Добавить план
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
