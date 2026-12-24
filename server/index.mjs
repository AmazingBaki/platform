import http from "node:http";
import crypto from "node:crypto";
import { db, initSchema, hashPassword, LIGHT_FLOORPLAN_SVG } from "./db.mjs";

initSchema();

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

function getAuthUser(req) {
  const hdr = req.headers.authorization || "";
  const token = hdr.startsWith("Bearer ") ? hdr.slice(7).trim() : "";
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.created_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token);
  return row || null;
}

function getFullAdminState(user) {
  const projects = db.prepare("SELECT * FROM projects ORDER BY created_at ASC").all();
  const artboards = db.prepare("SELECT * FROM artboards ORDER BY sort_order ASC, name ASC").all();
  const units = db.prepare("SELECT * FROM units ORDER BY floor ASC, code ASC").all();
  const shapes = db
    .prepare("SELECT * FROM shapes")
    .all()
    .map((s) => ({ ...s, points: JSON.parse(s.points_json), visible: Boolean(s.visible) }));
  const deals = db.prepare("SELECT * FROM deals ORDER BY created_at DESC").all();
  const users =
    user.role === "admin"
      ? db.prepare("SELECT id, name, email, role, created_at FROM users ORDER BY created_at ASC").all()
      : [];
  return { user, projects, artboards, units, shapes, deals, users };
}

