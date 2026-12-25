import React from "react";
import type { Unit } from "../types";

export interface RoomAreaItem {
  name: string;
  area: number;
}

export function getRoomBreakdown(unit: Unit): RoomAreaItem[] {
  if (unit.rooms === 1) {
    return [
      { name: "Кухня-гостиная", area: +(unit.area * 0.44).toFixed(1) },
      { name: "Спальня", area: +(unit.area * 0.28).toFixed(1) },
      { name: "Прихожая", area: +(unit.area * 0.11).toFixed(1) },
      { name: "Санузел", area: +(unit.area * 0.09).toFixed(1) },
      { name: "Лоджия", area: +(unit.area * 0.08).toFixed(1) },
    ];
  }
  if (unit.rooms === 2) {
    return [
      { name: "Кухня-гостиная", area: +(unit.area * 0.34).toFixed(1) },
      { name: "Мастер-спальня", area: +(unit.area * 0.24).toFixed(1) },
      { name: "Детская / кабинет", area: +(unit.area * 0.19).toFixed(1) },
      { name: "Холл", area: +(unit.area * 0.1).toFixed(1) },
      { name: "Санузел", area: +(unit.area * 0.07).toFixed(1) },
      { name: "Лоджия", area: +(unit.area * 0.06).toFixed(1) },
    ];
  }
  return [
    { name: "Гостиная", area: +(unit.area * 0.27).toFixed(1) },
    { name: "Кухня-столовая", area: +(unit.area * 0.17).toFixed(1) },
    { name: "Мастер-спальня", area: +(unit.area * 0.18).toFixed(1) },
    { name: "Спальня 2", area: +(unit.area * 0.14).toFixed(1) },
    { name: "Гардеробная", area: +(unit.area * 0.07).toFixed(1) },
    { name: "Два санузла", area: +(unit.area * 0.1).toFixed(1) },
    { name: "Лоджия", area: +(unit.area * 0.07).toFixed(1) },
  ];
}

export const CompassRose: React.FC<{ size?: number }> = ({ size = 76 }) => (
  <svg className="o2-compass" viewBox="0 0 84 84" width={size} height={size} aria-hidden="true">
    <circle cx="42" cy="42" r="24" fill="none" stroke="#F5F5F7" strokeWidth="1" strokeOpacity="0.25" />
    <polygon points="42,14 46,42 42,48 38,42" fill="#F5F5F7" />
    <polygon points="42,70 46,42 42,36 38,42" fill="rgba(255,255,255,0.2)" />
    <text x="42" y="10" textAnchor="middle" fill="#9CA3AF" fontSize="9" fontWeight="600">
      С
    </text>
    <text x="42" y="81" textAnchor="middle" fill="#9CA3AF" fontSize="9" fontWeight="600">
      Ю
    </text>
    <text x="77" y="45" textAnchor="middle" fill="#9CA3AF" fontSize="9" fontWeight="600">
      В
    </text>
    <text x="7" y="45" textAnchor="middle" fill="#9CA3AF" fontSize="9" fontWeight="600">
      З
    </text>
  </svg>
);

export const IndividualUnitBlueprint: React.FC<{ unit: Unit }> = ({ unit }) => {
  const rooms = getRoomBreakdown(unit);
  return (
    <svg viewBox="0 0 680 440" className="unit-cad-svg" role="img" aria-label={`Планировка квартиры ${unit.code}`}>
      <rect width="680" height="440" fill="#FFFFFF" rx="4" />
      {/* Outer CAD walls */}
      <rect x="70" y="54" width="540" height="332" fill="#F5F5F3" stroke="#111111" strokeWidth="7" />
      {/* Balcony */}
      <rect x="70" y="24" width="220" height="30" fill="#FFFFFF" stroke="#9CA3AF" strokeWidth="1.5" />
      <text x="180" y="43" textAnchor="middle" fill="#555550" fontSize="11">
        Лоджия · {rooms[rooms.length - 1].area} м²
      </text>

      {/* Interior walls */}
      <line x1="330" y1="54" x2="330" y2="270" stroke="#111111" strokeWidth="3.5" />
      <line x1="70" y1="270" x2="450" y2="270" stroke="#111111" strokeWidth="3.5" />
      <line x1="450" y1="270" x2="450" y2="386" stroke="#111111" strokeWidth="3.5" />
      {unit.rooms >= 2 && <line x1="470" y1="54" x2="470" y2="270" stroke="#9CA3AF" strokeWidth="2" />}

      {/* Door swing arcs */}
      <path d="M292 270 A34 34 0 0 1 326 236" fill="none" stroke="#9CA3AF" strokeWidth="1.2" strokeDasharray="3 3" />
      <path d="M450 310 A34 34 0 0 1 484 344" fill="none" stroke="#9CA3AF" strokeWidth="1.2" strokeDasharray="3 3" />

      {/* Room labels + areas */}
      <text x="200" y="156" textAnchor="middle" fill="#111111" fontSize="15" fontWeight="600">
        {rooms[0].name}
      </text>
      <text x="200" y="178" textAnchor="middle" fill="#1D4D3B" fontSize="14" fontWeight="700">
        {rooms[0].area} м²
      </text>

      <text x={unit.rooms >= 2 ? 400 : 470} y="156" textAnchor="middle" fill="#111111" fontSize="14" fontWeight="600">
        {rooms[1].name}
      </text>
      <text x={unit.rooms >= 2 ? 400 : 470} y="178" textAnchor="middle" fill="#1D4D3B" fontSize="13" fontWeight="700">
        {rooms[1].area} м²
      </text>

      {unit.rooms >= 2 && rooms[2] && (
        <>
          <text x="540" y="156" textAnchor="middle" fill="#111111" fontSize="13" fontWeight="600">
            {rooms[2].name}
          </text>
          <text x="540" y="178" textAnchor="middle" fill="#1D4D3B" fontSize="13" fontWeight="700">
            {rooms[2].area} м²
          </text>
        </>
      )}

      <text x="260" y="330" textAnchor="middle" fill="#555550" fontSize="13" fontWeight="500">
        {rooms[unit.rooms >= 2 ? 3 : 2]?.name || "Холл"}
      </text>
      <text x="260" y="348" textAnchor="middle" fill="#555550" fontSize="12">
        {rooms[unit.rooms >= 2 ? 3 : 2]?.area || 6.4} м²
      </text>

      <text x="530" y="330" textAnchor="middle" fill="#555550" fontSize="13" fontWeight="500">
        Санузел
      </text>
      <text x="530" y="348" textAnchor="middle" fill="#555550" fontSize="12">
        {rooms[rooms.length - 2]?.area || 5.2} м²
      </text>

      {/* Dimension ticks */}
      <text x="340" y="416" textAnchor="middle" fill="#555550" fontSize="11" fontFamily="monospace">
        Общая площадь: {unit.area} м² · Высота потолков: 3.10 м
      </text>
    </svg>
  );
};
