import React, { useEffect, useState } from "react";
import { RotateCcw, Save } from "lucide-react";
import { api } from "../api";
import { DEFAULT_SITE_CONTENT, getSiteContent, type AppState, type SiteContent } from "../types";

interface Props {
  state: AppState;
  projectId: string;
  onStateChange: (next: AppState) => void;
  notify: (msg: string) => void;
}

export const SiteContentEditor: React.FC<Props> = ({ state, projectId, onStateChange, notify }) => {
  const proj = state.projects.find((p) => p.id === projectId) || state.projects[0];

  const [name, setName] = useState(proj?.name || "");
  const [address, setAddress] = useState(proj?.address || "");
  const [deliveryDate, setDeliveryDate] = useState(proj?.delivery_date || "");
  const [floorsCount, setFloorsCount] = useState(proj?.floors_count || 6);
  const [content, setContent] = useState<SiteContent>(() => getSiteContent(proj));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!proj) return;
    setName(proj.name);
    setAddress(proj.address);
    setDeliveryDate(proj.delivery_date);
    setFloorsCount(proj.floors_count);
    setContent(getSiteContent(proj));
  }, [proj?.id]);

  if (!proj) return <div className="dash-shell"><p className="muted">Сначала создайте проект.</p></div>;

  function setField<K extends keyof SiteContent>(key: K, value: SiteContent[K]) {
    setContent((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateProject(proj.id, {
        name: name.trim() || proj.name,
        address: address.trim(),
        delivery_date: deliveryDate.trim(),
        floors_count: floorsCount,
        site_content: content,
      });
      onStateChange(res);
      notify(`Контент сайта для «${name.trim() || proj.name}» сохранён`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Ошибка сохранения контента");
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    setContent({ ...DEFAULT_SITE_CONTENT });
    notify("Тексты сброшены к стандартным — нажмите «Сохранить на сайт»");
  }

  return (
    <form className="dash-shell" onSubmit={handleSave}>
      <div className="dash-head">
        <div>
          <h1>Контент и тексты сайта — {proj.name}</h1>
          <p className="muted">
            Редактируйте любые заголовки, описания, контакты офиса продаж, курс валют и прайс-лист сметы без правки кода.
          </p>
        </div>
        <div className="dash-head-actions">
          <button type="button" className="mini-btn" onClick={handleReset}>
            <RotateCcw size={14} /> Сбросить
          </button>
          <button type="submit" className="btn-accent" disabled={saving}>
            <Save size={14} /> {saving ? "Сохранение..." : "Сохранить на сайт"}
          </button>
        </div>
      </div>

      {/* 1. ОСНОВНЫЕ ДАННЫЕ ЖК */}
      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head"><span className="panel-title">1. Основные данные объекта</span></div>
        <table className="wp-form-table">
          <tbody>
            <tr>
              <th><label htmlFor="cms-name">Название ЖК</label></th>
              <td><input id="cms-name" value={name} onChange={(e) => setName(e.target.value)} required /></td>
            </tr>
            <tr>
              <th><label htmlFor="cms-addr">Адрес объекта</label></th>
              <td><input id="cms-addr" value={address} onChange={(e) => setAddress(e.target.value)} /></td>
            </tr>
            <tr>
              <th><label htmlFor="cms-deliv">Срок сдачи</label></th>
              <td><input id="cms-deliv" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} /></td>
            </tr>
            <tr>
              <th><label htmlFor="cms-floors">Этажность дома</label></th>
              <td><input id="cms-floors" type="number" min={1} max={35} value={floorsCount} onChange={(e) => setFloorsCount(Number(e.target.value))} /></td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* 2. ГЛАВНЫЙ ЭКРАН (HERO) И ЗАГОЛОВКИ СЕКЦИЙ */}
      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head"><span className="panel-title">2. Главный экран (Hero) и заголовки секций</span></div>
        <table className="wp-form-table">
          <tbody>
            <tr>
              <th><label htmlFor="cms-hero-t">Главный заголовок (H1)</label></th>
              <td><input id="cms-hero-t" value={content.hero_title} onChange={(e) => setField("hero_title", e.target.value)} /></td>
            </tr>
            <tr>
              <th><label htmlFor="cms-hero-l">Описание в Hero</label></th>
              <td>
                <textarea
                  id="cms-hero-l"
                  rows={3}
                  style={{ width: "100%", maxWidth: 540 }}
                  value={content.hero_lead}
                  onChange={(e) => setField("hero_lead", e.target.value)}
                />
              </td>
            </tr>
            <tr>
              <th><label htmlFor="cms-ceil">Высота потолков</label></th>
              <td><input id="cms-ceil" value={content.ceiling_height} onChange={(e) => setField("ceiling_height", e.target.value)} /></td>
            </tr>
            <tr>
              <th><label htmlFor="cms-sel-t">Заголовок выбора на фасаде</label></th>
              <td><input id="cms-sel-t" value={content.selector_title} onChange={(e) => setField("selector_title", e.target.value)} /></td>
            </tr>
            <tr>
              <th><label htmlFor="cms-sel-d">Подзаголовок выбора</label></th>
              <td><input id="cms-sel-d" value={content.selector_desc} onChange={(e) => setField("selector_desc", e.target.value)} /></td>
            </tr>
            <tr>
              <th><label htmlFor="cms-cat-t">Заголовок каталога квартир</label></th>
              <td><input id="cms-cat-t" value={content.catalog_title} onChange={(e) => setField("catalog_title", e.target.value)} /></td>
            </tr>
            <tr>
              <th><label htmlFor="cms-calc-t">Заголовок калькулятора сметы</label></th>
              <td><input id="cms-calc-t" value={content.calc_title} onChange={(e) => setField("calc_title", e.target.value)} /></td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* 3. БЛОК АРХИТЕКТУРЫ */}
      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head"><span className="panel-title">3. Блок «Архитектура и интерьеры»</span></div>
        <table className="wp-form-table">
          <tbody>
            <tr>
              <th><label htmlFor="cms-arch-t">Заголовок блока</label></th>
              <td><input id="cms-arch-t" value={content.arch_title} onChange={(e) => setField("arch_title", e.target.value)} /></td>
            </tr>
            <tr>
              <th><label htmlFor="cms-arch-d">Описание</label></th>
              <td>
                <textarea
                  id="cms-arch-d"
                  rows={2}
                  style={{ width: "100%", maxWidth: 540 }}
                  value={content.arch_desc}
                  onChange={(e) => setField("arch_desc", e.target.value)}
                />
              </td>
            </tr>
            <tr>
              <th>Показатель 1 (значение / подпись)</th>
              <td style={{ display: "flex", gap: 8, maxWidth: 540 }}>
                <input style={{ maxWidth: 110 }} value={content.arch_stat1_val} onChange={(e) => setField("arch_stat1_val", e.target.value)} />
                <input value={content.arch_stat1_lbl} onChange={(e) => setField("arch_stat1_lbl", e.target.value)} />
              </td>
            </tr>
            <tr>
              <th>Показатель 2 (значение / подпись)</th>
              <td style={{ display: "flex", gap: 8, maxWidth: 540 }}>
                <input style={{ maxWidth: 110 }} value={content.arch_stat2_val} onChange={(e) => setField("arch_stat2_val", e.target.value)} />
                <input value={content.arch_stat2_lbl} onChange={(e) => setField("arch_stat2_lbl", e.target.value)} />
              </td>
            </tr>
            <tr>
              <th>Показатель 3 (значение / подпись)</th>
              <td style={{ display: "flex", gap: 8, maxWidth: 540 }}>
                <input style={{ maxWidth: 110 }} value={content.arch_stat3_val} onChange={(e) => setField("arch_stat3_val", e.target.value)} />
                <input value={content.arch_stat3_lbl} onChange={(e) => setField("arch_stat3_lbl", e.target.value)} />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* 4. КОНТАКТЫ ОФИСА ПРОДАЖ */}
      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head"><span className="panel-title">4. Контакты отдела продаж (футер сайта)</span></div>
        <table className="wp-form-table">
          <tbody>
            <tr>
              <th><label htmlFor="cms-phone">Телефон</label></th>
              <td><input id="cms-phone" value={content.office_phone} onChange={(e) => setField("office_phone", e.target.value)} /></td>
            </tr>
            <tr>
              <th><label htmlFor="cms-hours">Режим работы</label></th>
              <td><input id="cms-hours" value={content.office_hours} onChange={(e) => setField("office_hours", e.target.value)} /></td>
            </tr>
            <tr>
              <th><label htmlFor="cms-odesc">Текст приглашения</label></th>
              <td>
                <textarea
                  id="cms-odesc"
                  rows={2}
                  style={{ width: "100%", maxWidth: 540 }}
                  value={content.office_desc}
                  onChange={(e) => setField("office_desc", e.target.value)}
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* 5. ПРАЙС-ЛИСТ СМЕТЫ И КУРС ВАЛЮТ */}
      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head"><span className="panel-title">5. Прайс-лист калькулятора сметы и финансовые условия</span></div>
        <table className="wp-form-table">
          <tbody>
            <tr>
              <th>Курс 1 USD в сомах (KGS)</th>
              <td><input type="number" step="0.1" value={content.kgs_rate} onChange={(e) => setField("kgs_rate", Number(e.target.value))} /></td>
            </tr>
            <tr>
              <th>Отделка White Box ($ / м²)</th>
              <td><input type="number" value={content.rate_whitebox} onChange={(e) => setField("rate_whitebox", Number(e.target.value))} /></td>
            </tr>
            <tr>
              <th>Дизайнерский «Под ключ» ($ / м²)</th>
              <td><input type="number" value={content.rate_turnkey} onChange={(e) => setField("rate_turnkey", Number(e.target.value))} /></td>
            </tr>
            <tr>
              <th>Премиум + мебель ($ / м²)</th>
              <td><input type="number" value={content.rate_premium} onChange={(e) => setField("rate_premium", Number(e.target.value))} /></td>
            </tr>
            <tr>
              <th>Подземный паркинг ($)</th>
              <td><input type="number" value={content.price_parking} onChange={(e) => setField("price_parking", Number(e.target.value))} /></td>
            </tr>
            <tr>
              <th>Кладовая 4.5 м² ($)</th>
              <td><input type="number" value={content.price_storage} onChange={(e) => setField("price_storage", Number(e.target.value))} /></td>
            </tr>
            <tr>
              <th>Система «Умный дом» ($)</th>
              <td><input type="number" value={content.price_smarthome} onChange={(e) => setField("price_smarthome", Number(e.target.value))} /></td>
            </tr>
            <tr>
              <th>Оформление ДДУ и Госрегистр ($)</th>
              <td><input type="number" value={content.price_legal} onChange={(e) => setField("price_legal", Number(e.target.value))} /></td>
            </tr>
            <tr>
              <th>Скидка при 100% оплате (%)</th>
              <td><input type="number" step="0.5" value={content.full_pay_discount_pct} onChange={(e) => setField("full_pay_discount_pct", Number(e.target.value))} /></td>
            </tr>
            <tr>
              <th>Ставка ипотеки (% годовых)</th>
              <td><input type="number" step="0.5" value={content.mortgage_rate_pct} onChange={(e) => setField("mortgage_rate_pct", Number(e.target.value))} /></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div style={{ display: "flex", gap: 10 }}>
        <button type="submit" className="btn-accent" disabled={saving}>
          <Save size={14} /> {saving ? "Сохранение..." : "Сохранить все изменения на сайт"}
        </button>
      </div>
    </form>
  );
};
