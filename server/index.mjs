import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool, initSchema, hashPassword, verifyPassword, LIGHT_FLOORPLAN_SVG } from "./db.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.join(__dirname, "uploads");
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const PORT = Number(process.env.PORT || 4180);

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 18 * 1024 * 1024) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function normalizeShape(row) {
  return {
    ...row,
    points: Array.isArray(row.points) ? row.points : JSON.parse(row.points || "[]"),
    visible: Boolean(row.visible),
  };
}

async function getAuthUser(req) {
  const hdr = req.headers.authorization || "";
  const token = hdr.startsWith("Bearer ") ? hdr.slice(7).trim() : "";
  if (!token) return null;
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, u.role, u.created_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = $1 AND s.expires_at > NOW()`,
    [token]
  );
  return rows[0] || null;
}

async function releaseExpiredReservations() {
  await pool.query(
    "UPDATE units SET status = 'available', reserved_until = NULL WHERE status = 'reserved' AND reserved_until IS NOT NULL AND reserved_until <= NOW()"
  );
}

function escapeTelegramHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

const VALID_UNIT_STATUSES = new Set(["available", "reserved", "sold"]);
const VALID_DEAL_STAGES = new Set(["new", "contacted", "viewing", "reserved", "contract", "paid", "lost"]);

async function sendTelegramAlert(project, text) {
  const token = String(project?.telegram_bot_token || "").trim();
  const chatId = String(project?.telegram_chat_id || "").trim();
  if (!token || !chatId) return { sent: false, reason: "Telegram не настроен" };
  try {
    const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML" }),
      signal: AbortSignal.timeout(4500),
    });
    if (!resp.ok) return { sent: false, reason: `Telegram HTTP ${resp.status}` };
    return { sent: true };
  } catch (err) {
    return { sent: false, reason: err?.message || "Network error" };
  }
}

function csvCell(v) {
  const s = String(v ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

async function getFullAdminState(user) {
  await releaseExpiredReservations();
  const [projectsRes, artboardsRes, unitsRes, shapesRes, dealsRes, usersRes] = await Promise.all([
    pool.query("SELECT * FROM projects ORDER BY created_at ASC"),
    pool.query("SELECT * FROM artboards ORDER BY sort_order ASC, name ASC"),
    pool.query("SELECT * FROM units ORDER BY floor ASC, code ASC"),
    pool.query("SELECT * FROM shapes"),
    pool.query("SELECT * FROM deals ORDER BY created_at DESC"),
    user.role === "admin"
      ? pool.query("SELECT id, name, email, role, created_at FROM users ORDER BY created_at ASC")
      : Promise.resolve({ rows: [] }),
  ]);

  return {
    user,
    projects: projectsRes.rows.map((pr) =>
      user.role === "admin" ? pr : { ...pr, telegram_bot_token: "", telegram_chat_id: "" }
    ),
    artboards: artboardsRes.rows,
    units: unitsRes.rows,
    shapes: shapesRes.rows.map(normalizeShape),
    deals: dealsRes.rows,
    users: usersRes.rows,
  };
}

async function getPublicProjectState(slug) {
  await releaseExpiredReservations();
  const { rows: projRows } = await pool.query(
    "SELECT id, slug, name, address, delivery_date, floors_count, accent_color, site_content, created_at FROM projects WHERE slug = $1",
    [slug]
  );
  const project = projRows[0];
  if (!project) return null;

  const [artboardsRes, unitsRes] = await Promise.all([
    pool.query("SELECT * FROM artboards WHERE project_id = $1 ORDER BY sort_order ASC, name ASC", [project.id]),
    pool.query(
      "SELECT id, project_id, code, building, floor, rooms, area, price_per_m2, price, status, reserved_until, orientation, view_label, notes FROM units WHERE project_id = $1 ORDER BY floor ASC, code ASC",
      [project.id]
    ),
  ]);

  const artboards = artboardsRes.rows;
  const artIds = artboards.map((a) => a.id);
  const shapes = artIds.length
    ? (await pool.query("SELECT * FROM shapes WHERE artboard_id = ANY($1::text[])", [artIds])).rows.map(normalizeShape)
    : [];

  return { project, artboards, units: unitsRes.rows, shapes };
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    });
    res.end();
    return;
  }

  const url = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
  const p = url.pathname;

  try {
    // ---- HEALTH CHECK ----
    if (req.method === "GET" && p === "/api/health") {
      await pool.query("SELECT 1");
      return sendJson(res, 200, { ok: true, database: "postgresql" });
    }

    // ---- UNIVERSAL EMBED SCRIPT ----
    if (req.method === "GET" && p === "/embed.js") {
      const FALLBACK_ORIGIN = "http://localhost:5174";
      let safeOrigin = FALLBACK_ORIGIN;
      const rawApp = url.searchParams.get("app");
      if (rawApp) {
        try {
          const parsed = new URL(rawApp);
          if (parsed.protocol === "http:" || parsed.protocol === "https:") {
            safeOrigin = parsed.origin;
          }
        } catch {
          safeOrigin = FALLBACK_ORIGIN;
        }
      }
      const script = `(function(){
  document.querySelectorAll('[data-planflow]').forEach(function(el){
    if (el.dataset.pfMounted) return;
    el.dataset.pfMounted = '1';
    var slug = el.getAttribute('data-planflow') || 'alatoo';
    var h = el.getAttribute('data-height') || '760px';
    var iframe = document.createElement('iframe');
    iframe.src = ${JSON.stringify(safeOrigin)} + '/?embed=' + encodeURIComponent(slug);
    iframe.style.width = '100%';
    iframe.style.height = h;
    iframe.style.border = '0';
    iframe.style.borderRadius = '12px';
    iframe.style.display = 'block';
    iframe.setAttribute('loading', 'lazy');
    el.innerHTML = '';
    el.appendChild(iframe);
  });
})();`;
      res.writeHead(200, {
        "Content-Type": "application/javascript; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
      });
      res.end(script);
      return;
    }

    // ---- PUBLIC WIDGET ENDPOINTS (NO AUTH REQUIRED) ----
    if (req.method === "GET" && p === "/api/public/projects") {
      await releaseExpiredReservations();
      const { rows } = await pool.query(`
        SELECT p.id, p.slug, p.name, p.address, p.delivery_date, p.floors_count, p.accent_color,
               COALESCE(
                 (SELECT a.image_url FROM artboards a WHERE a.project_id = p.id AND a.kind = 'masterplan' ORDER BY a.sort_order ASC LIMIT 1),
                 '/facade.jpg'
               ) AS facade_url,
               COUNT(u.id) FILTER (WHERE u.status = 'available')::int AS free_count,
               COUNT(u.id)::int AS total_units,
               COALESCE(MIN(u.price) FILTER (WHERE u.status = 'available'), MIN(u.price), 0)::double precision AS min_price
        FROM projects p
        LEFT JOIN units u ON u.project_id = p.id
        GROUP BY p.id
        ORDER BY p.created_at ASC
      `);
      return sendJson(res, 200, { projects: rows });
    }

    if (req.method === "GET" && p.startsWith("/api/public/projects/")) {
      const slug = decodeURIComponent(p.replace("/api/public/projects/", "").split("/")[0]);
      const data = await getPublicProjectState(slug);
      if (!data) return sendJson(res, 404, { error: "Проект не найден" });
      return sendJson(res, 200, data);
    }

    // Public uploaded 3D models (.glb / .gltf)
    if (req.method === "GET" && p.startsWith("/api/uploads/")) {
      const file = p.slice("/api/uploads/".length);
      if (!/^[a-zA-Z0-9_-]+\.(glb|gltf)$/.test(file)) {
        return sendJson(res, 400, { error: "Недопустимое имя файла" });
      }
      const fullPath = path.join(UPLOADS_DIR, file);
      if (!fs.existsSync(fullPath)) return sendJson(res, 404, { error: "Файл не найден" });
      const contentType = file.endsWith(".glb") ? "model/gltf-binary" : "model/gltf+json";
      res.writeHead(200, {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400",
        "Access-Control-Allow-Origin": "*",
      });
      fs.createReadStream(fullPath).pipe(res);
      return;
    }

    if (req.method === "POST" && p.startsWith("/api/public/projects/") && p.endsWith("/leads")) {
      const slug = decodeURIComponent(p.split("/")[4]);
      const { rows: projRows } = await pool.query("SELECT * FROM projects WHERE slug = $1", [slug]);
      const project = projRows[0];
      if (!project) return sendJson(res, 404, { error: "Проект не найден" });

      const b = await readBody(req);
      const clientName = String(b.client_name || "").trim() || "Покупатель с сайта";
      const phone = String(b.phone || "").trim();
      const email = String(b.email || "").trim();
      if (!phone && !email) {
        return sendJson(res, 400, { error: "Укажите телефон или email" });
      }

      const budget =
        b.budget !== undefined && b.budget !== null && b.budget !== "" ? Number(b.budget) : 0;
      if (!Number.isFinite(budget) || budget < 0) {
        return sendJson(res, 400, { error: "Некорректный бюджет" });
      }

      const reserveUnit = Boolean(b.reserve_unit);
      const unitId = String(b.unit_id || "").trim() || null;
      if (reserveUnit && !unitId) {
        return sendJson(res, 400, { error: "Для бронирования необходимо указать квартиру" });
      }

      const id = `d-${crypto.randomUUID().slice(0, 8)}`;
      const stage = reserveUnit ? "reserved" : "new";

      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        if (reserveUnit) {
          const upd = await client.query(
            "UPDATE units SET status = 'reserved', reserved_until = NOW() + INTERVAL '48 hours' WHERE id = $1 AND project_id = $2 AND status = 'available' RETURNING id",
            [unitId, project.id]
          );
          if (upd.rowCount === 0) {
            await client.query("ROLLBACK");
            return sendJson(res, 409, { error: "Квартира уже забронирована или недоступна" });
          }
        } else if (unitId) {
          const unitCheck = await client.query(
            "SELECT id FROM units WHERE id = $1 AND project_id = $2",
            [unitId, project.id]
          );
          if (unitCheck.rowCount === 0) {
            await client.query("ROLLBACK");
            return sendJson(res, 400, { error: "Квартира не найдена в этом проекте" });
          }
        }

        await client.query(
          `INSERT INTO deals (id, project_id, client_name, phone, email, unit_id, stage, budget, manager, source, notes)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            id,
            project.id,
            clientName,
            phone,
            email,
            unitId,
            stage,
            budget,
            "Алина",
            b.source || "Виджет на сайте",
            b.notes || "",
          ]
        );

        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK").catch(() => {});
        throw txErr;
      } finally {
        client.release();
      }

      void sendTelegramAlert(
        project,
        `🏢 <b>Новая заявка — ${escapeTelegramHtml(project.name)}</b>\n👤 ${escapeTelegramHtml(clientName)}\n📞 ${escapeTelegramHtml(phone || email)}\n💰 Бюджет: $${Math.round(budget).toLocaleString("ru-RU")}\n📌 ${reserveUnit ? "Бронь на 48ч оформлена" : "Запрос консультации"}\n📝 ${escapeTelegramHtml(String(b.notes || "").slice(0, 300))}`
      );

      return sendJson(res, 201, { id, ...(await getPublicProjectState(slug)) });
    }

    // ---- AUTH ENDPOINTS ----
    if (req.method === "POST" && p === "/api/auth/login") {
      const b = await readBody(req);
      const email = String(b.email || "").trim().toLowerCase();
      const pw = String(b.password || "");
      const { rows } = await pool.query("SELECT * FROM users WHERE LOWER(email) = $1", [email]);
      const user = rows[0];
      if (!user || !verifyPassword(pw, user.password_hash)) {
        return sendJson(res, 401, { error: "Неверный email или пароль" });
      }
      if (!user.password_hash.startsWith("scrypt$")) {
        const upgradedHash = hashPassword(pw);
        await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [upgradedHash, user.id]);
      }
      const token = crypto.randomBytes(24).toString("hex");
      await pool.query("DELETE FROM sessions WHERE expires_at <= NOW()");
      await pool.query(
        "INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL '7 days')",
        [token, user.id]
      );
      const safeUser = { id: user.id, name: user.name, email: user.email, role: user.role };
      return sendJson(res, 200, { token, ...(await getFullAdminState(safeUser)) });
    }

    if (req.method === "POST" && p === "/api/auth/logout") {
      const hdr = req.headers.authorization || "";
      const token = hdr.startsWith("Bearer ") ? hdr.slice(7).trim() : "";
      if (token) await pool.query("DELETE FROM sessions WHERE token = $1", [token]);
      return sendJson(res, 200, { ok: true });
    }

    // ---- PROTECTED ADMIN / MANAGER API ----
    const user = await getAuthUser(req);
    if (!user) return sendJson(res, 401, { error: "Требуется авторизация" });

    if (req.method === "GET" && p === "/api/state") {
      return sendJson(res, 200, await getFullAdminState(user));
    }

    // ---- ADMIN-ONLY: PROJECTS ----
    if (req.method === "POST" && p === "/api/projects") {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Только администратор может создавать проекты" });
      const b = await readBody(req);
      const id = `proj-${crypto.randomUUID().slice(0, 6)}`;
      const slugBase =
        String(b.slug || b.name || "project")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || `jk-${id.slice(-4)}`;

      const { rows: existingSlug } = await pool.query("SELECT id FROM projects WHERE slug = $1", [slugBase]);
      const slug = existingSlug.length ? `${slugBase}-${id.slice(-3)}` : slugBase;
      const floorsCount = Math.max(1, Math.min(25, Number(b.floors_count || 4)));

      await pool.query(
        `INSERT INTO projects (id, slug, name, address, delivery_date, floors_count, accent_color)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          id,
          slug,
          b.name || "Новый ЖК",
          b.address || "ул. Центральная, 1",
          b.delivery_date || "IV кв. 2027",
          floorsCount,
          b.accent_color || "#CFA255",
        ]
      );

      const facadeId = `art-${crypto.randomUUID().slice(0, 6)}`;
      const floor2Id = `art-${crypto.randomUUID().slice(0, 6)}`;
      await pool.query(
        `INSERT INTO artboards (id, project_id, name, kind, floor_number, image_url, width, height, sort_order)
         VALUES ($1, $2, $3, 'masterplan', 0, $4, 1000, 562, 0),
                ($5, $2, 'Этаж 2', 'floor', 2, $6, 1000, 562, 2)`,
        [facadeId, id, `Фасад · ${b.name || "Новый ЖК"}`, b.facade_url || "/facade.jpg", floor2Id, LIGHT_FLOORPLAN_SVG]
      );

      return sendJson(res, 201, { id, slug, ...(await getFullAdminState(user)) });
    }

    if (req.method === "PATCH" && p.startsWith("/api/projects/") && !p.endsWith("/telegram")) {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Только администратор может редактировать контент ЖК" });
      const id = p.split("/").pop();
      const b = await readBody(req);
      const { rows } = await pool.query("SELECT * FROM projects WHERE id = $1", [id]);
      const cur = rows[0];
      if (!cur) return sendJson(res, 404, { error: "Проект не найден" });

      const nextName = b.name !== undefined ? String(b.name).trim() || cur.name : cur.name;
      const nextAddress = b.address !== undefined ? String(b.address).trim() : cur.address;
      const nextDelivery = b.delivery_date !== undefined ? String(b.delivery_date).trim() : cur.delivery_date;
      const nextFloors = b.floors_count !== undefined ? Math.max(1, Math.min(35, Number(b.floors_count) || cur.floors_count)) : cur.floors_count;
      const nextContent = b.site_content !== undefined && typeof b.site_content === "object" && b.site_content !== null
        ? b.site_content
        : cur.site_content || {};

      await pool.query(
        `UPDATE projects SET name = $1, address = $2, delivery_date = $3, floors_count = $4, site_content = $5::jsonb WHERE id = $6`,
        [nextName, nextAddress, nextDelivery, nextFloors, JSON.stringify(nextContent), id]
      );
      return sendJson(res, 200, await getFullAdminState(user));
    }

    if (req.method === "PATCH" && p.startsWith("/api/projects/") && p.endsWith("/telegram")) {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Только администратор может настраивать Telegram" });
      const id = p.split("/")[3];
      const b = await readBody(req);
      await pool.query("UPDATE projects SET telegram_bot_token = $1, telegram_chat_id = $2 WHERE id = $3", [
        String(b.telegram_bot_token || "").trim(),
        String(b.telegram_chat_id || "").trim(),
        id,
      ]);
      return sendJson(res, 200, await getFullAdminState(user));
    }

    if (req.method === "POST" && p.startsWith("/api/projects/") && p.endsWith("/telegram/test")) {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Доступ запрещён" });
      const id = p.split("/")[3];
      const { rows } = await pool.query("SELECT * FROM projects WHERE id = $1", [id]);
      if (!rows[0]) return sendJson(res, 404, { error: "Проект не найден" });
      const result = await sendTelegramAlert(
        rows[0],
        `✅ Тестовое уведомление PlanFlow CRM — ${escapeTelegramHtml(rows[0].name)}`
      );
      return sendJson(res, 200, {
        ok: true,
        sent: result.sent,
        message: result.sent ? "Сообщение отправлено в Telegram!" : `Не отправлено: ${result.reason}`,
      });
    }

    // ---- EXCEL CSV EXPORTS ----
    if (req.method === "GET" && (p === "/api/export/chessboard.csv" || p === "/api/export/deals.csv")) {
      const projectId = url.searchParams.get("project_id") || "";
      let csv = "\uFEFF";
      if (p.endsWith("chessboard.csv")) {
        const { rows } = await pool.query(
          projectId
            ? "SELECT code, building, floor, rooms, area, price_per_m2, price, status, orientation, reserved_until FROM units WHERE project_id = $1 ORDER BY floor DESC, code ASC"
            : "SELECT code, building, floor, rooms, area, price_per_m2, price, status, orientation, reserved_until FROM units ORDER BY floor DESC, code ASC",
          projectId ? [projectId] : []
        );
        csv += ["№ квартиры", "Подъезд", "Этаж", "Комнат", "Площадь м2", "Цена за м2 ($)", "Стоимость ($)", "Статус", "Ориентация", "Бронь до"].map(csvCell).join(";") + "\n";
        for (const r of rows) {
          csv += [r.code, r.building, r.floor, r.rooms, r.area, r.price_per_m2, r.price, r.status, r.orientation || "", r.reserved_until ? new Date(r.reserved_until).toLocaleString("ru-RU") : ""].map(csvCell).join(";") + "\n";
        }
      } else {
        const { rows } = await pool.query(
          projectId
            ? "SELECT client_name, phone, email, stage, budget, manager, source, notes, created_at FROM deals WHERE project_id = $1 ORDER BY created_at DESC"
            : "SELECT client_name, phone, email, stage, budget, manager, source, notes, created_at FROM deals ORDER BY created_at DESC",
          projectId ? [projectId] : []
        );
        csv += ["Клиент", "Телефон", "Email", "Этап", "Бюджет ($)", "Менеджер", "Источник", "Заметки", "Дата"].map(csvCell).join(";") + "\n";
        for (const r of rows) {
          csv += [r.client_name, r.phone, r.email, r.stage, r.budget, r.manager, r.source, r.notes, new Date(r.created_at).toLocaleString("ru-RU")].map(csvCell).join(";") + "\n";
        }
      }
      res.writeHead(200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="export.csv"`,
        "Access-Control-Allow-Origin": "*",
      });
      res.end(csv);
      return;
    }

    // ---- BULK FLOOR & UNITS GENERATOR (ADMIN ONLY) ----
    if (req.method === "POST" && p === "/api/units/generate") {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Только администратор может генерировать этажи" });
      const b = await readBody(req);
      const projectId = String(b.project_id || "").trim();
      const building = String(b.building || "Блок Б").trim() || "Блок Б";
      const fromFloor = Math.max(1, Math.min(35, Number(b.from_floor || 2)));
      const toFloor = Math.max(fromFloor, Math.min(35, Number(b.to_floor || fromFloor)));
      const perFloor = Math.max(1, Math.min(6, Number(b.units_per_floor || 4)));
      const basePpm = Math.max(400, Number(b.base_price_per_m2 || 1300));
      if (!projectId) return sendJson(res, 400, { error: "Укажите project_id" });

      const prefix = building.replace(/[^A-Za-zА-Яа-я0-9]/g, "").slice(-1).toUpperCase() || "B";
      const templates = [
        { rooms: 1, area: 46.5, orient: "Юг", view: "Вид на горы · Солнце 10:00–17:00" },
        { rooms: 2, area: 70.2, orient: "Юго-Запад", view: "Угловая панорама · Солнце 13:00–19:00" },
        { rooms: 3, area: 99.4, orient: "Юг / Запад", view: "Двусторонняя с лоджией · Солнце весь день" },
        { rooms: 2, area: 65.8, orient: "Восток", view: "Тихий зелёный двор · Утреннее солнце" },
        { rooms: 1, area: 42.0, orient: "Восток", view: "Вид во внутренний парк" },
        { rooms: 3, area: 108.0, orient: "Юг", view: "Семейная планировка с 2 санузлами" },
      ];
      let createdCount = 0;

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        for (let fl = fromFloor; fl <= toFloor; fl++) {
          const ppm = basePpm + (fl - fromFloor) * 25;
          for (let i = 0; i < perFloor; i++) {
            const tpl = templates[i % templates.length];
            const suf = String(i + 1).padStart(2, "0");
            const code = `${prefix}-${fl}${suf}`;
            const uid = `u-${crypto.randomUUID().slice(0, 7)}`;
            await client.query(
              `INSERT INTO units (id, project_id, code, building, floor, rooms, area, price_per_m2, price, status, orientation, view_label, notes)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'available', $10, $11, $12)`,
              [
                uid,
                projectId,
                code,
                building,
                fl,
                tpl.rooms,
                tpl.area,
                ppm,
                Math.round(tpl.area * ppm),
                tpl.orient,
                tpl.view,
                `${building} · типовой этаж ${fl}`,
              ]
            );
            createdCount++;
          }
        }
        await client.query(
          "UPDATE projects SET floors_count = GREATEST(floors_count, $1) WHERE id = $2",
          [toFloor, projectId]
        );
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw err;
      } finally {
        client.release();
      }
      return sendJson(res, 201, { created_count: createdCount, ...(await getFullAdminState(user)) });
    }

    // ---- DYNAMIC REPRICING (ADMIN ONLY) ----
    if (req.method === "POST" && p === "/api/units/reprice") {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Только администратор может менять цены" });
      const b = await readBody(req);
      const projectId = String(b.project_id || "").trim();
      const rooms = b.rooms !== undefined && b.rooms !== null && b.rooms !== "" ? Number(b.rooms) : 0;
      const minFloor = b.min_floor !== undefined && b.min_floor !== null && b.min_floor !== "" ? Number(b.min_floor) : 1;
      const maxFloor = b.max_floor !== undefined && b.max_floor !== null && b.max_floor !== "" ? Number(b.max_floor) : 99;
      const percent = b.percent !== undefined && b.percent !== null && b.percent !== "" ? Number(b.percent) : 0;
      const deltaPerM2 = b.delta_per_m2 !== undefined && b.delta_per_m2 !== null && b.delta_per_m2 !== "" ? Number(b.delta_per_m2) : 0;

      if (
        !Number.isFinite(rooms) || rooms < 0 ||
        !Number.isFinite(minFloor) || !Number.isFinite(maxFloor) || minFloor > maxFloor ||
        !Number.isFinite(percent) || !Number.isFinite(deltaPerM2)
      ) {
        return sendJson(res, 400, { error: "Некорректные числовые параметры переоценки" });
      }
      if (!projectId || (!percent && !deltaPerM2)) {
        return sendJson(res, 400, { error: "Укажите проект и процент или изменение цены за м²" });
      }

      const conds = ["project_id = $1", "status = 'available'", "floor >= $2", "floor <= $3"];
      const params = [projectId, minFloor, maxFloor];
      if (rooms > 0) {
        params.push(rooms);
        conds.push(`rooms = $${params.length}`);
      }

      const client = await pool.connect();
      let updatedCount = 0;
      try {
        await client.query("BEGIN");
        const { rows: targets } = await client.query(
          `SELECT id, area, price_per_m2 FROM units WHERE ${conds.join(" AND ")}`,
          params
        );
        for (const u of targets) {
          const nextPpm = Math.max(300, Math.round(u.price_per_m2 * (1 + percent / 100) + deltaPerM2));
          const nextPrice = Math.round(u.area * nextPpm);
          await client.query("UPDATE units SET price_per_m2 = $1, price = $2 WHERE id = $3", [nextPpm, nextPrice, u.id]);
        }
        updatedCount = targets.length;
        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK").catch(() => {});
        throw txErr;
      } finally {
        client.release();
      }
      return sendJson(res, 200, { updated_count: updatedCount, ...(await getFullAdminState(user)) });
    }

    if (req.method === "DELETE" && p.startsWith("/api/projects/")) {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Доступ запрещён" });
      const id = p.split("/").pop();
      await pool.query("DELETE FROM projects WHERE id = $1", [id]);
      return sendJson(res, 200, await getFullAdminState(user));
    }

    // ---- ADMIN-ONLY: USERS & ROLES ----
    if (req.method === "POST" && p === "/api/users") {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Доступ запрещён" });
      const b = await readBody(req);
      const id = `usr-${crypto.randomUUID().slice(0, 6)}`;
      await pool.query(
        `INSERT INTO users (id, name, email, password_hash, role)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          id,
          b.name || "Сотрудник",
          String(b.email || "").trim().toLowerCase(),
          hashPassword(b.password || "123456"),
          b.role === "admin" ? "admin" : b.role === "broker" ? "broker" : "manager",
        ]
      );
      return sendJson(res, 201, await getFullAdminState(user));
    }

    if (req.method === "PATCH" && p.startsWith("/api/users/")) {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Доступ запрещён" });
      const id = p.split("/").pop();
      const b = await readBody(req);
      const nextRole = b.role === "admin" ? "admin" : b.role === "broker" ? "broker" : "manager";
      if (id === user.id && nextRole !== "admin") {
        return sendJson(res, 400, { error: "Нельзя понизить роль текущего администратора" });
      }
      await pool.query("UPDATE users SET role = $1 WHERE id = $2", [nextRole, id]);
      return sendJson(res, 200, await getFullAdminState(user));
    }

    if (req.method === "DELETE" && p.startsWith("/api/users/")) {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Доступ запрещён" });
      const id = p.split("/").pop();
      if (id === user.id) return sendJson(res, 400, { error: "Нельзя удалить текущего пользователя" });
      await pool.query("DELETE FROM users WHERE id = $1", [id]);
      return sendJson(res, 200, await getFullAdminState(user));
    }

    // ---- ADMIN-ONLY: ARTBOARDS & SHAPES ----
    if (req.method === "POST" && p === "/api/artboards") {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Только администратор может редактировать планы" });
      const b = await readBody(req);
      const id = `art-${crypto.randomUUID().slice(0, 8)}`;
      const { rows } = await pool.query(
        "SELECT COALESCE(MAX(sort_order), 0)::int AS m FROM artboards WHERE project_id = $1",
        [b.project_id]
      );
      await pool.query(
        `INSERT INTO artboards (id, project_id, name, kind, floor_number, image_url, width, height, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          id,
          b.project_id,
          b.name || "Новый план",
          b.kind || "floor",
          Number(b.floor_number || 0),
          b.image_url || LIGHT_FLOORPLAN_SVG,
          Number(b.width || 1000),
          Number(b.height || 562),
          rows[0].m + 1,
        ]
      );
      return sendJson(res, 201, { id, ...(await getFullAdminState(user)) });
    }

    if (req.method === "PATCH" && p.startsWith("/api/artboards/")) {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Доступ запрещён" });
      const id = p.split("/").pop();
      const b = await readBody(req);
      const { rows } = await pool.query("SELECT * FROM artboards WHERE id = $1", [id]);
      const cur = rows[0];
      if (!cur) return sendJson(res, 404, { error: "План не найден" });
      await pool.query(
        `UPDATE artboards SET name = $1, kind = $2, floor_number = $3, image_url = $4, width = $5, height = $6 WHERE id = $7`,
        [
          b.name !== undefined ? String(b.name).trim() || cur.name : cur.name,
          b.kind === "masterplan" || b.kind === "floor" ? b.kind : cur.kind,
          b.floor_number !== undefined ? Number(b.floor_number) : cur.floor_number,
          b.image_url !== undefined ? String(b.image_url) : cur.image_url,
          b.width !== undefined ? Number(b.width) : cur.width,
          b.height !== undefined ? Number(b.height) : cur.height,
          id,
        ]
      );
      return sendJson(res, 200, await getFullAdminState(user));
    }

    if (req.method === "DELETE" && p.startsWith("/api/artboards/")) {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Доступ запрещён" });
      const id = p.split("/").pop();
      await pool.query("DELETE FROM artboards WHERE id = $1", [id]);
      return sendJson(res, 200, await getFullAdminState(user));
    }

    if (req.method === "POST" && p === "/api/shapes") {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Только администратор может редактировать полигоны" });
      const b = await readBody(req);
      const id = `s-${crypto.randomUUID().slice(0, 8)}`;
      await pool.query(
        `INSERT INTO shapes (id, artboard_id, type, label, points, unit_id, target_artboard_id, color, tooltip_title, tooltip_body, visible)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, TRUE)`,
        [
          id,
          b.artboard_id,
          b.type || "polygon",
          b.label || "Новая область",
          JSON.stringify(b.points || []),
          b.unit_id || null,
          b.target_artboard_id || null,
          b.color || "#1E7E5A",
          b.tooltip_title || b.label || "Новая область",
          b.tooltip_body || "",
        ]
      );
      return sendJson(res, 201, { id, ...(await getFullAdminState(user)) });
    }

    if (req.method === "PATCH" && p.startsWith("/api/shapes/")) {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Доступ запрещён" });
      const id = p.split("/").pop();
      const b = await readBody(req);
      const { rows } = await pool.query("SELECT * FROM shapes WHERE id = $1", [id]);
      const cur = rows[0];
      if (!cur) return sendJson(res, 404, { error: "Shape not found" });

      await pool.query(
        `UPDATE shapes SET
          label = $1, points = $2::jsonb, unit_id = $3, target_artboard_id = $4,
          color = $5, tooltip_title = $6, tooltip_body = $7, visible = $8
         WHERE id = $9`,
        [
          b.label ?? cur.label,
          JSON.stringify(b.points ?? cur.points),
          b.unit_id !== undefined ? b.unit_id || null : cur.unit_id,
          b.target_artboard_id !== undefined ? b.target_artboard_id || null : cur.target_artboard_id,
          b.color ?? cur.color,
          b.tooltip_title ?? cur.tooltip_title,
          b.tooltip_body ?? cur.tooltip_body,
          b.visible !== undefined ? Boolean(b.visible) : cur.visible,
          id,
        ]
      );
      return sendJson(res, 200, await getFullAdminState(user));
    }

    if (req.method === "DELETE" && p.startsWith("/api/shapes/")) {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Доступ запрещён" });
      const id = p.split("/").pop();
      await pool.query("DELETE FROM shapes WHERE id = $1", [id]);
      return sendJson(res, 200, await getFullAdminState(user));
    }

    // ---- UNITS (ADMIN & MANAGER) ----
    if (req.method === "POST" && p === "/api/units") {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Только администратор может добавлять квартиры" });
      const b = await readBody(req);
      const projectId = String(b.project_id || "").trim();
      if (!projectId) return sendJson(res, 400, { error: "Укажите project_id" });

      const status = b.status ?? "available";
      if (!VALID_UNIT_STATUSES.has(status)) {
        return sendJson(res, 400, { error: "Некорректный статус квартиры" });
      }

      const floor = b.floor !== undefined && b.floor !== null && b.floor !== "" ? Number(b.floor) : 2;
      const rooms = b.rooms !== undefined && b.rooms !== null && b.rooms !== "" ? Number(b.rooms) : 2;
      const area = b.area !== undefined && b.area !== null && b.area !== "" ? Number(b.area) : 60;
      const ppm = b.price_per_m2 !== undefined && b.price_per_m2 !== null && b.price_per_m2 !== "" ? Number(b.price_per_m2) : 1350;
      const price = b.price !== undefined && b.price !== null && b.price !== "" ? Number(b.price) : Math.round(area * ppm);

      if (
        !Number.isFinite(floor) || floor <= 0 ||
        !Number.isFinite(rooms) || rooms <= 0 ||
        !Number.isFinite(area) || area <= 0 ||
        !Number.isFinite(ppm) || ppm <= 0 ||
        !Number.isFinite(price) || price <= 0
      ) {
        return sendJson(res, 400, { error: "Числовые параметры квартиры должны быть больше 0" });
      }

      const id = `u-${crypto.randomUUID().slice(0, 6)}`;
      await pool.query(
        `INSERT INTO units (id, project_id, code, building, floor, rooms, area, price_per_m2, price, status, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          id,
          projectId,
          String(b.code || "").trim() || `A-${Math.floor(100 + Math.random() * 899)}`,
          String(b.building || "").trim() || "Подъезд 1",
          floor,
          rooms,
          area,
          ppm,
          price,
          status,
          b.notes || "",
        ]
      );
      return sendJson(res, 201, { id, ...(await getFullAdminState(user)) });
    }

    if (req.method === "PATCH" && p.startsWith("/api/units/")) {
      const id = p.split("/").pop();
      const b = await readBody(req);

      const adminOnlyFields = ["code", "floor", "rooms", "area", "price_per_m2", "price"];
      if (user.role !== "admin" && adminOnlyFields.some((f) => b[f] !== undefined)) {
        return sendJson(res, 403, { error: "Только администратор может изменять параметры и цену квартиры" });
      }

      if (b.status !== undefined && !VALID_UNIT_STATUSES.has(b.status)) {
        return sendJson(res, 400, { error: "Некорректный статус квартиры" });
      }

      const { rows } = await pool.query("SELECT * FROM units WHERE id = $1", [id]);
      const cur = rows[0];
      if (!cur) return sendJson(res, 404, { error: "Unit not found" });

      const nextCode = b.code !== undefined ? String(b.code).trim() : cur.code;
      if (!nextCode) return sendJson(res, 400, { error: "Некорректный номер квартиры" });

      const nextFloor = b.floor !== undefined ? Number(b.floor) : cur.floor;
      const nextRooms = b.rooms !== undefined ? Number(b.rooms) : cur.rooms;
      const area = b.area !== undefined ? Number(b.area) : cur.area;
      const ppm = b.price_per_m2 !== undefined ? Number(b.price_per_m2) : cur.price_per_m2;
      const price = b.price !== undefined ? Number(b.price) : Math.round(area * ppm);

      if (
        !Number.isFinite(nextFloor) || nextFloor <= 0 ||
        !Number.isFinite(nextRooms) || nextRooms <= 0 ||
        !Number.isFinite(area) || area <= 0 ||
        !Number.isFinite(ppm) || ppm <= 0 ||
        !Number.isFinite(price) || price <= 0
      ) {
        return sendJson(res, 400, { error: "Числовые параметры квартиры должны быть больше 0" });
      }

      const nextStatus = b.status ?? cur.status;
      const nextReservedUntil =
        nextStatus === "reserved"
          ? cur.reserved_until || new Date(Date.now() + 48 * 3600 * 1000).toISOString()
          : null;

      await pool.query(
        `UPDATE units SET code = $1, floor = $2, rooms = $3, area = $4, price_per_m2 = $5, price = $6, status = $7, reserved_until = $8, notes = $9
         WHERE id = $10`,
        [
          nextCode,
          nextFloor,
          nextRooms,
          area,
          ppm,
          price,
          nextStatus,
          nextReservedUntil,
          b.notes ?? cur.notes,
          id,
        ]
      );
      return sendJson(res, 200, await getFullAdminState(user));
    }

    // ---- DEALS (ADMIN & MANAGER) ----
    if (req.method === "POST" && p === "/api/deals") {
      const b = await readBody(req);
      const id = `d-${crypto.randomUUID().slice(0, 8)}`;
      const projectId = String(b.project_id || "").trim();
      if (!projectId) return sendJson(res, 400, { error: "Укажите project_id" });

      const stage = b.stage ?? "new";
      if (!VALID_DEAL_STAGES.has(stage)) {
        return sendJson(res, 400, { error: "Некорректный этап сделки" });
      }

      const budget = b.budget !== undefined && b.budget !== null && b.budget !== "" ? Number(b.budget) : 0;
      if (!Number.isFinite(budget) || budget < 0) {
        return sendJson(res, 400, { error: "Некорректный бюджет" });
      }

      const unitId = String(b.unit_id || "").trim() || null;

      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        if (unitId) {
          const unitCheck = await client.query(
            "SELECT id FROM units WHERE id = $1 AND project_id = $2",
            [unitId, projectId]
          );
          if (unitCheck.rowCount === 0) {
            await client.query("ROLLBACK");
            return sendJson(res, 400, { error: "Квартира не принадлежит выбранному проекту" });
          }
        }

        await client.query(
          `INSERT INTO deals (id, project_id, client_name, phone, email, unit_id, stage, budget, manager, source, notes)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            id,
            projectId,
            b.client_name || "Новый клиент",
            b.phone || "",
            b.email || "",
            unitId,
            stage,
            budget,
            b.manager || user.name.split(" ")[0],
            b.source || "CRM",
            b.notes || "",
          ]
        );

        if (unitId && (stage === "reserved" || stage === "contract")) {
          await client.query(
            "UPDATE units SET status = 'reserved', reserved_until = COALESCE(reserved_until, NOW() + INTERVAL '48 hours') WHERE id = $1 AND project_id = $2",
            [unitId, projectId]
          );
        } else if (unitId && stage === "paid") {
          await client.query(
            "UPDATE units SET status = 'sold', reserved_until = NULL WHERE id = $1 AND project_id = $2",
            [unitId, projectId]
          );
        }

        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK").catch(() => {});
        throw txErr;
      } finally {
        client.release();
      }
      return sendJson(res, 201, { id, ...(await getFullAdminState(user)) });
    }

    if (req.method === "PATCH" && p.startsWith("/api/deals/")) {
      const id = p.split("/").pop();
      const b = await readBody(req);

      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        const { rows } = await client.query("SELECT * FROM deals WHERE id = $1", [id]);
        const cur = rows[0];
        if (!cur) {
          await client.query("ROLLBACK");
          return sendJson(res, 404, { error: "Deal not found" });
        }

        const nextStage = b.stage ?? cur.stage;
        if (!VALID_DEAL_STAGES.has(nextStage)) {
          await client.query("ROLLBACK");
          return sendJson(res, 400, { error: "Некорректный этап сделки" });
        }

        const nextBudget = b.budget !== undefined ? Number(b.budget) : cur.budget;
        if (!Number.isFinite(nextBudget) || nextBudget < 0) {
          await client.query("ROLLBACK");
          return sendJson(res, 400, { error: "Некорректный бюджет" });
        }

        const nextUnitId = b.unit_id !== undefined ? (String(b.unit_id || "").trim() || null) : cur.unit_id;
        if (nextUnitId) {
          const unitCheck = await client.query(
            "SELECT id FROM units WHERE id = $1 AND project_id = $2",
            [nextUnitId, cur.project_id]
          );
          if (unitCheck.rowCount === 0) {
            await client.query("ROLLBACK");
            return sendJson(res, 400, { error: "Квартира не принадлежит проекту сделки" });
          }
        }

        await client.query(
          `UPDATE deals SET client_name = $1, phone = $2, email = $3, unit_id = $4, stage = $5, budget = $6, manager = $7, notes = $8
           WHERE id = $9`,
          [
            b.client_name ?? cur.client_name,
            b.phone ?? cur.phone,
            b.email ?? cur.email,
            nextUnitId,
            nextStage,
            nextBudget,
            b.manager ?? cur.manager,
            b.notes ?? cur.notes,
            id,
          ]
        );

        if (nextUnitId) {
          if (nextStage === "reserved" || nextStage === "contract") {
            await client.query(
              "UPDATE units SET status = 'reserved', reserved_until = COALESCE(reserved_until, NOW() + INTERVAL '48 hours') WHERE id = $1 AND project_id = $2",
              [nextUnitId, cur.project_id]
            );
          } else if (nextStage === "paid") {
            await client.query(
              "UPDATE units SET status = 'sold', reserved_until = NULL WHERE id = $1 AND project_id = $2",
              [nextUnitId, cur.project_id]
            );
          }
        }

        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK").catch(() => {});
        throw txErr;
      } finally {
        client.release();
      }
      return sendJson(res, 200, await getFullAdminState(user));
    }

    if (req.method === "POST" && p === "/api/uploads/model") {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Только администратор может загружать 3D-модели" });
      const b = await readBody(req);
      const rawName = String(b.filename || "model.glb").toLowerCase();
      const ext = rawName.endsWith(".gltf") ? ".gltf" : rawName.endsWith(".glb") ? ".glb" : "";
      if (!ext) return sendJson(res, 400, { error: "Поддерживаются только файлы .glb и .gltf" });
      const base64 = String(b.data_base64 || "").replace(/^data:[^;]+;base64,/, "");
      if (!base64) return sendJson(res, 400, { error: "Пустой файл" });
      const buf = Buffer.from(base64, "base64");
      if (buf.length > 14 * 1024 * 1024) return sendJson(res, 400, { error: "Максимальный размер 3D-модели — 14 МБ" });
      const safeName = `m-${crypto.randomUUID().slice(0, 10)}${ext}`;
      fs.writeFileSync(path.join(UPLOADS_DIR, safeName), buf);
      return sendJson(res, 201, { url: `/api/uploads/${safeName}` });
    }

    if (req.method === "DELETE" && p.startsWith("/api/deals/")) {
      if (user.role === "broker") {
        return sendJson(res, 403, { error: "Брокер не может удалять сделки" });
      }
      const id = p.split("/").pop();
      await pool.query("DELETE FROM deals WHERE id = $1", [id]);
      return sendJson(res, 200, await getFullAdminState(user));
    }

    sendJson(res, 404, { error: "Endpoint not found" });
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: err.message || "Internal server error" });
  }
});

initSchema()
  .then(() => {
    server.listen(PORT, "127.0.0.1", () => {
      console.log(`PlanFlow SaaS API (PostgreSQL) running at http://127.0.0.1:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Failed to connect/initialize PostgreSQL:", err.message);
    process.exit(1);
  });
