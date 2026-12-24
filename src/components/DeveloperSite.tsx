import React from "react";
import { ArrowDown, Lock, MapPin, Phone, Shield, Sun, Trees, Car } from "lucide-react";
import { formatMoney, type PublicProjectState } from "../types";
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
  const minPrice = freeUnits.length ? Math.min(...freeUnits.map((u) => u.price)) : 0;
  const minArea = units.length ? Math.min(...units.map((u) => u.area)) : 48;
  const maxArea = units.length ? Math.max(...units.map((u) => u.area)) : 103;

  return (
    <div className="site-root">
      {/* WEBSITE TOP NAVIGATION */}
      <header className="site-nav">
        <div className="site-wrap site-nav-inner">
          <a href="#hero" className="site-brand">
            <span className="site-brand-mark" />
            <span>{project.name}</span>
          </a>

          <nav className="site-links" aria-label="Навигация">
            <a href="#selector">Выбор квартиры</a>
            <a href="#about">О комплексе</a>
            <a href="#location">Расположение</a>
            <a href="#sales">Отдел продаж</a>
          </nav>

          <div className="site-nav-right">
            <a href="#selector" className="site-cta-sm">Подобрать планировку</a>
            <button type="button" className="site-crm-btn" onClick={onOpenCrm}>
              <Lock size={13} /> Вход в CRM
            </button>
          </div>
        </div>
      </header>

      {/* HERO BANNER */}
      <section id="hero" className="site-hero">
        <div className="site-wrap site-hero-grid">
          <div className="site-hero-copy">
            <p className="site-eyebrow">{project.address} · Сдача {project.delivery_date}</p>
            <h1>Клубный дом из натурального травертина в тихом центре</h1>
            <p className="site-lead">
              Шесть этажей, панорамное остекление, закрытый двор-парк без машин и продуманные планировки от {minArea} до {maxArea} м².
            </p>
            <div className="site-hero-actions">
              <a href="#selector" className="site-btn-primary">
                Выбрать квартиру <ArrowDown size={15} />
              </a>
              <a href="#sales" className="site-btn-outline">Записаться на показ</a>
            </div>

            <div className="site-hero-facts">
              <div>
                <strong className="mono">{freeUnits.length}</strong>
                <span>квартир в продаже</span>
              </div>
              <div>
                <strong className="mono">{minPrice ? `от ${formatMoney(minPrice)}` : "по запросу"}</strong>
                <span>стоимость</span>
              </div>
              <div>
                <strong className="mono">{project.floors_count} этажей</strong>
                <span>клубный формат</span>
              </div>
            </div>
          </div>

          <div className="site-hero-media">
            <img src="/facade.jpg" alt={project.name} />
          </div>
        </div>
      </section>

      {/* EMBEDDED INTERACTIVE 3-STEP APARTMENT SELECTOR */}
      <section id="selector" className="site-selector-sec">
        <div className="site-wrap">
          <div className="site-sec-head">
            <div>
              <h2>Интерактивный выбор квартиры</h2>
              <p className="muted">
                Наведите на этаж на фасаде, выберите квартиру на плане и оставьте заявку — все статусы обновляются в реальном времени из CRM отдела продаж.
              </p>
            </div>
          </div>

          <div className="site-widget-shell">
            <PublicViewer data={data} onDataChange={onDataChange} notify={notify} />
          </div>
        </div>
      </section>

      {/* ABOUT / ARCHITECTURE FEATURES */}
      <section id="about" className="site-features-sec">
        <div className="site-wrap">
          <div className="site-sec-head">
            <h2>Архитектура и комфорт</h2>
            <p className="muted">Натуральные материалы, тихие дворы и инженерные решения без компромиссов.</p>
          </div>

          <div className="site-feat-grid">
            <div className="site-feat-card">
              <Trees size={22} color="#1E7E5A" />
              <h3>Закрытый двор-парк</h3>
              <p>Ландшафтное озеленение, детские площадки и прогулочные зоны полностью без автомобилей.</p>
            </div>
            <div className="site-feat-card">
              <Sun size={22} color="#CFA255" />
              <h3>Панорамный свет</h3>
              <p>Потолки 3.10 м, энергоэффективные стеклопакеты и просторные лоджии в каждой квартире.</p>
            </div>
            <div className="site-feat-card">
              <Car size={22} color="#1E7E5A" />
              <h3>Подземный паркинг</h3>
              <p>Тёплый паркинг с прямым спуском на бесшумном лифте прямо к вашему этажу.</p>
            </div>
            <div className="site-feat-card">
              <Shield size={22} color="#CFA255" />
              <h3>Безопасность 24/7</h3>
              <p>Закрытая территория, видеодомофония, контроль доступа и консьерж-сервис в лобби.</p>
            </div>
          </div>
        </div>
      </section>

      {/* LOCATION & SALES OFFICE */}
      <section id="location" className="site-sales-sec">
        <div id="sales" className="site-wrap site-sales-grid">
          <div>
            <h2>Отдел продаж</h2>
            <p className="muted" style={{ maxWidth: 460 }}>
              Приезжайте в офис продаж, чтобы посмотреть макет дома, образцы отделки фасада и обсудить индивидуальные условия рассрочки.
            </p>
            <div className="site-contact-list">
              <div><MapPin size={16} color="#1E7E5A" /> <span>{project.address}, Бишкек</span></div>
              <div><Phone size={16} color="#1E7E5A" /> <span className="mono">+996 555 000 120 · Ежедневно 09:00–19:00</span></div>
            </div>
          </div>

          <div className="site-sales-card">
            <h3>Для застройщиков и менеджеров</h3>
            <p className="muted">
              Этот сайт подключён к системе <strong>PlanFlow CRM</strong>. Войдите в админку, чтобы создавать новые ЖК, рисовать планировки и получать embed-код для любого сайта.
            </p>
            <button type="button" className="site-btn-primary" onClick={onOpenCrm}>
              <Lock size={14} /> Открыть CRM и Редактор
            </button>
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <div className="site-wrap site-footer-inner">
          <span>© 2026 {project.name}</span>
          <span>Powered by PlanFlow CRM</span>
        </div>
      </footer>
    </div>
  );
};
