import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, "planflow.db");

export const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

export function hashPassword(pw) {
  return crypto.createHash("sha256").update(`pf_salt_2026:${pw}`).digest("hex");
}

function svgDataUrl(svg) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const LIGHT_FLOORPLAN_SVG = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 640" fill="none">
  <rect width="1000" height="640" fill="#FFFFFF"/>
  <rect x="70" y="64" width="860" height="512" fill="#FAFAFA" stroke="#1E2024" stroke-width="6"/>
  <rect x="110" y="34" width="170" height="30" fill="#F4F4F2" stroke="#9CA3AF" stroke-width="1.5"/>
  <rect x="720" y="34" width="170" height="30" fill="#F4F4F2" stroke="#9CA3AF" stroke-width="1.5"/>
  <rect x="110" y="576" width="190" height="30" fill="#F4F4F2" stroke="#9CA3AF" stroke-width="1.5"/>
  <rect x="700" y="576" width="190" height="30" fill="#F4F4F2" stroke="#9CA3AF" stroke-width="1.5"/>
  <rect x="424" y="232" width="152" height="176" fill="#F2F2EF" stroke="#1E2024" stroke-width="3"/>
  <rect x="444" y="252" width="48" height="56" fill="#FFFFFF" stroke="#6B7280" stroke-width="1.5"/>
  <line x1="444" y1="252" x2="492" y2="308" stroke="#9CA3AF" stroke-width="1"/>
  <line x1="492" y1="252" x2="444" y2="308" stroke="#9CA3AF" stroke-width="1"/>
  <g stroke="#9CA3AF" stroke-width="1.2">
    <line x1="506" y1="252" x2="556" y2="252"/><line x1="506" y1="264" x2="556" y2="264"/>
    <line x1="506" y1="276" x2="556" y2="276"/><line x1="506" y1="288" x2="556" y2="288"/>
    <line x1="506" y1="300" x2="556" y2="300"/><line x1="506" y1="312" x2="556" y2="312"/>
  </g>
  <text x="500" y="352" text-anchor="middle" fill="#6B7280" font-family="sans-serif" font-size="11" font-weight="600">ЛИФТ · ХОЛЛ</text>
  <text x="500" y="370" text-anchor="middle" fill="#9CA3AF" font-family="sans-serif" font-size="10">Подъезд 1</text>
  <line x1="70" y1="320" x2="424" y2="320" stroke="#1E2024" stroke-width="5"/>
  <line x1="576" y1="320" x2="930" y2="320" stroke="#1E2024" stroke-width="5"/>
  <line x1="500" y1="64" x2="500" y2="232" stroke="#1E2024" stroke-width="5"/>
  <line x1="500" y1="408" x2="500" y2="576" stroke="#1E2024" stroke-width="5"/>
  <g stroke="#9CA3AF" stroke-width="1.6">
    <line x1="256" y1="64" x2="256" y2="240"/><line x1="256" y1="240" x2="424" y2="240"/>
    <line x1="736" y1="64" x2="736" y2="240"/><line x1="576" y1="240" x2="736" y2="240"/>
    <line x1="276" y1="320" x2="276" y2="576"/><line x1="276" y1="430" x2="424" y2="430"/>
    <line x1="714" y1="320" x2="714" y2="576"/><line x1="576" y1="430" x2="714" y2="430"/>
  </g>
