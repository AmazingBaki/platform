import React from "react";
import { ArrowDown, ArrowUpRight, Building2, Calendar, Clock, MapPin, Phone } from "lucide-react";
import { formatMoney, type PublicProjectSummary } from "../types";

interface Props {
  projects: PublicProjectSummary[];
  loading?: boolean;
  error?: string | null;
  onOpenProject: (slug: string) => void;
}

export const DeveloperHome: React.FC<Props> = ({ projects, loading = false, error = null, onOpenProject }) => {
  const totalFree = projects.reduce((s, p) => s + (p.free_count || 0), 0);
  const priced = projects.filter((p) => p.min_price > 0);
  const globalMinPrice = priced.length ? Math.min(...priced.map((p) => p.min_price)) : 0;

  return (
    <div className="site-root">
      <header className="lux-nav">
        <div className="site-wrap lux-nav-inner">
          <a href="#hero" className="lux-brand">
            <span>AURA Development</span>
          </a>

          <nav className="lux-links" aria-label="Навигация">
            <a href="#projects">Жилые комплексы</a>
            <a href="#about">О компании</a>
            <a href="#contacts">Контакты</a>
          </nav>

          <div className="lux-nav-right">
            <a href="#projects" className="lux-cta-pill">Выбрать проект</a>
          </div>
        </div>
      </header>

      {/* COMPANY HERO */}
      <section id="hero" className="dev-hero">
        <div className="site-wrap dev-hero-grid">
          <div className="dev-hero-copy">
            <p className="dev-hero-kicker">Бишкек · Архитектурная недвижимость бизнес- и премиум-класса</p>
            <h1>Дома, в которых хочется жить десятилетиями</h1>
            <p className="dev-hero-lead">
              Проектируем и строим клубные жилые комплексы из натурального камня с продуманными планировками,
              закрытыми дворами-парками и прямыми продажами без посредников.
            </p>
            <div className="lux-hero-btns">
              <a href="#projects" className="lux-btn-gold">
                Смотреть объекты {loading ? "" : `(${projects.length})`} <ArrowDown size={15} />
              </a>
              <a href="#contacts" className="lux-btn-glass">Связаться с отделом продаж</a>
            </div>

            <div className="dev-hero-facts">
              <div className="dev-hf-item">
                <span>Проектов в продаже</span>
                <strong className="mono">{loading ? "—" : `${projects.length} ЖК`}</strong>
              </div>
              <div className="dev-hf-item">
                <span>Свободных квартир</span>
                <strong className="mono">{loading ? "—" : `${totalFree} кв.`}</strong>
              </div>
              <div className="dev-hf-item">
                <span>Стоимость от</span>
                <strong className="mono">{loading || !globalMinPrice ? "—" : formatMoney(globalMinPrice)}</strong>
              </div>
            </div>
          </div>

          <div className="dev-hero-media">
            <img src="/facade.jpg" alt="AURA Development — клубные жилые комплексы" />
          </div>
        </div>
      </section>

      {/* ALL COMPLEXES SHOWCASE */}
      <section id="projects" className="lux-sec alt">
        <div className="site-wrap">
          <div className="lux-sec-head split">
            <div>
              <h2>Жилые комплексы в продаже</h2>
            </div>
            <p className="lux-sec-desc">
              Выберите интересующий проект, чтобы открыть интерактивный фасад, поэтажные планировки и онлайн-смету покупки.
            </p>
          </div>

          {loading ? (
            <div className="dev-table-empty">
              <p>Загрузка жилых комплексов...</p>
            </div>
          ) : error ? (
            <div className="dev-table-empty">
              <p>Не удалось загрузить список проектов: {error}</p>
            </div>
          ) : (
            <div className="home-projects-grid">
              {projects.map((pr) => (
                <article
                  key={pr.id}
                  className="home-proj-card"
                  onClick={() => onOpenProject(pr.slug)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onOpenProject(pr.slug);
                    }
                  }}
                >
                  <div className="hpc-media">
                    <img src={pr.facade_url || "/facade.jpg"} alt={pr.name} />
                    <span className="hpc-badge mono">Свободно: {pr.free_count} кв.</span>
                  </div>

                  <div className="hpc-body">
                    <div className="hpc-top">
                      <h3>{pr.name}</h3>
                      <strong className="mono hpc-price">от {formatMoney(pr.min_price)}</strong>
                    </div>

                    <div className="hpc-meta">
                      <span><MapPin size={14} /> {pr.address || "Бишкек"}</span>
                      <span><Calendar size={14} /> Сдача: {pr.delivery_date}</span>
                      <span><Building2 size={14} /> {pr.floors_count} этажей</span>
                    </div>

                    <div className="hpc-foot">
                      <span className="hpc-link">
                        Открыть страницу проекта <ArrowUpRight size={15} />
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ABOUT COMPANY */}
      <section id="about" className="lux-sec">
        <div className="site-wrap">
          <div className="lux-editorial-grid">
            <div className="lux-ed-photo">
              <img src="/interior.jpg" alt="Интерьеры проектов AURA Development" />
            </div>
            <div className="lux-ed-copy">
              <h2>Стандарты строительства и прозрачные условия</h2>
              <p className="lux-sec-desc" style={{ marginBottom: 28 }}>
                Все планировки, цены и статусы квартир обновляются напрямую из отдела продаж. Вы можете выбрать этаж,
                сравнить варианты и рассчитать полную смету покупки и ремонта онлайн.
              </p>

              <div className="lux-ed-specs">
                <div>
                  <strong className="lux-big-num mono">0%</strong>
                  <span>Беспроцентная рассрочка до 36 месяцев</span>
                </div>
                <div>
                  <strong className="lux-big-num mono">100%</strong>
                  <span>Натуральный камень и панорамный профиль</span>
                </div>
                <div>
                  <strong className="lux-big-num mono">24/7</strong>
                  <span>Живые статусы квартир без скрытых комиссий</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CENTRAL SALES OFFICE FOOTER */}
      <footer id="contacts" className="lux-footer">
        <div className="site-wrap lux-footer-grid">
          <div>
            <div className="lux-brand dark">
              <span>AURA Development</span>
            </div>
            <p className="muted" style={{ maxWidth: 380, marginTop: 12 }}>
              Центральный офис продаж открыт ежедневно. Покажем архитектурные макеты всех комплексов и подберём оптимальную схему оплаты.
            </p>
          </div>

          <div className="dev-office-box">
            <h4>Центральный офис продаж</h4>
            <p className="muted">
              Запишитесь на персональную презентацию объектов или получите расчёт рассрочки и ипотеки.
            </p>
            <div className="dev-office-meta">
              <span><Clock size={14} /> Ежедневно: 09:00 — 19:00</span>
              <span><MapPin size={14} /> ул. Токомбаева, 26, Бишкек</span>
              <span className="mono"><Phone size={14} /> +996 555 000 120</span>
            </div>
            <a href="#projects" className="lux-btn-gold" style={{ marginTop: 16 }}>
              Выбрать жилой комплекс
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
