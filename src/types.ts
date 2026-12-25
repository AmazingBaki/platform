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

export type FacadeStyle3D = "travertine" | "graphite" | "minimal_white" | "brick";

export interface Scene3DConfig {
  facade_style: FacadeStyle3D;
  building_width: number;
  building_depth: number;
  floor_height: number;
  block_spacing: number;
  rotation_deg: number;
  show_trees: boolean;
  glb_url?: string;
}

export const DEFAULT_SCENE_3D: Scene3DConfig = {
  facade_style: "travertine",
  building_width: 10.6,
  building_depth: 6.8,
  floor_height: 1.65,
  block_spacing: 14.2,
  rotation_deg: 0,
  show_trees: true,
  glb_url: "",
};

export interface SiteContent {
  hero_title: string;
  hero_lead: string;
  ceiling_height: string;
  selector_title: string;
  selector_desc: string;
  catalog_title: string;
  calc_title: string;
  calc_desc: string;
  arch_title: string;
  arch_desc: string;
  arch_stat1_val: string;
  arch_stat1_lbl: string;
  arch_stat2_val: string;
  arch_stat2_lbl: string;
  arch_stat3_val: string;
  arch_stat3_lbl: string;
  office_phone: string;
  office_hours: string;
  office_desc: string;
  kgs_rate: number;
  rate_whitebox: number;
  rate_turnkey: number;
  rate_premium: number;
  price_parking: number;
  price_storage: number;
  price_smarthome: number;
  price_legal: number;
  full_pay_discount_pct: number;
  mortgage_rate_pct: number;
  scene3d?: Partial<Scene3DConfig>;
}

export const DEFAULT_SITE_CONTENT: SiteContent = {
  hero_title: "Клубный дом из натурального травертина",
  hero_lead: "Шесть этажей тишины, панорамное остекление и закрытый двор-парк. Актуальные планировки и статусы квартир напрямую из отдела продаж.",
  ceiling_height: "3.10 м",
  selector_title: "Выберите этаж и квартиру на плане",
  selector_desc: "Нажмите на нужный этаж фасада или воспользуйтесь фильтром — статусы обновляются в реальном времени.",
  catalog_title: "Актуальные предложения",
  calc_title: "Рассчитайте полную смету покупки и ремонта",
  calc_desc: "Выберите квартиру, пакет отделки, паркинг и схему оплаты — получите постатейную смету в USD или сомах с выгрузкой в PDF.",
  arch_title: "Дом, который красиво стареет",
  arch_desc: "Натуральный травертин, панорамный алюминиевый профиль и светлые пропорции комнат — каждая деталь рассчитана на десятилетия.",
  arch_stat1_val: "100%",
  arch_stat1_lbl: "Натуральный травертин и бронза",
  arch_stat2_val: "3.10 м",
  arch_stat2_lbl: "Высота потолков и панорамный свет",
  arch_stat3_val: "0",
  arch_stat3_lbl: "Машин во внутреннем дворе-парке",
  office_phone: "+996 555 000 120",
  office_hours: "Ежедневно с 09:00 до 19:00",
  office_desc: "Офис продаж открыт ежедневно. Покажем макет дома, проведём по этажам и рассчитаем персональные условия.",
  kgs_rate: 87.5,
  rate_whitebox: 140,
  rate_turnkey: 380,
  rate_premium: 590,
  price_parking: 12000,
  price_storage: 3200,
  price_smarthome: 2400,
  price_legal: 450,
  full_pay_discount_pct: 5,
  mortgage_rate_pct: 14,
};

export function getSiteContent(project?: Project | null): SiteContent {
  return { ...DEFAULT_SITE_CONTENT, ...(project?.site_content || {}) };
}

export function getScene3DConfig(project?: Project | null): Scene3DConfig {
  return { ...DEFAULT_SCENE_3D, ...(project?.site_content?.scene3d || {}) };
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
  site_content?: Partial<SiteContent>;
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
  facade_url?: string;
  free_count: number;
  total_units: number;
  min_price: number;
}

export const STATUS_META: Record<UnitStatus, { label: string; color: string; bg: string }> = {
  available: { label: "Свободно", color: "#22C55E", bg: "rgba(34, 197, 94, 0.14)" },
  reserved: { label: "Бронь", color: "#D4A853", bg: "rgba(212, 168, 83, 0.16)" },
  sold: { label: "Продано", color: "#64748B", bg: "rgba(100, 116, 139, 0.16)" },
};

export const DEAL_STAGES: { key: DealStage; label: string; color: string }[] = [
  { key: "new", label: "Новый лид", color: "#9CA3AF" },
  { key: "viewing", label: "Показ", color: "#E5E7EB" },
  { key: "reserved", label: "Бронь", color: "#D4A853" },
  { key: "contract", label: "Договор", color: "#CBD5E1" },
  { key: "paid", label: "Оплачено", color: "#22C55E" },
];

export function formatMoney(n: number): string {
  return "$" + Math.round(n).toLocaleString("ru-RU");
}
