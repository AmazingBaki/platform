import React, { useRef, useState } from "react";
import { Plus, Copy, Check, ExternalLink, Code2, Trash2, Upload, PenTool } from "lucide-react";
import { api } from "../api";
import type { AppState } from "../types";

interface Props {
  state: AppState;
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onStateChange: (next: AppState) => void;
  onOpenEditor: () => void;
  notify: (msg: string) => void;
}

export const ProjectsEmbed: React.FC<Props> = ({
  state,
  activeProjectId,
  onSelectProject,
  onStateChange,
  onOpenEditor,
  notify,
}) => {
  const [showNew, setShowNew] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [address, setAddress] = useState("");
  const [delivery, setDelivery] = useState("IV кв. 2027");
  const [floors, setFloors] = useState(6);
  const [facadeUrl, setFacadeUrl] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const active = state.projects.find((p) => p.id === activeProjectId) || state.projects[0];
  const origin = window.location.origin;

  const directUrl = active ? `${origin}/?embed=${active.slug}` : "";
  const iframeCode = active
    ? `<iframe\n  src="${directUrl}"\n  style="width:100%;height:760px;border:0;border-radius:12px;"\n  loading="lazy"\n></iframe>`
    : "";
  const scriptCode = active
    ? `<div data-planflow="${active.slug}" data-height="760px"></div>\n<script src="${origin}/embed.js?app=${encodeURIComponent(origin)}" defer></script>`
    : "";

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      notify("Код скопирован в буфер");
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    } catch (err) {
      notify(err instanceof Error ? `Не удалось скопировать: ${err.message}` : "Не удалось скопировать в буфер обмена");
    }
  }

  function handleFacadeFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setFacadeUrl(String(reader.result));
    reader.readAsDataURL(f);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const createdName = name.trim();
      const res = await api.createProject({
        name: createdName,
        slug: slug.trim() || undefined,
        address: address.trim() || "Бишкек",
        delivery_date: delivery.trim() || "IV кв. 2027",
        floors_count: floors,
        facade_url: facadeUrl || undefined,
      });
      onStateChange(res);
      onSelectProject(res.id);
      setShowNew(false);
      setName("");
      setSlug("");
      setAddress("");
      setFacadeUrl("");
      notify(`ЖК «${createdName}» создан! Можно рисовать этажи и вставлять на сайт.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось создать проект");
    }
  }

  async function handleDelete(id: string) {
    if (state.projects.length <= 1) {
      notify("Должен остаться хотя бы один проект");
      return;
    }
    try {
      const res = await api.deleteProject(id);
      onStateChange(res);
      if (res.projects[0]) onSelectProject(res.projects[0].id);
      notify("Проект удалён");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось удалить проект");
    }
  }

  return (
    <div className="dash-shell">
      <div className="dash-head">
        <div>
          <h1>Проекты ЖК и встраивание (Embed)</h1>
          <p className="muted">
            Создавайте любые жилые комплексы в админке и вставляйте их интерактивную планировку на любой внешний сайт (Tilda, WordPress, Bitrix, Next.js).
          </p>
        </div>
        <button type="button" className="btn-accent" onClick={() => setShowNew(!showNew)}>
          <Plus size={15} /> Новый ЖК / Объект
        </button>
      </div>

      {showNew && (
        <form className="panel create-proj-form" onSubmit={handleCreate}>
          <div className="cp-grid">
            <label className="field">
              <span>Название ЖК *</span>
              <input required placeholder="Например, ЖК «Гармония»" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="field">
              <span>Slug для ссылки (латиница)</span>
              <input placeholder="garmoniya" value={slug} onChange={(e) => setSlug(e.target.value)} />
            </label>
            <label className="field">
              <span>Адрес</span>
              <input placeholder="ул. Медерова, 26" value={address} onChange={(e) => setAddress(e.target.value)} />
            </label>
            <label className="field">
              <span>Срок сдачи</span>
              <input value={delivery} onChange={(e) => setDelivery(e.target.value)} />
            </label>
            <label className="field">
              <span>Этажей</span>
              <input type="number" min={1} max={25} value={floors} onChange={(e) => setFloors(Number(e.target.value))} />
            </label>
            <div className="field">
              <span>Фото фасада (опционально)</span>
              <button type="button" className="mini-btn" onClick={() => fileRef.current?.click()}>
                <Upload size={14} /> {facadeUrl ? "Фото загружено ✓" : "Выбрать PNG/JPG"}
              </button>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={handleFacadeFile} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button type="submit" className="btn-accent">Создать проект</button>
            <button type="button" className="mini-btn" onClick={() => setShowNew(false)}>Отмена</button>
          </div>
        </form>
      )}

      <div className="embed-layout">
        {/* LEFT: PROJECTS LIST */}
        <div className="panel dash-card">
          <div className="panel-head">
            <span className="panel-title">Ваши объекты ({state.projects.length})</span>
          </div>
          <div className="list-col">
            {state.projects.map((p) => (
              <div
                key={p.id}
                className={`proj-select-card ${p.id === active?.id ? "active" : ""}`}
                onClick={() => onSelectProject(p.id)}
              >
                <div>
                  <strong>{p.name}</strong>
                  <div className="mono small muted">/?embed={p.slug}</div>
                </div>
                <div style={{ display: "flex", gap: 4 }}>
                  <button
                    type="button"
                    className="icon-ghost"
                    title="Редактировать планы"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectProject(p.id);
                      onOpenEditor();
                    }}
                  >
                    <PenTool size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-ghost danger"
                    title="Удалить проект"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(p.id);
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* RIGHT: EMBED CODE GENERATOR + LIVE PREVIEW */}
        {active && (
          <div className="panel dash-card">
            <div className="panel-head">
              <span className="panel-title"><Code2 size={15} /> Встраивание «{active.name}» на любой сайт</span>
              <a href={directUrl} target="_blank" rel="noopener noreferrer" className="btn-accent sm">
                <ExternalLink size={13} /> Открыть как клиент
              </a>
            </div>

            <div className="embed-blocks">
              <div className="embed-code-box">
                <div className="ecb-head">
                  <span>1. Вставка через &lt;iframe&gt; (Tilda, WordPress, HTML)</span>
                  <button type="button" className="mini-btn" onClick={() => copyText("iframe", iframeCode)}>
                    {copiedKey === "iframe" ? <Check size={13} /> : <Copy size={13} />}
                    {copiedKey === "iframe" ? "Скопировано" : "Копировать"}
                  </button>
                </div>
                <pre className="mono">{iframeCode}</pre>
              </div>

              <div className="embed-code-box">
                <div className="ecb-head">
                  <span>2. Вставка через JS-виджет (&lt;script&gt;)</span>
                  <button type="button" className="mini-btn" onClick={() => copyText("script", scriptCode)}>
                    {copiedKey === "script" ? <Check size={13} /> : <Copy size={13} />}
                    {copiedKey === "script" ? "Скопировано" : "Копировать"}
                  </button>
                </div>
                <pre className="mono">{scriptCode}</pre>
              </div>

              <div className="embed-preview-wrap">
                <div className="ecb-head">
                  <span>Живой предпросмотр встроенного виджета (без доступа к админке)</span>
                  <span className="mono small muted">{directUrl}</span>
                </div>
                <iframe src={directUrl} title={active.name} className="embed-live-iframe" />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
