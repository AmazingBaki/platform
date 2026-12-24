import React, { useRef, useState } from "react";
import { Check, Code2, Copy, ExternalLink, Plus, Upload, X } from "lucide-react";
import { api } from "../api";
import type { AppState, Project } from "../types";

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
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("IV кв. 2027");
  const [floorsCount, setFloorsCount] = useState(6);
  const [facadeUrl, setFacadeUrl] = useState("");
  const [embedModalProj, setEmbedModalProj] = useState<Project | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const origin = window.location.origin;

  const filtered = state.projects.filter((p) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return p.name.toLowerCase().includes(q) || p.address.toLowerCase().includes(q);
  });

  async function copyText(key: string, txt: string) {
    try {
      await navigator.clipboard.writeText(txt);
      setCopiedKey(key);
      notify("Код скопирован");
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      notify("Не удалось скопировать код");
    }
  }

  function handleFacadeFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setFacadeUrl(String(reader.result));
    reader.readAsDataURL(f);
    e.target.value = "";
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const createdName = name.trim();
    try {
      const res = await api.createProject({
        name: createdName,
        address: address.trim() || "ул. Центральная, 1",
        delivery_date: deliveryDate.trim() || "IV кв. 2027",
        floors_count: floorsCount,
        facade_url: facadeUrl || undefined,
      });
      onStateChange(res);
      onSelectProject(res.id);
      setShowNew(false);
      setName("");
      setAddress("");
      setFacadeUrl("");
      notify(`Объект «${createdName}» добавлен`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось создать объект");
    }
  }

  async function handleDelete(proj: Project) {
    if (state.projects.length <= 1) {
      notify("Должен остаться хотя бы один объект");
      return;
    }
    try {
      const res = await api.deleteProject(proj.id);
      onStateChange(res);
      if (res.projects[0]) onSelectProject(res.projects[0].id);
      notify(`Объект «${proj.name}» удалён`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Не удалось удалить объект");
    }
  }

  return (
    <div className="dash-shell wp-users-wrap">
      {/* WORDPRESS-STYLE TITLE + ADD BUTTON */}
      <div className="wp-title-row">
        <h1>Объекты (ЖК)</h1>
        <button type="button" className="mini-btn" onClick={() => setShowNew((v) => !v)}>
          <Plus size={14} /> {showNew ? "Скрыть форму" : "Добавить новый"}
        </button>
      </div>

      {/* SIMPLE COLLAPSIBLE ADD FORM */}
      {showNew && (
        <form className="panel" style={{ marginBottom: 18 }} onSubmit={handleCreate}>
          <div className="panel-head">
            <span className="panel-title">Новый жилой комплекс</span>
          </div>
          <table className="wp-form-table">
            <tbody>
              <tr>
                <th><label htmlFor="np-name">Название ЖК *</label></th>
                <td>
                  <input id="np-name" required placeholder="Например, ЖК «Гармония»" value={name} onChange={(e) => setName(e.target.value)} />
                </td>
              </tr>
              <tr>
                <th><label htmlFor="np-addr">Адрес</label></th>
                <td>
                  <input id="np-addr" placeholder="ул. Токомбаева, 26" value={address} onChange={(e) => setAddress(e.target.value)} />
                </td>
              </tr>
              <tr>
                <th><label htmlFor="np-deliv">Срок сдачи</label></th>
                <td>
                  <input id="np-deliv" placeholder="IV кв. 2027" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
                </td>
              </tr>
              <tr>
                <th><label htmlFor="np-floors">Количество этажей</label></th>
                <td>
                  <input id="np-floors" type="number" min={1} max={35} value={floorsCount} onChange={(e) => setFloorsCount(Number(e.target.value))} />
                </td>
              </tr>
              <tr>
                <th>Фото фасада</th>
                <td>
                  <button type="button" className="mini-btn" onClick={() => fileRef.current?.click()}>
                    <Upload size={14} /> {facadeUrl ? "Фото выбрано (заменить)" : "Загрузить фото фасада (необязательно)"}
                  </button>
                  <input ref={fileRef} type="file" accept="image/*" hidden onChange={handleFacadeFile} />
                </td>
              </tr>
            </tbody>
          </table>
          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            <button type="submit" className="btn-accent">Создать объект</button>
            <button type="button" className="mini-btn" onClick={() => setShowNew(false)}>Отмена</button>
          </div>
        </form>
      )}

      {/* FILTER / SEARCH BAR */}
      <div className="wp-filter-row">
        <span className="wp-displaying-num">Всего объектов: {filtered.length}</span>
        <div className="wp-search-box">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Найти ЖК по названию или адресу..."
          />
        </div>
      </div>

      {/* CLEAN WORDPRESS-STYLE TABLE OF PROJECTS */}
      <div className="wp-table-wrap">
        <table className="wp-list-table">
          <thead>
            <tr>
              <th>Название ЖК</th>
              <th>Адрес</th>
              <th>Срок сдачи</th>
              <th className="num-col">Этажей</th>
              <th className="num-col">Квартиры</th>
              <th>Статус</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((proj) => {
              const isSelected = proj.id === activeProjectId;
              const projUnits = state.units.filter((u) => u.project_id === proj.id);
              const freeCount = projUnits.filter((u) => u.status === "available").length;
              return (
                <tr key={proj.id}>
                  <td className="wp-user-col">
                    <strong>{proj.name}</strong>
                    <div className="wp-row-actions">
                      {!isSelected && (
                        <>
                          <button type="button" onClick={() => onSelectProject(proj.id)}>
                            Выбрать
                          </button>
                          <span className="wp-sep">|</span>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProject(proj.id);
                          onOpenEditor();
                        }}
                      >
                        Фасад и этажи
                      </button>
                      <span className="wp-sep">|</span>
                      <a href={`/?project=${proj.slug}`} target="_blank" rel="noopener noreferrer" className="wp-link">
                        Открыть сайт
                      </a>
                      <span className="wp-sep">|</span>
                      <button type="button" onClick={() => setEmbedModalProj(proj)}>
                        Код для сайта
                      </button>
                      {state.projects.length > 1 && (
                        <>
                          <span className="wp-sep">|</span>
                          <button type="button" className="delete" onClick={() => handleDelete(proj)}>
                            Удалить
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                  <td>{proj.address || "—"}</td>
                  <td className="mono">{proj.delivery_date}</td>
                  <td className="num-col mono">{proj.floors_count}</td>
                  <td className="num-col mono">
                    {freeCount} / {projUnits.length}
                  </td>
                  <td>
                    {isSelected ? (
                      <span style={{ color: "#22C55E", fontWeight: 600 }}>● Выбран</span>
                    ) : (
                      <button type="button" className="mini-btn" onClick={() => onSelectProject(proj.id)}>
                        Выбрать
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* OPTIONAL EMBED CODE MODAL (ONLY WHEN CLICKED) */}
      {embedModalProj && (
        <div className="o2-modal-bg" onClick={() => setEmbedModalProj(null)}>
          <div className="o2-modal" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="o2-modal-close" onClick={() => setEmbedModalProj(null)} aria-label="Закрыть">
              <X size={18} />
            </button>
            <span className="o2-m-sub">Вставка на сторонний сайт</span>
            <h2 className="o2-m-title">{embedModalProj.name}</h2>
            <p className="muted small" style={{ marginBottom: 14 }}>
              Скопируйте этот код и вставьте на любой сайт (Tilda, WordPress и др.) — заявки будут попадать сразу в вашу CRM.
            </p>
            <div className="embed-code-box" style={{ marginBottom: 12 }}>
              <div className="ecb-head">
                <span className="mono small"><Code2 size={13} /> HTML-код (iframe)</span>
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() =>
                    copyText(
                      "iframe",
                      `<iframe src="${origin}/?embed=${embedModalProj.slug}" width="100%" height="760" style="border:0;border-radius:12px" loading="lazy"></iframe>`
                    )
                  }
                >
                  {copiedKey === "iframe" ? <Check size={13} /> : <Copy size={13} />}
                  {copiedKey === "iframe" ? "Скопировано" : "Копировать"}
                </button>
              </div>
              <pre className="mono">{`<iframe src="${origin}/?embed=${embedModalProj.slug}" width="100%" height="760" style="border:0;border-radius:12px" loading="lazy"></iframe>`}</pre>
            </div>
            <a
              href={`/?embed=${embedModalProj.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mini-btn"
              style={{ justifyContent: "center" }}
            >
              <ExternalLink size={14} /> Открыть чистый виджет в новой вкладке
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
