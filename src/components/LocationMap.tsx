import React, { useState } from "react";
import { Coffee, Dumbbell, GraduationCap, MapPin, Trees } from "lucide-react";

type PoiCategory = "all" | "park" | "school" | "cafe" | "sport";

interface PoiItem {
  id: string;
  name: string;
  category: Exclude<PoiCategory, "all">;
  walkMin: number;
  desc: string;
  x: number;
  y: number;
}

const POIS: PoiItem[] = [
  { id: "p1", name: "Парк Победы им. Д. Асанова", category: "park", walkMin: 4, desc: "Прогулочные аллеи, беговые дорожки и вид на горы", x: 24, y: 30 },
  { id: "p2", name: "Ботанический сад", category: "park", walkMin: 8, desc: "Тихая зелёная зона для утренних пробежек", x: 76, y: 24 },
  { id: "p3", name: "AUCA / Международная школа", category: "school", walkMin: 5, desc: "Образовательный кампус и детский сад", x: 72, y: 66 },
  { id: "p4", name: "Авторская кофейня & пекарня", category: "cafe", walkMin: 2, desc: "Свежая выпечка и specialty-кофе в соседнем квартале", x: 38, y: 62 },
  { id: "p5", name: "World Class Fitness & SPA", category: "sport", walkMin: 6, desc: "Бассейн 25 м, тренажёрный зал и SPA-зона", x: 64, y: 40 },
  { id: "p6", name: "Гастромаркет и супермаркет", category: "cafe", walkMin: 3, desc: "Фермерские продукты и кулинария 24/7", x: 28, y: 74 },
];

const CATS: { key: PoiCategory; label: string }[] = [
  { key: "all", label: "Всё рядом" },
  { key: "park", label: "Парки" },
  { key: "school", label: "Школы" },
  { key: "cafe", label: "Кофейни и еда" },
  { key: "sport", label: "Спорт и SPA" },
];

export const LocationMap: React.FC<{ projectName: string; address: string }> = ({ projectName, address }) => {
  const [cat, setCat] = useState<PoiCategory>("all");
  const [activeId, setActiveId] = useState<string>(POIS[0].id);

  const visible = POIS.filter((p) => (cat === "all" ? true : p.category === cat));
  const activePoi = visible.find((p) => p.id === activeId) || visible[0];

  const renderIcon = (c: PoiItem["category"]) => {
    if (c === "park") return <Trees size={13} />;
    if (c === "school") return <GraduationCap size={13} />;
    if (c === "sport") return <Dumbbell size={13} />;
    return <Coffee size={13} />;
  };

  return (
    <section id="location" className="lux-sec">
      <div className="site-wrap">
        <div className="lux-sec-head split">
          <div>
            <h2>Локация и окружение</h2>
            <p className="lux-sec-desc">
              {address} — южная часть города, чистый горный воздух и ключевая инфраструктура в пешей доступности.
            </p>
          </div>
          <div className="lux-filter-bar">
            {CATS.map((c) => (
              <button
                key={c.key}
                type="button"
                className={`lux-fbtn ${cat === c.key ? "active" : ""}`}
                onClick={() => setCat(c.key)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="loc-grid">
          <div className="loc-map-canvas" role="img" aria-label={`Карта окружения ${projectName}`}>
            {/* Stylized dark architectural street grid & distance rings */}
            <svg viewBox="0 0 800 460" className="loc-svg" preserveAspectRatio="xMidYMid slice">
              <rect width="800" height="460" fill="#0D0F14" />
              <path d="M0 160 L800 130 M0 320 L800 350 M220 0 L190 460 M540 0 L570 460" stroke="#181C24" strokeWidth="14" />
              <path d="M0 245 L800 225" stroke="#222733" strokeWidth="20" />
              <path d="M395 0 L410 460" stroke="#222733" strokeWidth="16" />
              {/* Park green patches */}
              <rect x="60" y="55" width="165" height="110" rx="18" fill="rgba(34, 197, 94, 0.10)" stroke="rgba(34, 197, 94, 0.24)" />
              <rect x="575" y="45" width="170" height="115" rx="18" fill="rgba(34, 197, 94, 0.10)" stroke="rgba(34, 197, 94, 0.24)" />
              {/* 5 min & 10 min walking radius circles */}
              <circle cx="400" cy="230" r="110" fill="rgba(255, 255, 255, 0.03)" stroke="rgba(255, 255, 255, 0.24)" strokeDasharray="5 5" />
              <circle cx="400" cy="230" r="205" fill="none" stroke="rgba(255, 255, 255, 0.10)" strokeDasharray="4 6" />
              <text x="400" y="114" textAnchor="middle" fill="#F5F5F7" fontSize="11" fontWeight="600">5 мин пешком</text>
              <text x="400" y="20" textAnchor="middle" fill="#9CA3AF" fontSize="11">10 мин пешком</text>
              <text x="115" y="250" fill="#9CA3AF" fontSize="11" fontWeight="600">ул. Токомбаева (Южная магистраль)</text>
            </svg>

            {/* Center Project Pin */}
            <div className="loc-center-pin" style={{ left: "50%", top: "50%" }}>
              <MapPin size={16} />
              <span>{projectName}</span>
            </div>

            {/* Interactive POI Pins */}
            {visible.map((poi) => (
              <button
                key={poi.id}
                type="button"
                className={`loc-poi-pin ${activePoi?.id === poi.id ? "active" : ""}`}
                style={{ left: `${poi.x}%`, top: `${poi.y}%` }}
                onClick={() => setActiveId(poi.id)}
              >
                {renderIcon(poi.category)}
                <span className="mono">{poi.walkMin} мин</span>
              </button>
            ))}
          </div>

          <div className="loc-list">
            {visible.map((poi) => (
              <button
                key={poi.id}
                type="button"
                className={`loc-item ${activePoi?.id === poi.id ? "active" : ""}`}
                onClick={() => setActiveId(poi.id)}
              >
                <div className="loc-item-icon">{renderIcon(poi.category)}</div>
                <div className="loc-item-body">
                  <strong>{poi.name}</strong>
                  <p>{poi.desc}</p>
                </div>
                <span className="loc-time mono">{poi.walkMin} мин</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
