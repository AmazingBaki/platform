export type UserRole = "admin" | "manager" | "broker";
export type UnitStatus = "available" | "reserved" | "sold";
export type DealStage = "new" | "viewing" | "reserved" | "contract" | "paid";
export type ShapeType = "polygon" | "rect" | "pin";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  created_at?: string;
}

export interface Project {
  id: string;
  slug: string;
  name: string;
  address: string;
  delivery_date: string;
  floors_count: number;
  accent_color: string;
  telegram_bot_token?: string;
  telegram_chat_id?: string;
  created_at: string;
}

export interface Artboard {
  id: string;
  project_id: string;
  name: string;
  kind: "masterplan" | "floor";
  floor_number: number;
  image_url: string;
  width: number;
  height: number;
  sort_order: number;
}

export interface Unit {
  id: string;
  project_id: string;
  code: string;
  building: string;
  floor: number;
  rooms: number;
  area: number;
  price_per_m2: number;
  price: number;
  status: UnitStatus;
  reserved_until?: string | null;
  orientation?: string;
  view_label?: string;
  notes: string;
}

export interface MapShape {
  id: string;
  artboard_id: string;
  type: ShapeType;
  label: string;
  points: [number, number][];
  unit_id: string | null;
  target_artboard_id: string | null;
  color: string;
  tooltip_title: string;
  tooltip_body: string;
  visible: boolean;
}

export interface Deal {
  id: string;
  project_id: string;
  client_name: string;
  phone: string;
  email: string;
  unit_id: string | null;
  stage: DealStage;
  budget: number;
  manager: string;
  source: string;
  notes: string;
  created_at: string;
}

export interface AppState {
  user: AuthUser;
  projects: Project[];
  artboards: Artboard[];
  units: Unit[];
  shapes: MapShape[];
  deals: Deal[];
  users: AuthUser[];
}

export interface PublicProjectState {
  project: Project;
  artboards: Artboard[];
  units: Unit[];
  shapes: MapShape[];
}

export interface PublicProjectSummary {
  id: string;
  slug: string;
  name: string;
  address: string;
  delivery_date: string;
  floors_count: number;
  accent_color: string;
  free_count: number;
  total_units: number;
  min_price: number;
}

export const STATUS_META: Record<UnitStatus, { label: string; color: string; bg: string }> = {
  available: { label: "Свободно", color: "#1E7E5A", bg: "rgba(30,126,90,0.14)" },
  reserved: { label: "Бронь", color: "#C48824", bg: "rgba(207,162,85,0.18)" },
  sold: { label: "Продано", color: "#94A3B8", bg: "rgba(148,163,184,0.18)" },
};

export const DEAL_STAGES: { key: DealStage; label: string; color: string }[] = [
  { key: "new", label: "Новый лид", color: "#3B82F6" },
  { key: "viewing", label: "Показ", color: "#8B5CF6" },
  { key: "reserved", label: "Бронь", color: "#CFA255" },
  { key: "contract", label: "Договор", color: "#0EA5E9" },
  { key: "paid", label: "Оплачено", color: "#1E7E5A" },
];

export function formatMoney(n: number): string {
  return "$" + Math.round(n).toLocaleString("ru-RU");
}
