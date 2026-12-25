import React, { useMemo, useRef, useState } from "react";
import { Box, Check, ExternalLink, RotateCcw, Save, Trash2, Upload } from "lucide-react";
import { api } from "../api";
import {
  DEFAULT_SCENE_3D,
  getScene3DConfig,
  getSiteContent,
  type AppState,
  type FacadeStyle3D,
  type PublicProjectState,
  type Scene3DConfig,
} from "../types";
import { Building3DExplorer } from "./Building3DExplorer";

interface Props {
  state: AppState;
  projectId: string;
  onStateChange: (next: AppState) => void;
  notify: (msg: string) => void;
}

const STYLE_OPTIONS: { id: FacadeStyle3D; label: string; swatch: string }[] = [
  { id: "travertine", label: "Травертин и бронза", swatch: "linear-gradient(135deg, #d8cfc0 55%, #1c202a 45%)" },
  { id: "graphite", label: "Тёмный графит", swatch: "linear-gradient(135deg, #3b4252 55%, #11151d 45%)" },
  { id: "minimal_white", label: "Белый минимализм", swatch: "linear-gradient(135deg, #f1f3f5 55%, #272c38 45%)" },
  { id: "brick", label: "Кирпич и сталь", swatch: "linear-gradient(135deg, #8f5542 55%, #1f1c1c 45%)" },
];