</svg>
`);

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'manager',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      delivery_date TEXT NOT NULL DEFAULT 'IV кв. 2026',
      floors_count INTEGER NOT NULL DEFAULT 6,
      accent_color TEXT NOT NULL DEFAULT '#CFA255',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS artboards (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'floor',
      floor_number INTEGER DEFAULT 0,
      image_url TEXT NOT NULL,
      width INTEGER NOT NULL DEFAULT 1000,
      height INTEGER NOT NULL DEFAULT 640,
      sort_order INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS units (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      code TEXT NOT NULL,
      building TEXT NOT NULL DEFAULT 'Подъезд 1',
      floor INTEGER NOT NULL DEFAULT 2,
      rooms INTEGER NOT NULL DEFAULT 2,
      area REAL NOT NULL DEFAULT 60,
      price_per_m2 REAL NOT NULL DEFAULT 1350,
      price REAL NOT NULL DEFAULT 81000,
      status TEXT NOT NULL DEFAULT 'available',
      notes TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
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
      project_id TEXT NOT NULL,
      client_name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      unit_id TEXT,
      stage TEXT NOT NULL DEFAULT 'new',
      budget REAL NOT NULL DEFAULT 0,
      manager TEXT NOT NULL DEFAULT 'Алина',
      source TEXT NOT NULL DEFAULT 'Виджет на сайте',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );
  `);

  const userCount = db.prepare("SELECT COUNT(*) as c FROM users").get().c;
  if (userCount === 0) {
    const now = new Date().toISOString();
    const insUser = db.prepare(
      "INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    );
    insUser.run("usr-admin", "Бакыт (Админ)", "admin@planflow.kg", hashPassword("admin123"), "admin", now);
    insUser.run("usr-mgr", "Алина (Менеджер)", "manager@planflow.kg", hashPassword("manager123"), "manager", now);
  }

  const projCount = db.prepare("SELECT COUNT(*) as c FROM projects").get().c;
  if (projCount > 0) return;

  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO projects (id, slug, name, address, delivery_date, floors_count, accent_color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  ).run("proj-alatoo", "alatoo", "ЖК «Ала-Тоо»", "ул. Токомбаева, 26", "IV кв. 2026", 6, "#CFA255", now);

  // Seed Artboards for ЖК «Ала-Тоо»
  const insArt = db.prepare(
    "INSERT INTO artboards (id, project_id, name, kind, floor_number, image_url, width, height, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
  );
  insArt.run("art-facade", "proj-alatoo", "Фасад ЖК «Ала-Тоо»", "masterplan", 0, "/facade.jpg", 1000, 562, 0);
  for (let fl = 2; fl <= 6; fl++) {
    insArt.run(`art-f${fl}`, "proj-alatoo", `Этаж ${fl}`, "floor", fl, LIGHT_FLOORPLAN_SVG, 1000, 640, fl);
  }

  // Seed 20 Apartments
  const insUnit = db.prepare(
    "INSERT INTO units (id, project_id, code, building, floor, rooms, area, price_per_m2, price, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  );
  const floorTemplates = [
    { suffix: "01", rooms: 1, area: 48.6, ppmOffset: 0, note: "Окна на юг и зелёный двор, лоджия 3.9 м²" },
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
      insUnit.run(
        `u-${num}`, "proj-alatoo", `A-${num}`, "Подъезд 1", fl,
        tpl.rooms, tpl.area, ppm, Math.round(tpl.area * ppm),
        presetStatus[num] || "available", tpl.note
      );
    });
  }

  // Seed Shapes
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
    insShape.run(`s-fac-${b.fl}`, "art-facade", "polygon", `${b.fl} этаж`, JSON.stringify(b.pts), null, `art-f${b.fl}`, "#CFA255", `${b.fl} этаж`, "");
  });

  const roomPolys = [
    ["01", [[74, 68], [496, 68], [496, 228], [420, 228], [420, 316], [74, 316]]],
    ["02", [[504, 68], [926, 68], [926, 316], [580, 316], [580, 228], [504, 228]]],
    ["03", [[74, 324], [420, 324], [420, 412], [496, 412], [496, 572], [74, 572]]],
    ["04", [[580, 324], [926, 324], [926, 572], [504, 572], [504, 412], [580, 412]]],
  ];
  for (let fl = 2; fl <= 6; fl++) {
    roomPolys.forEach(([suf, pts]) => {
      const num = `${fl}${suf}`;
      insShape.run(`s-f${fl}-${num}`, `art-f${fl}`, "polygon", `A-${num}`, JSON.stringify(pts), `u-${num}`, null, "#1E7E5A", `Квартира A-${num}`, "");
    });
  }

  // Seed Deals
  const insDeal = db.prepare(
    "INSERT INTO deals (id, project_id, client_name, phone, email, unit_id, stage, budget, manager, source, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  );
  const seedDeals = [
    ["d-1", "proj-alatoo", "Айгерим Токтосунова", "+996 555 214 890", "aigerim@mail.kg", "u-201", "new", 65610, "Алина", "Виджет на сайте", "Интересуется рассрочкой на 24 мес", now],
    ["d-2", "proj-alatoo", "Тимур Касымов", "+996 700 412 118", "timur.k@gmail.com", "u-402", "viewing", 101360, "Алина", "Instagram", "Показ назначен на четверг 15:00", now],
    ["d-3", "proj-alatoo", "Эльмира Садыкова", "+996 501 884 320", "elmira@inbox.kg", "u-202", "reserved", 96292, "Бакыт", "Виджет на сайте", "Внесена бронь $2 000", now],
    ["d-4", "proj-alatoo", "Данияр Бектуров", "+996 772 901 445", "daniyar.b@gmail.com", "u-303", "contract", 139294, "Алина", "Telegram", "Юрист проверяет ДДУ", now],
    ["d-5", "proj-alatoo", "Нурлан Исаков", "+996 550 332 710", "nurlan@corp.kg", "u-203", "paid", 135696, "Бакыт", "Звонок", "Полная оплата проведена", now],
    ["d-6", "proj-alatoo", "Жанара Осмонова", "+996 708 615 002", "zhanara@gmail.com", "u-604", "paid", 100936, "Алина", "Виджет на сайте", "Договор подписан", now],
  ];
  seedDeals.forEach((d) => insDeal.run(...d));
}
