import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, "planflow.db");

export const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

function svgDataUrl(svg) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// Crisp light architectural CAD floorplan (matches o2.kg Step 2 white blueprint aesthetic)
const LIGHT_FLOORPLAN_SVG = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 640" fill="none">
  <rect width="1000" height="640" fill="#FFFFFF"/>
  <!-- Outer structural perimeter walls -->
  <rect x="70" y="64" width="860" height="512" fill="#FAFAFA" stroke="#1E2024" stroke-width="6"/>

  <!-- Balconies (Top & Bottom) -->
  <rect x="110" y="34" width="170" height="30" fill="#F4F4F2" stroke="#9CA3AF" stroke-width="1.5"/>
  <rect x="720" y="34" width="170" height="30" fill="#F4F4F2" stroke="#9CA3AF" stroke-width="1.5"/>
  <rect x="110" y="576" width="190" height="30" fill="#F4F4F2" stroke="#9CA3AF" stroke-width="1.5"/>
  <rect x="700" y="576" width="190" height="30" fill="#F4F4F2" stroke="#9CA3AF" stroke-width="1.5"/>

  <!-- Central Lift, Stairs & Hallway Core -->
  <rect x="424" y="232" width="152" height="176" fill="#F2F2EF" stroke="#1E2024" stroke-width="3"/>
  <rect x="444" y="252" width="48" height="56" fill="#FFFFFF" stroke="#6B7280" stroke-width="1.5"/>
  <line x1="444" y1="252" x2="492" y2="308" stroke="#9CA3AF" stroke-width="1"/>
  <line x1="492" y1="252" x2="444" y2="308" stroke="#9CA3AF" stroke-width="1"/>
  <!-- Stairs hatching -->
  <g stroke="#9CA3AF" stroke-width="1.2">
    <line x1="506" y1="252" x2="556" y2="252"/>
    <line x1="506" y1="264" x2="556" y2="264"/>
    <line x1="506" y1="276" x2="556" y2="276"/>
    <line x1="506" y1="288" x2="556" y2="288"/>
    <line x1="506" y1="300" x2="556" y2="300"/>
    <line x1="506" y1="312" x2="556" y2="312"/>
  </g>
  <text x="500" y="352" text-anchor="middle" fill="#6B7280" font-family="sans-serif" font-size="11" font-weight="600">ЛИФТ · ХОЛЛ</text>
  <text x="500" y="370" text-anchor="middle" fill="#9CA3AF" font-family="sans-serif" font-size="10">Подъезд 1</text>

  <!-- Main unit dividing walls -->
  <line x1="70" y1="320" x2="424" y2="320" stroke="#1E2024" stroke-width="5"/>
  <line x1="576" y1="320" x2="930" y2="320" stroke="#1E2024" stroke-width="5"/>
  <line x1="500" y1="64" x2="500" y2="232" stroke="#1E2024" stroke-width="5"/>
  <line x1="500" y1="408" x2="500" y2="576" stroke="#1E2024" stroke-width="5"/>

  <!-- Interior room CAD partitions -->
  <g stroke="#9CA3AF" stroke-width="1.6">
    <!-- Unit 1 (Top-Left) -->
    <line x1="256" y1="64" x2="256" y2="240"/>
    <line x1="256" y1="240" x2="424" y2="240"/>
    <rect x="330" y="240" width="94" height="80" fill="#F5F5F4" stroke="#CBD5E1"/>
    <!-- Unit 2 (Top-Right) -->
    <line x1="736" y1="64" x2="736" y2="240"/>
    <line x1="576" y1="240" x2="736" y2="240"/>
    <rect x="576" y="240" width="94" height="80" fill="#F5F5F4" stroke="#CBD5E1"/>
    <!-- Unit 3 (Bottom-Left) -->
    <line x1="276" y1="320" x2="276" y2="576"/>
    <line x1="276" y1="430" x2="424" y2="430"/>
    <!-- Unit 4 (Bottom-Right) -->
    <line x1="714" y1="320" x2="714" y2="576"/>
    <line x1="576" y1="430" x2="714" y2="430"/>
  </g>

  <!-- Subtle furniture outlines (beds / sofas / tables) -->
  <g stroke="#CBD5E1" stroke-width="1.2" fill="#FFFFFF">
    <rect x="108" y="96" width="84" height="58" rx="4"/>
    <rect x="796" y="96" width="88" height="58" rx="4"/>
    <rect x="108" y="476" width="94" height="62" rx="4"/>
    <rect x="786" y="476" width="94" height="62" rx="4"/>
  </g>