export const Admin3DBuilder: React.FC<Props> = ({ state, projectId, onStateChange, notify }) => {
  const project = state.projects.find((p) => p.id === projectId) || state.projects[0];
  const [cfg, setCfg] = useState<Scene3DConfig>(() => getScene3DConfig(project));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const previewData: PublicProjectState | null = useMemo(() => {
    if (!project) return null;
    const artboards = state.artboards.filter((a) => a.project_id === project.id);
    const abIds = new Set(artboards.map((a) => a.id));
    return {
      project,
      artboards,
      units: state.units.filter((u) => u.project_id === project.id),
      shapes: state.shapes.filter((s) => abIds.has(s.artboard_id)),
    };
  }, [project, state.artboards, state.units, state.shapes]);

  if (!project || !previewData) return null;

  const isAdmin = state.user.role === "admin";
  const buildingCount = new Set(previewData.units.map((u) => u.building || "Блок А")).size;

  async function saveConfig(nextCfg: Scene3DConfig = cfg) {
    setSaving(true);
    try {
      const mergedContent = {
        ...getSiteContent(project),
        scene3d: nextCfg,
      };
      const next = await api.updateProject(project.id, { site_content: mergedContent });
      onStateChange(next);
      notify("3D-настройки сохранены и уже обновлены на сайте ЖК");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось сохранить 3D-настройки");
    } finally {
      setSaving(false);
    }
  }

  async function handleModelUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/\.(glb|gltf)$/i.test(file.name)) {
      notify("Выберите файл в формате .glb или .gltf");
      return;
    }
    if (file.size > 14 * 1024 * 1024) {
      notify("Файл больше 14 МБ — сожмите модель перед загрузкой");
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Ошибка чтения файла"));
        reader.readAsDataURL(file);
      });
      const res = await api.uploadModel3D(file.name, dataUrl);
      const nextCfg = { ...cfg, glb_url: res.url };
      setCfg(nextCfg);
      await saveConfig(nextCfg);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось загрузить 3D-модель");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="dash-shell">
      <div className="dash-top-row">
        <div>
          <h1>3D-карта · {project.name}</h1>
          <p className="muted small">
            3D-дом строится автоматически по квартирам из раздела «Квартиры». Настройте стиль фасада, габариты или загрузите готовую модель от архитектора.
          </p>
        </div>
        <div className="row gap-8">
          <a
            href={`/projects/${project.slug}#selector`}
            target="_blank"
            rel="noopener noreferrer"
            className="mini-btn"
          >
            <ExternalLink size={13} /> Открыть на сайте
          </a>
          {isAdmin && (
            <button
              type="button"
              className="primary-btn"
              disabled={saving}
              onClick={() => saveConfig()}
            >
              <Save size={14} /> {saving ? "Сохранение..." : "Сохранить 3D-настройки"}
            </button>
          )}
        </div>
      </div>

      <div className="admin3d-grid">
        {/* LIVE 3D PREVIEW */}
        <div className="dash-card admin3d-preview-card">
          <Building3DExplorer
            data={previewData}
            filterRooms={0}
            filterMaxPrice={0}
            filterBuilding="all"
            shortlistIds={[]}
            onToggleShortlist={() => {}}
            onOpenEstimate={(u) => notify(`Кв. ${u.code}: ${u.area} м² · $${u.price.toLocaleString("ru-RU")}`)}
            onBookUnit={(u) => notify(`Выбрана кв. ${u.code} (${u.building}, ${u.floor} этаж)`)}
            configOverride={cfg}
          />
        </div>

        {/* 3D BUILDER CONTROLS */}
        <div className="dash-card admin3d-controls">
          <div className="admin3d-sec">
            <h3><Box size={15} /> Стиль фасада</h3>
            <div className="admin3d-swatches">
              {STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!isAdmin}
                  className={`admin3d-swatch ${cfg.facade_style === opt.id ? "active" : ""}`}
                  onClick={() => setCfg((c) => ({ ...c, facade_style: opt.id }))}
                >
                  <i style={{ background: opt.swatch }} />
                  <span>{opt.label}</span>
                  {cfg.facade_style === opt.id && <Check size={13} />}
                </button>
              ))}
            </div>
          </div>

          <div className="admin3d-sec">
            <div className="row between" style={{ gap: 8, flexWrap: "wrap" }}>
              <h3>Габариты и посадка</h3>
              {isAdmin && (
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => setCfg({ ...DEFAULT_SCENE_3D, glb_url: cfg.glb_url })}
                >
                  <RotateCcw size={12} /> Сбросить
                </button>
              )}
            </div>

            <label className="admin3d-slider">
              <div><span>Ширина корпуса</span><strong className="mono">{cfg.building_width.toFixed(1)} м</strong></div>
              <input
                type="range"
                min={7.5}
                max={16}
                step={0.2}
                disabled={!isAdmin}
                value={cfg.building_width}
                onChange={(e) => setCfg((c) => ({ ...c, building_width: Number(e.target.value) }))}
              />
            </label>

            <label className="admin3d-slider">
              <div><span>Глубина корпуса</span><strong className="mono">{cfg.building_depth.toFixed(1)} м</strong></div>
              <input
                type="range"
                min={5}
                max={12}
                step={0.2}
                disabled={!isAdmin}
                value={cfg.building_depth}
                onChange={(e) => setCfg((c) => ({ ...c, building_depth: Number(e.target.value) }))}
              />
            </label>

            <label className="admin3d-slider">
              <div><span>Высота этажа</span><strong className="mono">{cfg.floor_height.toFixed(2)}</strong></div>
              <input
                type="range"
                min={1.2}
                max={2.4}
                step={0.05}
                disabled={!isAdmin}
                value={cfg.floor_height}
                onChange={(e) => setCfg((c) => ({ ...c, floor_height: Number(e.target.value) }))}
              />
            </label>

            {buildingCount > 1 && (
              <label className="admin3d-slider">
                <div><span>Расстояние между корпусами</span><strong className="mono">{cfg.block_spacing.toFixed(1)}</strong></div>
                <input
                  type="range"
                  min={10}
                  max={22}
                  step={0.4}
                  disabled={!isAdmin}
                  value={cfg.block_spacing}
                  onChange={(e) => setCfg((c) => ({ ...c, block_spacing: Number(e.target.value) }))}
                />
              </label>
            )}

            <label className="admin3d-slider">
              <div><span>Поворот комплекса</span><strong className="mono">{cfg.rotation_deg}°</strong></div>
              <input
                type="range"
                min={-180}
                max={180}
                step={5}
                disabled={!isAdmin}
                value={cfg.rotation_deg}
                onChange={(e) => setCfg((c) => ({ ...c, rotation_deg: Number(e.target.value) }))}
              />
            </label>

            <label className="o2-check" style={{ marginTop: 4 }}>
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={cfg.show_trees}
                onChange={(e) => setCfg((c) => ({ ...c, show_trees: e.target.checked }))}
              />
              <span>Показывать озеленение и двор</span>
            </label>
          </div>

          <div className="admin3d-sec">
            <h3>Своя 3D-модель от архитектора (.glb)</h3>
            <p className="muted small" style={{ margin: 0 }}>
              Можно экспортировать дом из ArchiCAD, 3ds Max, SketchUp или Blender в формат <code>.glb</code> (до 14 МБ) и загрузить сюда.
            </p>
            <input
              ref={fileRef}
              type="file"
              accept=".glb,.gltf"
              style={{ display: "none" }}
              onChange={handleModelUpload}
            />
            <div className="row gap-8" style={{ marginTop: 8 }}>
              <button
                type="button"
                className="mini-btn"
                disabled={!isAdmin || uploading}
                onClick={() => fileRef.current?.click()}
              >
                <Upload size={13} /> {uploading ? "Загрузка..." : cfg.glb_url ? "Заменить .glb" : "Загрузить .glb"}
              </button>
              {cfg.glb_url && isAdmin && (
                <button
                  type="button"
                  className="mini-btn danger"
                  onClick={() => {
                    const nextCfg = { ...cfg, glb_url: "" };
                    setCfg(nextCfg);
                    saveConfig(nextCfg);
                  }}
                >
                  <Trash2 size={13} /> Вернуть конструктор
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