function getPublicProjectState(slug) {
  const project = db.prepare("SELECT * FROM projects WHERE slug = ?").get(slug);
  if (!project) return null;
  const artboards = db
    .prepare("SELECT * FROM artboards WHERE project_id = ? ORDER BY sort_order ASC, name ASC")
    .all(project.id);
  const artIds = artboards.map((a) => a.id);
  const units = db
    .prepare("SELECT id, project_id, code, building, floor, rooms, area, price_per_m2, price, status, notes FROM units WHERE project_id = ? ORDER BY floor ASC, code ASC")
    .all(project.id);
  const shapes = artIds.length
    ? db
        .prepare(`SELECT * FROM shapes WHERE artboard_id IN (${artIds.map(() => "?").join(",")})`)
        .all(...artIds)
        .map((s) => ({ ...s, points: JSON.parse(s.points_json), visible: Boolean(s.visible) }))
    : [];
  return { project, artboards, units, shapes };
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
    // ---- UNIVERSAL EMBED SCRIPT (embed on ANY website!) ----
    if (req.method === "GET" && p === "/embed.js") {
      const origin = url.searchParams.get("app") || "http://localhost:5174";
      const script = `(function(){
  document.querySelectorAll('[data-planflow]').forEach(function(el){
    if (el.dataset.pfMounted) return;
    el.dataset.pfMounted = '1';
    var slug = el.getAttribute('data-planflow') || 'alatoo';
    var h = el.getAttribute('data-height') || '760px';
    var iframe = document.createElement('iframe');
    iframe.src = '${origin}/?embed=' + encodeURIComponent(slug);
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
    if (req.method === "GET" && p.startsWith("/api/public/projects/")) {
      const slug = decodeURIComponent(p.replace("/api/public/projects/", "").split("/")[0]);
      const data = getPublicProjectState(slug);
      if (!data) return sendJson(res, 404, { error: "Проект не найден" });
      return sendJson(res, 200, data);
    }

    if (req.method === "POST" && p.startsWith("/api/public/projects/") && p.endsWith("/leads")) {
      const slug = decodeURIComponent(p.split("/")[4]);
      const project = db.prepare("SELECT * FROM projects WHERE slug = ?").get(slug);
      if (!project) return sendJson(res, 404, { error: "Проект не найден" });
      const b = await readBody(req);
      const id = `d-${crypto.randomUUID().slice(0, 8)}`;
      const unitId = b.unit_id || null;
      const stage = b.reserve_unit ? "reserved" : "new";

      db.prepare(
        "INSERT INTO deals (id, project_id, client_name, phone, email, unit_id, stage, budget, manager, source, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).run(
        id,
        project.id,
        b.client_name || "Покупатель с сайта",
        b.phone || "",
        b.email || "",
        unitId,
        stage,
        Number(b.budget || 0),
        "Алина",
        b.source || "Виджет на сайте",
        b.notes || "",
        new Date().toISOString()
      );

      if (unitId && b.reserve_unit) {
        db.prepare("UPDATE units SET status = 'reserved' WHERE id = ? AND status = 'available'").run(unitId);
      }
      return sendJson(res, 201, { id, ...getPublicProjectState(slug) });
    }

    // ---- AUTH ENDPOINTS ----
    if (req.method === "POST" && p === "/api/auth/login") {
      const b = await readBody(req);
      const email = String(b.email || "").trim().toLowerCase();
      const pw = String(b.password || "");
      const user = db.prepare("SELECT * FROM users WHERE lower(email) = ?").get(email);
      if (!user || user.password_hash !== hashPassword(pw)) {
        return sendJson(res, 401, { error: "Неверный email или пароль" });
      }
      const token = crypto.randomBytes(24).toString("hex");
      db.prepare("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)").run(
        token,
        user.id,
        new Date().toISOString()
      );
      const safeUser = { id: user.id, name: user.name, email: user.email, role: user.role };
      return sendJson(res, 200, { token, ...getFullAdminState(safeUser) });
    }

    if (req.method === "POST" && p === "/api/auth/logout") {
      const hdr = req.headers.authorization || "";
      const token = hdr.startsWith("Bearer ") ? hdr.slice(7).trim() : "";
      if (token) db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
      return sendJson(res, 200, { ok: true });
    }

    // ---- PROTECTED ADMIN / MANAGER API ----
    const user = getAuthUser(req);
    if (!user) return sendJson(res, 401, { error: "Требуется авторизация" });

    if (req.method === "GET" && p === "/api/state") {
      return sendJson(res, 200, getFullAdminState(user));
    }

    // ---- ADMIN-ONLY: PROJECTS ----
    if (req.method === "POST" && p === "/api/projects") {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Только администратор может создавать проекты" });
      const b = await readBody(req);
      const id = `proj-${crypto.randomUUID().slice(0, 6)}`;
      const slugBase = String(b.slug || b.name || "project")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || `jk-${id.slice(-4)}`;
      const slug = db.prepare("SELECT id FROM projects WHERE slug = ?").get(slugBase)
        ? `${slugBase}-${id.slice(-3)}`
        : slugBase;

      const floorsCount = Math.max(1, Math.min(25, Number(b.floors_count || 4)));
      db.prepare(
        "INSERT INTO projects (id, slug, name, address, delivery_date, floors_count, accent_color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      ).run(
        id,
        slug,
        b.name || "Новый ЖК",
        b.address || "ул. Центральная, 1",
        b.delivery_date || "IV кв. 2027",
        floorsCount,
        b.accent_color || "#CFA255",
        new Date().toISOString()
      );

      // Auto-create facade artboard + floor 2 starter artboard so it works immediately
      const facadeId = `art-${crypto.randomUUID().slice(0, 6)}`;
      const floor2Id = `art-${crypto.randomUUID().slice(0, 6)}`;
      db.prepare(
        "INSERT INTO artboards (id, project_id, name, kind, floor_number, image_url, width, height, sort_order) VALUES (?, ?, ?, 'masterplan', 0, ?, 1000, 562, 0)"
      ).run(facadeId, id, `Фасад · ${b.name || "Новый ЖК"}`, b.facade_url || "/facade.jpg");
      db.prepare(
        "INSERT INTO artboards (id, project_id, name, kind, floor_number, image_url, width, height, sort_order) VALUES (?, ?, ?, 'floor', 2, ?, 1000, 640, 2)"
      ).run(floor2Id, id, "Этаж 2", LIGHT_FLOORPLAN_SVG);

      return sendJson(res, 201, { id, slug, ...getFullAdminState(user) });
    }

    if (req.method === "DELETE" && p.startsWith("/api/projects/")) {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Доступ запрещён" });
      const id = p.split("/").pop();
      db.prepare("DELETE FROM projects WHERE id = ?").run(id);
      return sendJson(res, 200, getFullAdminState(user));
    }

    // ---- ADMIN-ONLY: USERS & ROLES ----
    if (req.method === "POST" && p === "/api/users") {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Доступ запрещён" });
      const b = await readBody(req);
      const id = `usr-${crypto.randomUUID().slice(0, 6)}`;
      db.prepare(
        "INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)"
      ).run(
        id,
        b.name || "Сотрудник",
        String(b.email || "").trim().toLowerCase(),
        hashPassword(b.password || "123456"),
        b.role === "admin" ? "admin" : "manager",
        new Date().toISOString()
      );
      return sendJson(res, 201, getFullAdminState(user));
    }

    if (req.method === "DELETE" && p.startsWith("/api/users/")) {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Доступ запрещён" });
      const id = p.split("/").pop();
      if (id === user.id) return sendJson(res, 400, { error: "Нельзя удалить текущего пользователя" });
      db.prepare("DELETE FROM users WHERE id = ?").run(id);
      return sendJson(res, 200, getFullAdminState(user));
    }

    // ---- ADMIN-ONLY: ARTBOARDS & SHAPES ----
    if (req.method === "POST" && p === "/api/artboards") {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Только администратор может редактировать планы" });
      const b = await readBody(req);
      const id = `art-${crypto.randomUUID().slice(0, 8)}`;
      const maxOrder = db.prepare("SELECT COALESCE(MAX(sort_order), 0) as m FROM artboards WHERE project_id = ?").get(b.project_id).m;
      db.prepare(
        "INSERT INTO artboards (id, project_id, name, kind, floor_number, image_url, width, height, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).run(
        id,
        b.project_id,
        b.name || "Новый план",
        b.kind || "floor",
        Number(b.floor_number || 0),
        b.image_url || LIGHT_FLOORPLAN_SVG,
        Number(b.width || 1000),
        Number(b.height || 640),
        maxOrder + 1
      );
      return sendJson(res, 201, { id, ...getFullAdminState(user) });
    }

    if (req.method === "DELETE" && p.startsWith("/api/artboards/")) {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Доступ запрещён" });
      const id = p.split("/").pop();
      db.prepare("DELETE FROM artboards WHERE id = ?").run(id);
      return sendJson(res, 200, getFullAdminState(user));
    }

    if (req.method === "POST" && p === "/api/shapes") {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Только администратор может редактировать полигоны" });
      const b = await readBody(req);
      const id = `s-${crypto.randomUUID().slice(0, 8)}`;
      db.prepare(
        "INSERT INTO shapes (id, artboard_id, type, label, points_json, unit_id, target_artboard_id, color, tooltip_title, tooltip_body, visible) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)"
      ).run(
        id,
        b.artboard_id,
        b.type || "polygon",
        b.label || "Новая область",
        JSON.stringify(b.points || []),
        b.unit_id || null,
        b.target_artboard_id || null,
        b.color || "#1E7E5A",
        b.tooltip_title || b.label || "Новая область",
        b.tooltip_body || ""
      );
      return sendJson(res, 201, { id, ...getFullAdminState(user) });
    }

    if (req.method === "PATCH" && p.startsWith("/api/shapes/")) {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Доступ запрещён" });
      const id = p.split("/").pop();
      const b = await readBody(req);
      const cur = db.prepare("SELECT * FROM shapes WHERE id = ?").get(id);
      if (!cur) return sendJson(res, 404, { error: "Shape not found" });

      db.prepare(
        `UPDATE shapes SET
          label = ?, points_json = ?, unit_id = ?, target_artboard_id = ?,
          color = ?, tooltip_title = ?, tooltip_body = ?, visible = ?
         WHERE id = ?`
      ).run(
        b.label ?? cur.label,
        b.points ? JSON.stringify(b.points) : cur.points_json,
        b.unit_id !== undefined ? b.unit_id || null : cur.unit_id,
        b.target_artboard_id !== undefined ? b.target_artboard_id || null : cur.target_artboard_id,
        b.color ?? cur.color,
        b.tooltip_title ?? cur.tooltip_title,
        b.tooltip_body ?? cur.tooltip_body,
        b.visible !== undefined ? (b.visible ? 1 : 0) : cur.visible,
        id
      );
      return sendJson(res, 200, getFullAdminState(user));
    }

    if (req.method === "DELETE" && p.startsWith("/api/shapes/")) {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Доступ запрещён" });
      const id = p.split("/").pop();
      db.prepare("DELETE FROM shapes WHERE id = ?").run(id);
      return sendJson(res, 200, getFullAdminState(user));
    }

    // ---- UNITS (ADMIN & MANAGER) ----
    if (req.method === "POST" && p === "/api/units") {
      if (user.role !== "admin") return sendJson(res, 403, { error: "Только администратор может добавлять квартиры" });
      const b = await readBody(req);
      const id = `u-${crypto.randomUUID().slice(0, 6)}`;
      const area = Number(b.area || 60);
      const ppm = Number(b.price_per_m2 || 1350);
      db.prepare(
        "INSERT INTO units (id, project_id, code, building, floor, rooms, area, price_per_m2, price, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).run(
        id,
        b.project_id,
        b.code || `A-${Math.floor(100 + Math.random() * 899)}`,
        b.building || "Подъезд 1",
        Number(b.floor || 2),
        Number(b.rooms || 2),
        area,
        ppm,
        Math.round(area * ppm),
        b.status || "available",
        b.notes || ""
      );
      return sendJson(res, 201, { id, ...getFullAdminState(user) });
    }

    if (req.method === "PATCH" && p.startsWith("/api/units/")) {
      const id = p.split("/").pop();
      const b = await readBody(req);
      const cur = db.prepare("SELECT * FROM units WHERE id = ?").get(id);
      if (!cur) return sendJson(res, 404, { error: "Unit not found" });

      const area = b.area !== undefined ? Number(b.area) : cur.area;
      const ppm = b.price_per_m2 !== undefined ? Number(b.price_per_m2) : cur.price_per_m2;
      const price = b.price !== undefined ? Number(b.price) : Math.round(area * ppm);

      db.prepare(
        "UPDATE units SET code = ?, floor = ?, rooms = ?, area = ?, price_per_m2 = ?, price = ?, status = ?, notes = ? WHERE id = ?"
      ).run(
        b.code ?? cur.code,
        b.floor !== undefined ? Number(b.floor) : cur.floor,
        b.rooms !== undefined ? Number(b.rooms) : cur.rooms,
        area,
        ppm,
        price,
        b.status ?? cur.status,
        b.notes ?? cur.notes,
        id
      );
      return sendJson(res, 200, getFullAdminState(user));
    }

    // ---- DEALS (ADMIN & MANAGER) ----
    if (req.method === "POST" && p === "/api/deals") {
      const b = await readBody(req);
      const id = `d-${crypto.randomUUID().slice(0, 8)}`;
      const stage = b.stage || "new";
      const unitId = b.unit_id || null;

      db.prepare(
        "INSERT INTO deals (id, project_id, client_name, phone, email, unit_id, stage, budget, manager, source, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).run(
        id,
        b.project_id,
        b.client_name || "Новый клиент",
        b.phone || "",
        b.email || "",
        unitId,
        stage,
        Number(b.budget || 0),
        b.manager || user.name.split(" ")[0],
        b.source || "CRM",
        b.notes || "",
        new Date().toISOString()
      );

      if (unitId && stage === "reserved") {
        db.prepare("UPDATE units SET status = 'reserved' WHERE id = ?").run(unitId);
      } else if (unitId && stage === "paid") {
        db.prepare("UPDATE units SET status = 'sold' WHERE id = ?").run(unitId);
      }
      return sendJson(res, 201, { id, ...getFullAdminState(user) });
    }

    if (req.method === "PATCH" && p.startsWith("/api/deals/")) {
      const id = p.split("/").pop();
      const b = await readBody(req);
      const cur = db.prepare("SELECT * FROM deals WHERE id = ?").get(id);
      if (!cur) return sendJson(res, 404, { error: "Deal not found" });

      const nextStage = b.stage ?? cur.stage;
      const nextUnitId = b.unit_id !== undefined ? b.unit_id || null : cur.unit_id;

      db.prepare(
        "UPDATE deals SET client_name = ?, phone = ?, email = ?, unit_id = ?, stage = ?, budget = ?, manager = ?, notes = ? WHERE id = ?"
      ).run(
        b.client_name ?? cur.client_name,
        b.phone ?? cur.phone,
        b.email ?? cur.email,
        nextUnitId,
        nextStage,
        b.budget !== undefined ? Number(b.budget) : cur.budget,
        b.manager ?? cur.manager,
        b.notes ?? cur.notes,
        id
      );

      if (nextUnitId) {
        if (nextStage === "reserved" || nextStage === "contract") {
          db.prepare("UPDATE units SET status = 'reserved' WHERE id = ?").run(nextUnitId);
        } else if (nextStage === "paid") {
          db.prepare("UPDATE units SET status = 'sold' WHERE id = ?").run(nextUnitId);
        }
      }
      return sendJson(res, 200, getFullAdminState(user));
    }

    if (req.method === "DELETE" && p.startsWith("/api/deals/")) {
      const id = p.split("/").pop();
      db.prepare("DELETE FROM deals WHERE id = ?").run(id);
      return sendJson(res, 200, getFullAdminState(user));
    }

    sendJson(res, 404, { error: "Endpoint not found" });
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: err.message || "Internal server error" });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`PlanFlow SaaS API running at http://127.0.0.1:${PORT}`);
});
