import React, { useState } from "react";
import { ArrowDown, ArrowUpRight, Lock, MapPin, Phone, Calculator } from "lucide-react";
import { formatMoney, STATUS_META, type PublicProjectState } from "../types";
import { PublicViewer } from "./PublicViewer";

interface Props {
  data: PublicProjectState;
  onDataChange: (next: PublicProjectState) => void;
  notify: (msg: string) => void;
  onOpenCrm: () => void;
}

export const DeveloperSite: React.FC<Props> = ({ data, onDataChange, notify, onOpenCrm }) => {
  const { project, units } = data;
  const freeUnits = units.filter((u) => u.status === "available");
  const minPrice = freeUnits.length ? Math.min(...freeUnits.map((u) => u.price)) : 65000;
  const minArea = units.length ? Math.min(...units.map((u) => u.area)) : 48;
  const maxArea = units.length ? Math.max(...units.map((u) => u.area)) : 103;

  // Catalog filter
  const [catRooms, setCatRooms] = useState<number>(0);
  const catalogUnits = freeUnits.filter((u) => (catRooms === 0 ? true : u.rooms === catRooms)).slice(0, 6);

  // Live Installment Calculator
  const [calcPrice, setCalcPrice] = useState<number>(minPrice);
  const [downPct, setDownPct] = useState<number>(30);
  const [months, setMonths] = useState<number>(24);
  const downPayment = Math.round((calcPrice * downPct) / 100);
  const monthlyPayment = Math.round((calcPrice - downPayment) / Math.max(1, months));

  return (
    <div className="site-root">
      {/* FULL-BLEED CINEMATIC ARCHITECTURAL HERO */}
      <section id="hero" className="lux-hero">
        <img src="/facade.jpg" alt={project.name} className="lux-hero-img" />
        <div className="lux-hero-scrim" aria-hidden="true" />

        <header className="lux-nav">
          <div className="site-wrap lux-nav-inner">
            <a href="#hero" className="lux-brand">
              <span className="lux-brand-mark" />
              <span>{project.name}</span>
            </a>

            <nav className="lux-links" aria-label="Навигация">
              <a href="#selector">Выбор на фасаде</a>
              <a href="#catalog">Планировки</a>
              <a href="#calculator">Рассрочка 0%</a>
              <a href="#architecture">Архитектура</a>
            </nav>

            <div className="lux-nav-right">
              <a href="#selector" className="lux-cta-pill">Подобрать квартиру</a>
              <button type="button" className="lux-crm-pill" onClick={onOpenCrm}>
                <Lock size={13} /> CRM
              </button>
            </div>
          </div>
        </header>

        <div className="site-wrap lux-hero-content">
          <div className="lux-hero-bottom">
            <div className="lux-hero-left">
              <p className="lux-kicker">{project.address} · Сдача {project.delivery_date}</p>
              <h1>
                Клубный дом из <em>натурального травертина</em>
              </h1>
              <p className="lux-lead">
                Шесть этажей тишины, панорамное остекление и закрытый двор-парк. Планировки от {minArea} до {maxArea} м² с живыми статусами напрямую из отдела продаж.
              </p>
              <div className="lux-hero-btns">
                <a href="#selector" className="lux-btn-gold">
                  Выбрать этаж на фасаде <ArrowDown size={15} />
                </a>
                <a href="#catalog" className="lux-btn-glass">Каталог квартир ({freeUnits.length})</a>
              </div>
            </div>

            <div className="lux-hero-metrics">
              <div className="lux-hm-item">
                <span>Свободно сейчас</span>
                <strong className="mono">{freeUnits.length} кв.</strong>
              </div>
              <div className="lux-hm-item">
                <span>Стоимость от</span>
                <strong className="mono">{formatMoney(minPrice)}</strong>
              </div>
              <div className="lux-hm-item">
                <span>Высота потолков</span>
                <strong className="mono">3.10 м</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* INTERACTIVE 3-STEP APARTMENT SELECTOR */}
      <section id="selector" className="lux-sec">
        <div className="site-wrap">
          <div className="lux-sec-head split">
            <div>
              <span className="lux-label">Интерактивный выбор</span>
              <h2>Выберите этаж, квартиру и планировку</h2>
            </div>
            <p className="lux-sec-desc">
              Наведите на этаж на фасаде, изучите план этажа и оставьте заявку — статус обновится в CRM отдела продаж мгновенно.
            </p>
          </div>

          <div className="site-widget-shell">
            <PublicViewer data={data} onDataChange={onDataChange} notify={notify} />
          </div>
        </div>
      </section>

      {/* FILTERABLE APARTMENT CATALOG */}
      <section id="catalog" className="lux-sec alt">
        <div className="site-wrap">
          <div className="lux-sec-head split">
            <div>
              <span className="lux-label">Свободные квартиры</span>
              <h2>Актуальные предложения</h2>
            </div>

            <div className="lux-cat-filters">
              {[0, 1, 2, 3].map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`lux-fbtn ${catRooms === r ? "active" : ""}`}
                  onClick={() => setCatRooms(r)}
                >
                  {r === 0 ? `Все (${freeUnits.length})` : `${r}-комнатные`}
                </button>
              ))}
            </div>
          </div>

          <div className="lux-catalog-grid">
            {catalogUnits.map((u) => (
              <div key={u.id} className="lux-apt-card">
                <div className="lac-top">
                  <span className="mono lac-code">Кв. {u.code}</span>
                  <span className="lac-status" style={{ color: STATUS_META[u.status].color }}>
                    ● {STATUS_META[u.status].label}
                  </span>
                </div>

                {/* Minimalist CAD mini-preview */}
                <div className="lac-plan-box">
                  <svg viewBox="0 0 220 120" width="100%" height="110" fill="none">
                    <rect x="18" y="14" width="184" height="92" fill="#FAF9F6" stroke="#181A1F" strokeWidth="2.4" />
                    <line x1="112" y1="14" x2="112" y2="76" stroke="#181A1F" strokeWidth="1.5" />
                    <line x1="18" y1="76" x2="152" y2="76" stroke="#181A1F" strokeWidth="1.5" />
                    {u.rooms >= 2 && <line x1="152" y1="14" x2="152" y2="106" stroke="#9CA3AF" strokeWidth="1.2" />}
                    <text x="64" y="48" textAnchor="middle" fill="#6B7280" fontSize="9.5" fontFamily="monospace">{u.rooms}К · {u.area} м²</text>
                  </svg>
                </div>

                <div className="lac-specs mono">
                  <span>{u.floor} этаж</span>
                  <span>·</span>
                  <span>{u.area} м²</span>
                  <span>·</span>
                  <span>{formatMoney(u.price_per_m2)}/м²</span>
                </div>

                <div className="lac-foot">
                  <strong className="mono">{formatMoney(u.price)}</strong>
                  <a
                    href="#calculator"
                    className="lac-calc-link"
                    onClick={() => setCalcPrice(u.price)}
                  >
                    Рассчитать <ArrowUpRight size={14} />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* LIVE INSTALLMENT CALCULATOR */}
      <section id="calculator" className="lux-sec">
        <div className="site-wrap lux-calc-grid">
          <div>
            <span className="lux-label">Финансовые условия</span>
            <h2>Рассрочка 0% от застройщика</h2>
            <p className="lux-sec-desc" style={{ marginBottom: 28 }}>
              Подберите комфортный первоначальный взнос и срок выплаты — расчёт обновляется мгновенно.
            </p>

            <div className="calc-controls">
              <label className="calc-field">
                <div className="cf-head">
                  <span>Стоимость квартиры</span>
                  <strong className="mono">{formatMoney(calcPrice)}</strong>
                </div>
                <input
                  type="range"
                  min={55000}
                  max={160000}
                  step={1000}
                  value={calcPrice}
                  onChange={(e) => setCalcPrice(Number(e.target.value))}
                />
              </label>

              <label className="calc-field">
                <div className="cf-head">
                  <span>Первоначальный взнос ({downPct}%)</span>
                  <strong className="mono">{formatMoney(downPayment)}</strong>
                </div>
                <input
                  type="range"
                  min={20}
                  max={70}
                  step={5}
                  value={downPct}
                  onChange={(e) => setDownPct(Number(e.target.value))}
                />
              </label>

              <div className="calc-field">
                <div className="cf-head"><span>Срок рассрочки</span></div>
                <div className="calc-months">
                  {[12, 18, 24, 36].map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`lux-fbtn ${months === m ? "active" : ""}`}
                      onClick={() => setMonths(m)}
                    >
                      {m} мес.
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="calc-result-card">
            <div className="crc-top">
              <Calculator size={18} color="#B89352" />
              <span>Индивидуальный график</span>
            </div>
            <div className="crc-big">
              <span>Ежемесячный платёж</span>
              <strong className="mono">{formatMoney(monthlyPayment)} / мес</strong>
            </div>
            <div className="crc-rows">
              <div><span>Первоначальный взнос</span><strong className="mono">{formatMoney(downPayment)}</strong></div>
              <div><span>Остаток на {months} мес.</span><strong className="mono">{formatMoney(calcPrice - downPayment)}</strong></div>
              <div><span>Переплата</span><strong className="mono" style={{ color: "#1B5E43" }}>0%</strong></div>
            </div>
            <a href="#selector" className="lux-btn-gold full">Выбрать квартиру под этот бюджет</a>
          </div>
        </div>
      </section>

      {/* EDITORIAL ARCHITECTURE NUMBERS (NO GENERIC ICON CARDS!) */}
      <section id="architecture" className="lux-sec alt">
        <div className="site-wrap">
          <div className="lux-sec-head">
            <span className="lux-label">Архитектура и материалы</span>
            <h2>Дом, который красиво стареет</h2>
          </div>

          <div className="lux-arch-strip">
            <div className="lux-arch-col">
              <strong className="lux-big-num">100%</strong>
              <h3>Натуральный травертин</h3>
              <p>Вентилируемый фасад из отборного кыргызского травертина и анодированного бронзового профиля.</p>
            </div>
            <div className="lux-arch-col">
              <strong className="lux-big-num">3.10 м</strong>
              <h3>Панорамные потолки</h3>
              <p>Увеличенные оконные проёмы и тёплый алюминиевый профиль наполняют комнаты естественным светом.</p>
            </div>
            <div className="lux-arch-col">
              <strong className="lux-big-num">0</strong>
              <h3>Машин во дворе</h3>
              <p>Приватный двор-парк с взрослыми деревьями, а автомобили спускаются сразу в подземный паркинг.</p>
            </div>
          </div>
        </div>
      </section>

      {/* SALES OFFICE & FOOTER */}
      <footer className="lux-footer">
        <div className="site-wrap lux-footer-grid">
          <div>
            <div className="lux-brand dark">
              <span className="lux-brand-mark" />
              <span>{project.name}</span>
            </div>
            <p className="muted" style={{ maxWidth: 380, marginTop: 12 }}>
              Офис продаж открыт ежедневно с 09:00 до 19:00. Покажем макет дома и рассчитаем персональные условия.
            </p>
            <div className="lux-contacts">
              <span><MapPin size={15} /> {project.address}, Бишкек</span>
              <span className="mono"><Phone size={15} /> +996 555 000 120</span>
            </div>
          </div>

          <div className="lux-crm-box">
            <h4>Для отдела продаж и застройщиков</h4>
            <p className="muted">
              Управляйте проектами, рисуйте планировки, принимайте заявки в CRM и получайте Embed-код для любого сайта.
            </p>
            <button type="button" className="lux-btn-dark" onClick={onOpenCrm}>
              <Lock size={14} /> Войти в PlanFlow CRM
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