</svg>
`);

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS artboards (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'floor',
      floor_number INTEGER DEFAULT 0,
      image_url TEXT NOT NULL,
      width INTEGER NOT NULL DEFAULT 1000,
      height INTEGER NOT NULL DEFAULT 640,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS units (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      building TEXT NOT NULL DEFAULT 'Подъезд 1',
      floor INTEGER NOT NULL DEFAULT 2,
      rooms INTEGER NOT NULL DEFAULT 2,
      area REAL NOT NULL DEFAULT 60,
      price_per_m2 REAL NOT NULL DEFAULT 1350,
      price REAL NOT NULL DEFAULT 81000,
      status TEXT NOT NULL DEFAULT 'available',
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS shapes (
      id TEXT PRIMARY KEY,
      artboard_id TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'polygon',
      label TEXT NOT NULL DEFAULT 'Область',
      points_json TEXT NOT NULL,
      unit_id TEXT,
      target_artboard_id TEXT,
      color TEXT NOT NULL DEFAULT '#1E7E5A',
      tooltip_title TEXT NOT NULL DEFAULT '',
      tooltip_body TEXT NOT NULL DEFAULT '',
      visible INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (artboard_id) REFERENCES artboards(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS deals (
      id TEXT PRIMARY KEY,
      client_name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      unit_id TEXT,
      stage TEXT NOT NULL DEFAULT 'new',
      budget REAL NOT NULL DEFAULT 0,
      manager TEXT NOT NULL DEFAULT 'Бакыт',
      source TEXT NOT NULL DEFAULT 'Витрина ЖК',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);

  const count = db.prepare("SELECT COUNT(*) as c FROM artboards").get().c;
  if (count > 0) return;

  // Seed Artboards: Photorealistic Facade (1000x562) + Floors 2..6 (1000x640)
  const insArt = db.prepare(
    "INSERT INTO artboards (id, name, kind, floor_number, image_url, width, height, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  );
  insArt.run("art-facade", "Фасад ЖК «Ала-Тоо»", "masterplan", 0, "/facade.jpg", 1000, 562, 0);
  for (let fl = 2; fl <= 6; fl++) {
    insArt.run(`art-f${fl}`, `Этаж ${fl}`, "floor", fl, LIGHT_FLOORPLAN_SVG, 1000, 640, fl);
  }

  // Seed 20 Apartments across Floors 2..6
  const insUnit = db.prepare(
    "INSERT INTO units (id, code, building, floor, rooms, area, price_per_m2, price, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  );
  const floorTemplates = [
    { suffix: "01", rooms: 1, area: 48.6, ppmOffset: 0, note: "Окна на юг и зелёный двор, лоджия 4.4 м²" },
    { suffix: "02", rooms: 2, area: 72.4, ppmOffset: -20, note: "Угловая, панорамное остекление, кухня-гостиная" },
    { suffix: "03", rooms: 3, area: 102.8, ppmOffset: -30, note: "Два санузла, мастер-спальня с гардеробной" },
    { suffix: "04", rooms: 2, area: 68.2, ppmOffset: -10, note: "Окна на восток, тихий внутренний двор" },
  ];

  const presetStatus = {
    "201": "available", "202": "reserved", "203": "sold", "204": "available",
    "301": "available", "302": "available", "303": "reserved", "304": "sold",
    "401": "sold", "402": "available", "403": "available", "404": "available",
    "501": "available", "502": "sold", "503": "available", "504": "reserved",
    "601": "available", "602": "available", "603": "available", "604": "sold",
  };

  for (let fl = 2; fl <= 6; fl++) {
    const basePpm = 1280 + fl * 35;
    floorTemplates.forEach((tpl) => {
      const num = `${fl}${tpl.suffix}`;
      const ppm = basePpm + tpl.ppmOffset;
      const price = Math.round(tpl.area * ppm);
      insUnit.run(
        `u-${num}`,
        `A-${num}`,
        "Подъезд 1",
        fl,
        tpl.rooms,
        tpl.area,
        ppm,
        price,
        presetStatus[num] || "available",
        tpl.note
      );
    });
  }

  // Seed Interactive Floor Bands aligned to /facade.jpg (viewBox 1000 x 562)
  const insShape = db.prepare(
    "INSERT INTO shapes (id, artboard_id, type, label, points_json, unit_id, target_artboard_id, color, tooltip_title, tooltip_body, visible) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)"
  );

  const facadeBands = [
    { fl: 6, pts: [[134, 72], [866, 72], [866, 146], [134, 146]] },
    { fl: 5, pts: [[82, 154], [918, 154], [918, 220], [82, 220]] },
    { fl: 4, pts: [[82, 228], [918, 228], [918, 290], [82, 290]] },
    { fl: 3, pts: [[82, 298], [918, 298], [918, 360], [82, 360]] },
    { fl: 2, pts: [[82, 368], [918, 368], [918, 430], [82, 430]] },
  ];
  facadeBands.forEach((b) => {
    insShape.run(
      `s-fac-${b.fl}`,
      "art-facade",
      "polygon",
      `${b.fl} этаж`,
      JSON.stringify(b.pts),
      null,
      `art-f${b.fl}`,
      "#CFA255",
      `${b.fl} этаж`,
      `Нажмите, чтобы открыть план ${b.fl} этажа`
    );
  });

  // Seed Floor Plan Apartment Polygons (aligned to LIGHT_FLOORPLAN_SVG 1000 x 640)
  const roomPolys = [
    ["01", [[74, 68], [496, 68], [496, 228], [420, 228], [420, 316], [74, 316]]],
    ["02", [[504, 68], [926, 68], [926, 316], [580, 316], [580, 228], [504, 228]]],
    ["03", [[74, 324], [420, 324], [420, 412], [496, 412], [496, 572], [74, 572]]],
    ["04", [[580, 324], [926, 324], [926, 572], [504, 572], [504, 412], [580, 412]]],
  ];
  for (let fl = 2; fl <= 6; fl++) {
    roomPolys.forEach(([suf, pts]) => {
      const num = `${fl}${suf}`;
      insShape.run(
        `s-f${fl}-${num}`,
        `art-f${fl}`,
        "polygon",
        `A-${num}`,
        JSON.stringify(pts),
        `u-${num}`,
        null,
        "#1E7E5A",
        `Квартира A-${num}`,
        ""
      );
    });
  }

  // Seed CRM Deals
  const insDeal = db.prepare(
    "INSERT INTO deals (id, client_name, phone, email, unit_id, stage, budget, manager, source, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  );
  const now = new Date().toISOString();
  const seedDeals = [
    ["d-1", "Айгерим Токтосунова", "+996 555 214 890", "aigerim@mail.kg", "u-201", "new", 65610, "Бакыт", "Витрина ЖК", "Интересуется рассрочкой на 24 мес", now],
    ["d-2", "Тимур Касымов", "+996 700 412 118", "timur.k@gmail.com", "u-402", "viewing", 101360, "Бакыт", "Instagram", "Показ назначен на четверг 15:00", now],
    ["d-3", "Эльмира Садыкова", "+996 501 884 320", "elmira@inbox.kg", "u-202", "reserved", 96292, "Алина", "Витрина ЖК", "Внесена бронь $2 000", now],
    ["d-4", "Данияр Бектуров", "+996 772 901 445", "daniyar.b@gmail.com", "u-303", "contract", 139294, "Бакыт", "Telegram", "Юрист проверяет ДДУ", now],
    ["d-5", "Нурлан Исаков", "+996 550 332 710", "nurlan@corp.kg", "u-203", "paid", 135696, "Алина", "Звонок", "Полная оплата проведена", now],
    ["d-6", "Жанара Осмонова", "+996 708 615 002", "zhanara@gmail.com", "u-604", "paid", 100936, "Бакыт", "Витрина ЖК", "Договор подписан", now],
  ];
  seedDeals.forEach((d) => insDeal.run(...d));
}
