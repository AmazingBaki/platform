import "dotenv/config";
import pg from "pg";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DATABASE_URL =
  process.env.DATABASE_URL || "postgres://postgres:postgres@127.0.0.1:5432/planflow_crm";

export const pool = new Pool({
  connectionString: DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
});

export function hashPassword(pw) {
  const saltHex = crypto.randomBytes(16).toString("hex");
  const hashHex = crypto.scryptSync(String(pw), saltHex, 64).toString("hex");
  return `scrypt$${saltHex}$${hashHex}`;
}

export function verifyPassword(pw, storedHash) {
  if (typeof storedHash !== "string" || !storedHash) return false;
  const password = String(pw);
  if (storedHash.startsWith("scrypt$")) {
    const parts = storedHash.split("$");
    if (parts.length !== 3) return false;
    const [, saltHex, hashHex] = parts;
    if (!saltHex || !/^[0-9a-f]{128}$/i.test(hashHex)) return false;
    const expectedBuf = Buffer.from(hashHex, "hex");
    const derivedBuf = crypto.scryptSync(password, saltHex, 64);
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  }
  if (!/^[0-9a-f]{64}$/i.test(storedHash)) return false;
  const legacyBuf = crypto.createHash("sha256").update(`pf_salt_2026:${password}`).digest();
  const storedBuf = Buffer.from(storedHash, "hex");
  if (legacyBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(legacyBuf, storedBuf);
}

export const LIGHT_FLOORPLAN_SVG = "/floorplan.jpg";

export async function initSchema() {
  const schemaSql = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query(schemaSql);

    // Seed default RBAC users if empty + ensure partner broker exists
    const { rows: userRows } = await client.query("SELECT COUNT(*)::int AS c FROM users");
    if (userRows[0].c === 0) {
      await client.query(
        `INSERT INTO users (id, name, email, password_hash, role)
         VALUES ($1, $2, $3, $4, $5), ($6, $7, $8, $9, $10), ($11, $12, $13, $14, $15)`,
        [
          "usr-admin",
          "Бакыт (Админ)",
          "admin@planflow.kg",
          hashPassword("admin123"),
          "admin",
          "usr-mgr",
          "Алина (Менеджер)",
          "manager@planflow.kg",
          hashPassword("manager123"),
          "manager",
          "usr-broker",
          "Руслан (Брокер АН)",
          "broker@planflow.kg",
          hashPassword("broker123"),
          "broker",
        ]
      );
    } else {
      await client.query(
        `INSERT INTO users (id, name, email, password_hash, role)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (email) DO NOTHING`,
        ["usr-broker", "Руслан (Брокер АН)", "broker@planflow.kg", hashPassword("broker123"), "broker"]
      );
    }

    // Backfill realistic orientations, sun/view descriptions, and 48h TTL for existing reserved units
    await client.query(`
      UPDATE units SET orientation = 'Юг', view_label = 'Панорама гор Ала-Тоо · Солнце 10:00–17:00'
      WHERE code LIKE '%01' AND orientation = 'Юг'
    `);
    await client.query(`
      UPDATE units SET orientation = 'Юго-Запад', view_label = 'Угловой вид на парк и закат · Солнце 13:00–19:00'
      WHERE code LIKE '%02'
    `);
    await client.query(`
      UPDATE units SET orientation = 'Юг / Запад', view_label = 'Двусторонний вид: горы и тихий двор · Солнце весь день'
      WHERE code LIKE '%03'
    `);
    await client.query(`
      UPDATE units SET orientation = 'Восток', view_label = 'Тихий внутренний двор-парк · Утреннее солнце 07:00–12:00'
      WHERE code LIKE '%04'
    `);
    await client.query(`
      UPDATE units SET reserved_until = NOW() + INTERVAL '42 hours'
      WHERE status = 'reserved' AND reserved_until IS NULL
    `);

    // Seed default project, artboards, units, shapes, and deals if empty
    const { rows: projRows } = await client.query("SELECT COUNT(*)::int AS c FROM projects");
    if (projRows[0].c === 0) {
      await client.query(
        `INSERT INTO projects (id, slug, name, address, delivery_date, floors_count, accent_color)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        ["proj-alatoo", "alatoo", "ЖК «Ала-Тоо»", "ул. Токомбаева, 26", "IV кв. 2026", 6, "#CFA255"]
      );

      // Artboards
      await client.query(
        `INSERT INTO artboards (id, project_id, name, kind, floor_number, image_url, width, height, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        ["art-facade", "proj-alatoo", "Фасад ЖК «Ала-Тоо»", "masterplan", 0, "/facade.jpg", 1000, 562, 0]
      );

      for (let fl = 2; fl <= 6; fl++) {
        await client.query(
          `INSERT INTO artboards (id, project_id, name, kind, floor_number, image_url, width, height, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [`art-f${fl}`, "proj-alatoo", `Этаж ${fl}`, "floor", fl, LIGHT_FLOORPLAN_SVG, 1000, 562, fl]
        );
      }

      // 20 Units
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
        for (const tpl of floorTemplates) {
          const num = `${fl}${tpl.suffix}`;
          const ppm = basePpm + tpl.ppmOffset;
          await client.query(
            `INSERT INTO units (id, project_id, code, building, floor, rooms, area, price_per_m2, price, status, notes)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [
              `u-${num}`,
              "proj-alatoo",
              `A-${num}`,
              "Подъезд 1",
              fl,
              tpl.rooms,
              tpl.area,
              ppm,
              Math.round(tpl.area * ppm),
              presetStatus[num] || "available",
              tpl.note,
            ]
          );
        }
      }

      // Facade Floor Bands
      const facadeBands = [
        { fl: 6, pts: [[134, 72], [866, 72], [866, 146], [134, 146]] },
        { fl: 5, pts: [[82, 154], [918, 154], [918, 220], [82, 220]] },
        { fl: 4, pts: [[82, 228], [918, 228], [918, 290], [82, 290]] },
        { fl: 3, pts: [[82, 298], [918, 298], [918, 360], [82, 360]] },
        { fl: 2, pts: [[82, 368], [918, 368], [918, 430], [82, 430]] },
      ];
      for (const b of facadeBands) {
        await client.query(
          `INSERT INTO shapes (id, artboard_id, type, label, points, unit_id, target_artboard_id, color, tooltip_title, tooltip_body, visible)
           VALUES ($1, $2, 'polygon', $3, $4::jsonb, NULL, $5, '#CFA255', $3, '', TRUE)`,
          [`s-fac-${b.fl}`, "art-facade", `${b.fl} этаж`, JSON.stringify(b.pts), `art-f${b.fl}`]
        );
      }

      // Apartment Polygons aligned to /floorplan.jpg (1000x562)
      const roomPolys = [
        ["01", [[204, 96], [405, 96], [405, 280], [204, 280]]],
        ["02", [[545, 96], [872, 96], [872, 280], [545, 280]]],
        ["03", [[204, 284], [405, 284], [405, 326], [582, 326], [582, 476], [204, 476]]],
        ["04", [[582, 284], [872, 284], [872, 476], [582, 476]]],
      ];
      for (let fl = 2; fl <= 6; fl++) {
        for (const [suf, pts] of roomPolys) {
          const num = `${fl}${suf}`;
          await client.query(
            `INSERT INTO shapes (id, artboard_id, type, label, points, unit_id, target_artboard_id, color, tooltip_title, tooltip_body, visible)
             VALUES ($1, $2, 'polygon', $3, $4::jsonb, $5, NULL, '#1E7E5A', $6, '', TRUE)`,
            [`s-f${fl}-${num}`, `art-f${fl}`, `A-${num}`, JSON.stringify(pts), `u-${num}`, `Квартира A-${num}`]
          );
        }
      }

      // Seed Deals
      const seedDeals = [
        ["d-1", "proj-alatoo", "Айгерим Токтосунова", "+996 555 214 890", "aigerim@mail.kg", "u-201", "new", 65610, "Алина", "Виджет на сайте", "Интересуется рассрочкой на 24 мес"],
        ["d-2", "proj-alatoo", "Тимур Касымов", "+996 700 412 118", "timur.k@gmail.com", "u-402", "viewing", 101360, "Алина", "Instagram", "Показ назначен на четверг 15:00"],
        ["d-3", "proj-alatoo", "Эльмира Садыкова", "+996 501 884 320", "elmira@inbox.kg", "u-202", "reserved", 96292, "Бакыт", "Виджет на сайте", "Внесена бронь $2 000"],
        ["d-4", "proj-alatoo", "Данияр Бектуров", "+996 772 901 445", "daniyar.b@gmail.com", "u-303", "contract", 139294, "Алина", "Telegram", "Юрист проверяет ДДУ"],
        ["d-5", "proj-alatoo", "Нурлан Исаков", "+996 550 332 710", "nurlan@corp.kg", "u-203", "paid", 135696, "Бакыт", "Звонок", "Полная оплата проведена"],
        ["d-6", "proj-alatoo", "Жанара Осмонова", "+996 708 615 002", "zhanara@gmail.com", "u-604", "paid", 100936, "Алина", "Виджет на сайте", "Договор подписан"],
      ];
      for (const d of seedDeals) {
        await client.query(
          `INSERT INTO deals (id, project_id, client_name, phone, email, unit_id, stage, budget, manager, source, notes)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          d
        );
      }
    }

    // Ensure 2nd multi-block showcase project (ЖК «Панорама Парк») exists for portfolio switcher
    const { rows: panRows } = await client.query("SELECT id FROM projects WHERE slug = 'panorama'");
    if (panRows.length === 0) {
      await client.query(
        `INSERT INTO projects (id, slug, name, address, delivery_date, floors_count, accent_color)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        ["proj-panorama", "panorama", "ЖК «Панорама Парк»", "пр. Ч. Айтматова, 48", "II кв. 2027", 6, "#1B5E43"]
      );

      await client.query(
        `INSERT INTO artboards (id, project_id, name, kind, floor_number, image_url, width, height, sort_order)
         VALUES ($1, $2, $3, 'masterplan', 0, '/facade.jpg', 1000, 562, 0)`,
        ["art-pan-facade", "proj-panorama", "Фасад ЖК «Панорама Парк»"]
      );

      const panPolys = [
        ["01", [[204, 96], [405, 96], [405, 280], [204, 280]]],
        ["02", [[545, 96], [872, 96], [872, 280], [545, 280]]],
        ["03", [[204, 284], [405, 284], [405, 326], [582, 326], [582, 476], [204, 476]]],
        ["04", [[582, 284], [872, 284], [872, 476], [582, 476]]],
      ];
      const panBands = [
        { fl: 6, pts: [[134, 72], [866, 72], [866, 146], [134, 146]] },
        { fl: 5, pts: [[82, 154], [918, 154], [918, 220], [82, 220]] },
        { fl: 4, pts: [[82, 228], [918, 228], [918, 290], [82, 290]] },
        { fl: 3, pts: [[82, 298], [918, 298], [918, 360], [82, 360]] },
        { fl: 2, pts: [[82, 368], [918, 368], [918, 430], [82, 430]] },
      ];
      for (const b of panBands) {
        await client.query(
          `INSERT INTO artboards (id, project_id, name, kind, floor_number, image_url, width, height, sort_order)
           VALUES ($1, 'proj-panorama', $2, 'floor', $3, $4, 1000, 562, $3)`,
          [`art-pan-f${b.fl}`, `Этаж ${b.fl}`, b.fl, LIGHT_FLOORPLAN_SVG]
        );
        await client.query(
          `INSERT INTO shapes (id, artboard_id, type, label, points, unit_id, target_artboard_id, color, tooltip_title, tooltip_body, visible)
           VALUES ($1, 'art-pan-facade', 'polygon', $2, $3::jsonb, NULL, $4, '#1B5E43', $2, '', TRUE)`,
          [`s-pan-fac-${b.fl}`, `${b.fl} этаж`, JSON.stringify(b.pts), `art-pan-f${b.fl}`]
        );

        const templates = [
          { suf: "01", rooms: 1, area: 44.5, bld: "Блок А", orient: "Юг", view: "Вид на проспект и парк · Солнце 10:00–16:00" },
          { suf: "02", rooms: 2, area: 69.8, bld: "Блок А", orient: "Юго-Запад", view: "Панорама гор и закат · Солнце 13:00–19:00" },
          { suf: "03", rooms: 3, area: 98.4, bld: "Блок Б", orient: "Юг / Восток", view: "Угловая с террасой · Солнце весь день" },
          { suf: "04", rooms: 2, area: 64.0, bld: "Блок Б", orient: "Восток", view: "Тихий зелёный двор · Утреннее солнце" },
        ];
        for (let idx = 0; idx < templates.length; idx++) {
          const tpl = templates[idx];
          const num = `${b.fl}${tpl.suf}`;
          const uid = `u-pan-${num}`;
          const ppm = 1190 + b.fl * 30;
          const status = (b.fl + idx) % 5 === 0 ? "sold" : (b.fl + idx) % 4 === 0 ? "reserved" : "available";
          await client.query(
            `INSERT INTO units (id, project_id, code, building, floor, rooms, area, price_per_m2, price, status, reserved_until, orientation, view_label, notes)
             VALUES ($1, 'proj-panorama', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
            [
              uid,
              `P-${num}`,
              tpl.bld,
              b.fl,
              tpl.rooms,
              tpl.area,
              ppm,
              Math.round(tpl.area * ppm),
              status,
              status === "reserved" ? new Date(Date.now() + 36 * 3600 * 1000).toISOString() : null,
              tpl.orient,
              tpl.view,
              `${tpl.bld} · панорамное остекление, высота потолков 3.05 м`,
            ]
          );
          await client.query(
            `INSERT INTO shapes (id, artboard_id, type, label, points, unit_id, target_artboard_id, color, tooltip_title, tooltip_body, visible)
             VALUES ($1, $2, 'polygon', $3, $4::jsonb, $5, NULL, '#1E7E5A', $6, '', TRUE)`,
            [`s-pan-f${b.fl}-${num}`, `art-pan-f${b.fl}`, `P-${num}`, JSON.stringify(panPolys[idx][1]), uid, `Квартира P-${num}`]
          );
        }
      }
    }

    // Ensure existing Panorama seed has accurate floors_count (6 instead of 8)
    await client.query(
      `UPDATE projects SET floors_count = 6 WHERE id = 'proj-panorama' AND floors_count = 8`
    );

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
