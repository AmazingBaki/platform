import http from "node:http";
import crypto from "node:crypto";
import { db, initSchema } from "./db.mjs";

initSchema();

const PORT = Number(process.env.PORT || 4180);

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 15 * 1024 * 1024) reject(new Error("Payload too large"));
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

function getFullState() {
  const artboards = db.prepare("SELECT * FROM artboards ORDER BY sort_order ASC, name ASC").all();
  const units = db.prepare("SELECT * FROM units ORDER BY floor ASC, code ASC").all();
  const shapes = db
    .prepare("SELECT * FROM shapes")
    .all()
    .map((s) => ({
      ...s,
      points: JSON.parse(s.points_json),
      visible: Boolean(s.visible),
    }));
  const deals = db.prepare("SELECT * FROM deals ORDER BY created_at DESC").all();
  return { artboards, units, shapes, deals };
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  const url = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
  const p = url.pathname;

  try {
    // Full bootstrap state
    if (req.method === "GET" && p === "/api/state") {
      return sendJson(res, 200, getFullState());
    }

    // ---- ARTBOARDS ----
    if (req.method === "POST" && p === "/api/artboards") {
      const b = await readBody(req);
      const id = `art-${crypto.randomUUID().slice(0, 8)}`;
      const maxOrder = db.prepare("SELECT COALESCE(MAX(sort_order), 0) as m FROM artboards").get().m;
      db.prepare(
        "INSERT INTO artboards (id, name, kind, floor_number, image_url, width, height, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      ).run(
        id,
        b.name || "Новый план",
        b.kind || "floor",
        Number(b.floor_number || 0),
        b.image_url,
        Number(b.width || 1000),
        Number(b.height || 640),
        maxOrder + 1
      );
      return sendJson(res, 201, { id, ...getFullState() });
    }

    if (req.method === "DELETE" && p.startsWith("/api/artboards/")) {
      const id = p.split("/").pop();
      db.prepare("DELETE FROM artboards WHERE id = ?").run(id);
      return sendJson(res, 200, getFullState());
    }

    // ---- SHAPES ----
    if (req.method === "POST" && p === "/api/shapes") {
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
        b.color || "#3B82F6",
        b.tooltip_title || b.label || "Новая область",
        b.tooltip_body || ""
      );
      return sendJson(res, 201, { id, ...getFullState() });
    }

    if (req.method === "PATCH" && p.startsWith("/api/shapes/")) {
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
      return sendJson(res, 200, getFullState());
    }

    if (req.method === "DELETE" && p.startsWith("/api/shapes/")) {
      const id = p.split("/").pop();
      db.prepare("DELETE FROM shapes WHERE id = ?").run(id);
      return sendJson(res, 200, getFullState());
    }

    // ---- UNITS (CHESSBOARD / INVENTORY) ----
    if (req.method === "POST" && p === "/api/units") {
      const b = await readBody(req);
      const id = `u-${crypto.randomUUID().slice(0, 6)}`;
      const area = Number(b.area || 60);
      const ppm = Number(b.price_per_m2 || 1350);
      const price = Math.round(area * ppm);
      db.prepare(
        "INSERT INTO units (id, code, building, floor, rooms, area, price_per_m2, price, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).run(
        id,
        b.code || `A-${Math.floor(100 + Math.random() * 899)}`,
        b.building || "Блок A",
        Number(b.floor || 2),
        Number(b.rooms || 2),
        area,
        ppm,
        price,
        b.status || "available",
        b.notes || ""
      );
      return sendJson(res, 201, { id, ...getFullState() });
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
      return sendJson(res, 200, getFullState());
    }

    // ---- DEALS / LEADS (CRM PIPELINE + PUBLIC BOOKING) ----
    if (req.method === "POST" && p === "/api/deals") {
      const b = await readBody(req);
      const id = `d-${crypto.randomUUID().slice(0, 8)}`;
      const stage = b.stage || "new";
      const unitId = b.unit_id || null;

      db.prepare(
        "INSERT INTO deals (id, client_name, phone, email, unit_id, stage, budget, manager, source, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).run(
        id,
        b.client_name || "Новый клиент",
        b.phone || "",
        b.email || "",
        unitId,
        stage,
        Number(b.budget || 0),
        b.manager || "Бакыт",
        b.source || "Витрина ЖК",
        b.notes || "",
        new Date().toISOString()
      );

      // Sync unit status automatically on booking / payment
      if (unitId && b.reserve_unit) {
        db.prepare("UPDATE units SET status = 'reserved' WHERE id = ? AND status = 'available'").run(unitId);
      } else if (unitId && stage === "reserved") {
        db.prepare("UPDATE units SET status = 'reserved' WHERE id = ?").run(unitId);
      } else if (unitId && stage === "paid") {
        db.prepare("UPDATE units SET status = 'sold' WHERE id = ?").run(unitId);
      }

      return sendJson(res, 201, { id, ...getFullState() });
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

      // Automatic CRM -> Floorplan Unit status sync
      if (nextUnitId) {
        if (nextStage === "reserved" || nextStage === "contract") {
          db.prepare("UPDATE units SET status = 'reserved' WHERE id = ?").run(nextUnitId);
        } else if (nextStage === "paid") {
          db.prepare("UPDATE units SET status = 'sold' WHERE id = ?").run(nextUnitId);
        }
      }

      return sendJson(res, 200, getFullState());
    }

    if (req.method === "DELETE" && p.startsWith("/api/deals/")) {
      const id = p.split("/").pop();
      db.prepare("DELETE FROM deals WHERE id = ?").run(id);
      return sendJson(res, 200, getFullState());
    }

    sendJson(res, 404, { error: "Endpoint not found" });
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: err.message || "Internal server error" });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`PlanFlow CRM API running at http://127.0.0.1:${PORT}`);
});
