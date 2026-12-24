-- PlanFlow CRM PostgreSQL Schema

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'manager' CHECK (role IN ('admin', 'manager', 'broker')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'manager', 'broker'));

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days')
);

ALTER TABLE sessions ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days');

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  delivery_date TEXT NOT NULL DEFAULT 'IV кв. 2026',
  floors_count INTEGER NOT NULL DEFAULT 6,
  accent_color TEXT NOT NULL DEFAULT '#CFA255',
  telegram_bot_token TEXT NOT NULL DEFAULT '',
  telegram_chat_id TEXT NOT NULL DEFAULT '',
  site_content JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE projects ADD COLUMN IF NOT EXISTS telegram_bot_token TEXT NOT NULL DEFAULT '';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS telegram_chat_id TEXT NOT NULL DEFAULT '';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS site_content JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS artboards (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'floor' CHECK (kind IN ('masterplan', 'floor', 'unit')),
  floor_number INTEGER NOT NULL DEFAULT 0,
  image_url TEXT NOT NULL,
  width INTEGER NOT NULL DEFAULT 1000,
  height INTEGER NOT NULL DEFAULT 562,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS units (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  building TEXT NOT NULL DEFAULT 'Подъезд 1',
  floor INTEGER NOT NULL DEFAULT 2,
  rooms INTEGER NOT NULL DEFAULT 2,
  area DOUBLE PRECISION NOT NULL DEFAULT 60,
  price_per_m2 DOUBLE PRECISION NOT NULL DEFAULT 1350,
  price DOUBLE PRECISION NOT NULL DEFAULT 81000,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'sold')),
  reserved_until TIMESTAMPTZ,
  orientation TEXT NOT NULL DEFAULT 'Юг',
  view_label TEXT NOT NULL DEFAULT 'Вид на горы Ала-Тоо · Солнце 10:00–17:00',
  notes TEXT NOT NULL DEFAULT ''
);

ALTER TABLE units ADD COLUMN IF NOT EXISTS reserved_until TIMESTAMPTZ;
ALTER TABLE units ADD COLUMN IF NOT EXISTS orientation TEXT NOT NULL DEFAULT 'Юг';
ALTER TABLE units ADD COLUMN IF NOT EXISTS view_label TEXT NOT NULL DEFAULT 'Вид на горы Ала-Тоо · Солнце 10:00–17:00';

CREATE TABLE IF NOT EXISTS shapes (
  id TEXT PRIMARY KEY,
  artboard_id TEXT NOT NULL REFERENCES artboards(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'polygon' CHECK (type IN ('polygon', 'rect', 'pin')),
  label TEXT NOT NULL DEFAULT 'Область',
  points JSONB NOT NULL DEFAULT '[]'::jsonb,
  unit_id TEXT REFERENCES units(id) ON DELETE SET NULL,
  target_artboard_id TEXT REFERENCES artboards(id) ON DELETE SET NULL,
  color TEXT NOT NULL DEFAULT '#1E7E5A',
  tooltip_title TEXT NOT NULL DEFAULT '',
  tooltip_body TEXT NOT NULL DEFAULT '',
  visible BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS deals (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  client_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  unit_id TEXT REFERENCES units(id) ON DELETE SET NULL,
  stage TEXT NOT NULL DEFAULT 'new' CHECK (stage IN ('new', 'viewing', 'reserved', 'contract', 'paid')),
  budget DOUBLE PRECISION NOT NULL DEFAULT 0,
  manager TEXT NOT NULL DEFAULT 'Алина',
  source TEXT NOT NULL DEFAULT 'Виджет на сайте',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_artboards_project ON artboards(project_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_units_project_floor ON units(project_id, floor, code);
CREATE INDEX IF NOT EXISTS idx_units_reserved_until ON units(reserved_until) WHERE status = 'reserved';
CREATE INDEX IF NOT EXISTS idx_shapes_artboard ON shapes(artboard_id);
CREATE INDEX IF NOT EXISTS idx_deals_project_stage ON deals(project_id, stage, created_at DESC);
