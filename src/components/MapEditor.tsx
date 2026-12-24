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
  Layers,
  ImagePlus,
  Building2,
} from "lucide-react";
import { api } from "../api";
import { STATUS_META, type AppState, type MapShape } from "../types";

type Tool = "select" | "polygon" | "rect" | "pin";

interface Props {
  state: AppState;
  projectId: string;
  onStateChange: (next: AppState) => void;
  onOpenProjects?: () => void;
  notify: (msg: string) => void;
}

export const MapEditor: React.FC<Props> = ({ state, projectId, onStateChange, onOpenProjects, notify }) => {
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
  const [upFloor, setUpFloor] = useState<number>(projArtboards.length + 1);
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
    color: "#3B82F6",
  });

  const artboard = projArtboards.find((a) => a.id === artboardId) || projArtboards[0];
  const shapes = state.shapes.filter((s) => s.artboard_id === artboard?.id);
  const selected = shapes.find((s) => s.id === selectedId) || null;
  const unitMap = new Map(projUnits.map((u) => [u.id, u]));

  useEffect(() => {
    const firstArtboard = state.artboards.find((a) => a.project_id === projectId);
    setArtboardId(firstArtboard?.id || "");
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
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    pendingPatchRef.current = null;
    if (selected) {
      setDraft({
        label: selected.label || "",
        tooltip_title: selected.tooltip_title || "",
        tooltip_body: selected.tooltip_body || "",
        color: selected.color || "#3B82F6",
      });
    }
  }, [selected?.id]);

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, []);

  function getSvgPoint(e: React.MouseEvent<SVGSVGElement>): [number, number] {
    const svg = svgRef.current!;
    const rect = svg.getBoundingClientRect();
    const w = artboard?.width || 1000;
    const h = artboard?.height || 640;
    const x = Math.round(((e.clientX - rect.left) / rect.width) * w);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * h);
    return [Math.max(0, Math.min(w, x)), Math.max(0, Math.min(h, y))];
  }

  function getShapeColor(s: MapShape): string {
    if (s.unit_id) {
      const u = unitMap.get(s.unit_id);
      if (u) return STATUS_META[u.status].color;
    }
    return s.color || "#3B82F6";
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
        label: `Полигон ${shapes.length + 1}`,
        points: draftPts,
        color: "#3B82F6",
      });
      onStateChange(res);
      setSelectedId(res.id);
      setDraftPts([]);
      setTool("select");
      notify("Полигон добавлен на план");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось создать полигон");
    }
  }

  async function handleSvgClick(e: React.MouseEvent<SVGSVGElement>) {
    if (!artboard) return;
    const pt = getSvgPoint(e);

    if (tool === "polygon") {
      setDraftPts((prev) => [...prev, pt]);
      return;
    }

    if (tool === "pin") {
      try {
        const res = await api.createShape({
          artboard_id: artboard.id,
          type: "pin",
          label: `Пин ${shapes.length + 1}`,
          points: [pt],
          color: "#38BDF8",
        });
        onStateChange(res);
        setSelectedId(res.id);
        setTool("select");
        notify("Пин добавлен");
      } catch (err) {
        notify(err instanceof Error ? err.message : "Не удалось добавить пин");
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
      const next = base.map((p, i) => (i === dragVertex.idx ? pt : p));
      setLocalPts(next);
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
            color: "#3B82F6",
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
        notify(err instanceof Error ? err.message : "Не удалось сохранить вершины");
      } finally {
        setDragVertex(null);
        setLocalPts(null);
      }
    }
  }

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
      notify(err instanceof Error ? err.message : "Не удалось прочитать изображение");
    }
    e.target.value = "";
  }

  async function handleCreateArtboardSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!upImg) {
      notify("Сначала выберите изображение фасада или этажа");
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
      notify(upKind === "masterplan" ? "Новый фасад создан — можно рисовать зоны!" : "Новый план этажа создан!");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось создать план");
    }
  }

  async function handleReplaceArtboardImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !artboard) return;
    try {
      const imgData = await readImageWithSize(file);
      const res = await api.updateArtboard(artboard.id, {
        image_url: imgData.url,
        width: imgData.width,
        height: imgData.height,
      });
      onStateChange(res);
      notify(`Изображение для «${artboard.name}» обновлено`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось заменить фото");
    }
    e.target.value = "";
  }

  async function handleDeleteArtboard(id: string, name: string) {
    if (projArtboards.length <= 1) {
      notify("В проекте должен остаться хотя бы один план");
      return;
    }
    try {
      const res = await api.deleteArtboard(id);
      onStateChange(res);
      if (artboardId === id) {
        const next = res.artboards.find((a) => a.project_id === projectId);
        setArtboardId(next?.id || "");
        setSelectedId(null);
      }
      notify(`План «${name}» удалён`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось удалить план");
    }
  }

  async function patchShapeById(shapeId: string, patch: Partial<MapShape>) {
    try {
      const res = await api.updateShape(shapeId, patch);
      onStateChange(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось обновить слой");
    }
  }

  async function patchSelected(patch: Partial<MapShape>) {
    if (!selected) return;
    await patchShapeById(selected.id, patch);
  }

  function scheduleDraftPatch<K extends "label" | "tooltip_title" | "tooltip_body" | "color">(
    field: K,
    value: string
  ) {
    setDraft((prev) => ({ ...prev, [field]: value }));
    if (!selected) return;
    const shapeId = selected.id;
    const prevPatch =
      pendingPatchRef.current && pendingPatchRef.current.shapeId === shapeId
        ? pendingPatchRef.current.patch
        : {};
    pendingPatchRef.current = {
      shapeId,
      patch: { ...prevPatch, [field]: value },
    };
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      const pending = pendingPatchRef.current;
      pendingPatchRef.current = null;
      if (pending) {
        void patchShapeById(pending.shapeId, pending.patch);
      }
    }, 380);
  }

  function flushDraftPatch() {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    const pending = pendingPatchRef.current;
    pendingPatchRef.current = null;
    if (pending) {
      void patchShapeById(pending.shapeId, pending.patch);
    }
  }

  async function deleteSelected() {
    if (!selected) return;
    try {
      const res = await api.deleteShape(selected.id);
      onStateChange(res);
      setSelectedId(null);
      notify("Слой удалён");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось удалить слой");
    }
  }

  return (
    <div className="editor-shell">
      {/* LEFT SIDEBAR: ARTBOARDS & LAYERS */}
      <aside className="panel sidebar-left">
        <div className="panel-section">
          <div className="panel-head">
            <span className="panel-title">Фасад и этажи</span>
            <button
              type="button"
              className="mini-btn"
              onClick={() => {
                setUpFloor(projArtboards.filter((a) => a.kind === "floor").length + 2);
                setUpName("");
                setUpImg(null);
                setShowUploadModal(true);
              }}
              title="Добавить новый фасад или план этажа"
            >
              <Upload size={13} /> Новый план
            </button>
          </div>

          {onOpenProjects && (
            <button
              type="button"
              className="mini-btn"
              style={{ width: "100%", marginBottom: 10, justifyContent: "center" }}
              onClick={onOpenProjects}
            >
              <Building2 size={13} /> Создать отдельный ЖК
            </button>
          )}

          <div className="list-col">
            {projArtboards.map((a) => (
              <div
                key={a.id}
                className={`layer-row ${a.id === artboard?.id ? "active" : ""}`}
                onClick={() => {
                  setArtboardId(a.id);
                  setSelectedId(null);
                  setDraftPts([]);
                  setRectStart(null);
                  setRectCur(null);
                  setDragVertex(null);
                  setLocalPts(null);
                }}
              >
                <span className="item-dot" style={{ background: a.kind === "masterplan" ? "#60A5FA" : "#34D399" }} />
                <span className="truncate" style={{ flex: 1 }}>
                  {a.name}
                  <small className="muted" style={{ marginLeft: 6, fontSize: 10 }}>
                    {a.kind === "masterplan" ? "Фасад" : "Этаж"}
                  </small>
                </span>
                {projArtboards.length > 1 && (
                  <button
                    type="button"
                    className="icon-ghost danger"
                    title="Удалить план"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      handleDeleteArtboard(a.id, a.name);
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="panel-section grow">
          <div className="panel-head">
            <span className="panel-title">
              <Layers size={13} /> Слои ({shapes.length})
            </span>
          </div>
          <div className="list-col scroll-y">
            {shapes.map((s) => {
              const col = getShapeColor(s);
              return (
                <div
                  key={s.id}
                  className={`layer-row ${s.id === selectedId ? "active" : ""}`}
                  onClick={() => setSelectedId(s.id)}
                >
                  <span className="item-dot" style={{ background: col }} />
                  <span className="truncate">{s.label}</span>
                  <button
                    type="button"
                    className="icon-ghost"
                    onClick={async (ev) => {
                      ev.stopPropagation();
                      try {
                        const res = await api.updateShape(s.id, { visible: !s.visible });
                        onStateChange(res);
                      } catch (err) {
                        notify(err instanceof Error ? err.message : "Не удалось изменить видимость слоя");
                      }
                    }}
                    title="Скрыть / показать"
                  >
                    {s.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      {/* CENTER CANVAS + TOOLBAR */}
      <div className="editor-center">
        <div className="editor-toolbar">
          <div className="tool-group">
            <button type="button" className={`tool-btn ${tool === "select" ? "active" : ""}`} onClick={() => { setTool("select"); setDraftPts([]); }}>
              <MousePointer2 size={15} /> Выбор
            </button>
            <button type="button" className={`tool-btn ${tool === "polygon" ? "active" : ""}`} onClick={() => { setTool("polygon"); setSelectedId(null); setDraftPts([]); }}>
              <Pentagon size={15} /> Полигон
            </button>
            <button type="button" className={`tool-btn ${tool === "rect" ? "active" : ""}`} onClick={() => { setTool("rect"); setSelectedId(null); setDraftPts([]); }}>
              <Square size={15} /> Прямоугольник
            </button>
            <button type="button" className={`tool-btn ${tool === "pin" ? "active" : ""}`} onClick={() => { setTool("pin"); setSelectedId(null); setDraftPts([]); }}>
              <MapPin size={15} /> Пин
            </button>
            {artboard && (
              <>
                <button type="button" className="tool-btn" onClick={() => replaceFileRef.current?.click()} title="Заменить фото текущего плана">
                  <ImagePlus size={15} /> Заменить фото
                </button>
                <input ref={replaceFileRef} type="file" accept="image/*" hidden onChange={handleReplaceArtboardImage} />
              </>
            )}
          </div>

          {tool === "polygon" && (
            <div className="tool-hint">
              <span>Кликайте по плану, чтобы расставить вершины ({draftPts.length})</span>
              {draftPts.length >= 3 && (
                <button type="button" className="btn-accent sm" onClick={finishPolygon}>
                  <Check size={14} /> Завершить
                </button>
              )}
              {draftPts.length > 0 && (
                <button type="button" className="mini-btn" onClick={() => setDraftPts([])}>
                  <X size={13} /> Отмена
                </button>
              )}
            </div>
          )}

          {tool === "select" && (
            <span className="tool-hint muted">
              {shapes.length === 0
                ? "Нажмите «Полигон» или «Прямоугольник» сверху, чтобы обвести этаж или квартиру"
                : "Кликните по области на фото — потяните белые точки, чтобы изменить границы"}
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
                onMouseUp={handleSvgMouseUp}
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
                            stroke="#3B82F6"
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

                {/* Polygon Draft */}
                {draftPts.length > 0 && (
                  <g>
                    <polyline
                      points={draftPts.map(([x, y]) => `${x},${y}`).join(" ")}
                      fill="rgba(59,130,246,0.22)"
                      stroke="#60A5FA"
                      strokeWidth={2}
                      strokeDasharray="6 4"
                    />
                    {draftPts.map(([x, y], i) => (
                      <circle key={i} cx={x} cy={y} r={5} fill="#60A5FA" stroke="#FFF" strokeWidth={1.5} />
                    ))}
                  </g>
                )}

                {/* Rect Draft */}
                {rectStart && rectCur && (
                  <rect
                    x={Math.min(rectStart[0], rectCur[0])}
                    y={Math.min(rectStart[1], rectCur[1])}
                    width={Math.abs(rectCur[0] - rectStart[0])}
                    height={Math.abs(rectCur[1] - rectStart[1])}
                    fill="rgba(59,130,246,0.2)"
                    stroke="#60A5FA"
                    strokeWidth={2}
                    strokeDasharray="6 4"
                  />
                )}
              </svg>
            </div>
          )}
        </div>
      </div>

      {/* RIGHT INSPECTOR */}
      <aside className="panel sidebar-right">
        <div className="panel-head">
          <span className="panel-title">Инспектор слоя</span>
          {selected && (
            <button type="button" className="icon-ghost danger" onClick={deleteSelected} title="Удалить фигуру">
              <Trash2 size={14} />
            </button>
          )}
        </div>

        {!selected ? (
          <div className="empty-inspector">
            Выберите полигон или пин на плане — либо нарисуйте новый с помощью панели сверху.
          </div>
        ) : (
          <div className="inspector-form">
            <label className="field">
              <span>Название слоя</span>
              <input
                value={draft.label}
                onChange={(e) => scheduleDraftPatch("label", e.target.value)}
                onBlur={flushDraftPatch}
              />
            </label>

            <label className="field">
              <span>Привязать к квартире (CRM)</span>
              <select
                value={selected.unit_id || ""}
                onChange={(e) => patchSelected({ unit_id: e.target.value || null, target_artboard_id: null })}
              >
                <option value="">— Не привязано —</option>
                {projUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code} · {u.rooms}К · {u.area} м² ({STATUS_META[u.status].label})
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Или переход на другой план (этаж)</span>
              <select
                value={selected.target_artboard_id || ""}
                onChange={(e) => patchSelected({ target_artboard_id: e.target.value || null, unit_id: null })}
              >
                <option value="">— Нет перехода —</option>
                {projArtboards
                  .filter((a) => a.id !== artboard?.id)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </label>

            {!selected.unit_id && (
              <label className="field">
                <span>Цвет области</span>
                <div className="color-row">
                  <input
                    type="color"
                    value={draft.color}
                    onChange={(e) => scheduleDraftPatch("color", e.target.value)}
                    onBlur={flushDraftPatch}
                  />
                  <span className="mono">{draft.color}</span>
                </div>
              </label>
            )}

            <label className="field">
              <span>Заголовок тултипа</span>
              <input
                value={draft.tooltip_title}
                onChange={(e) => scheduleDraftPatch("tooltip_title", e.target.value)}
                onBlur={flushDraftPatch}
              />
            </label>

            <label className="field">
              <span>Описание тултипа</span>
              <textarea
                rows={3}
                value={draft.tooltip_body}
                onChange={(e) => scheduleDraftPatch("tooltip_body", e.target.value)}
                onBlur={flushDraftPatch}
              />
            </label>

            {selected.unit_id && (
              <div className="sync-note">
                Цвет полигона автоматически синхронизируется со статусом квартиры в CRM и Шахматке.
              </div>
            )}
          </div>
        )}
      </aside>
      {/* UPLOAD NEW FACADE / FLOOR MODAL */}
      {showUploadModal && (
        <div className="o2-modal-bg" onClick={() => setShowUploadModal(false)}>
          <form className="o2-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateArtboardSubmit}>
            <button type="button" className="o2-modal-close" onClick={() => setShowUploadModal(false)} aria-label="Закрыть">
              <X size={18} />
            </button>
            <span className="o2-m-sub">Редактор планов</span>
            <h2 className="o2-m-title">Новый фасад или план этажа</h2>

            <div className="o2-m-fields">
              <label className="field">
                <span>Тип плана</span>
                <select value={upKind} onChange={(e) => setUpKind(e.target.value as "masterplan" | "floor")}>
                  <option value="masterplan">Фасад / Генплан (главный вид здания)</option>
                  <option value="floor">План этажа (поэтажная схема квартир)</option>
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
                <span>Изображение (PNG / JPG / WebP)</span>
                <button type="button" className="mini-btn" onClick={() => fileRef.current?.click()}>
                  <Upload size={14} /> {upImg ? "Файл выбран — заменить" : "Выбрать файл с компьютера"}
                </button>
                <input ref={fileRef} type="file" accept="image/*" hidden onChange={handlePickUploadFile} />
              </label>

              {upImg && (
                <div style={{ borderRadius: 10, overflow: "hidden", border: "1px solid rgba(255,255,255,0.12)", maxHeight: 160 }}>
                  <img src={upImg.url} alt="Превью" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                </div>
              )}
            </div>

            <button type="submit" className="o2-m-submit">
              Создать и открыть в редакторе
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
