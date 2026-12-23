export type UnitStatus = "available" | "reserved" | "sold";
export type DealStage = "new" | "viewing" | "reserved" | "contract" | "paid";
export type ShapeType = "polygon" | "rect" | "pin";

export interface Artboard {
  id: string;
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
  code: string;
  building: string;
  floor: number;
  rooms: number;
  area: number;
  price_per_m2: number;
  price: number;
  status: UnitStatus;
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
  artboards: Artboard[];
  units: Unit[];
  shapes: MapShape[];
  deals: Deal[];
}

export const STATUS_META: Record<UnitStatus, { label: string; color: string; bg: string }> = {
  available: { label: "Свободно", color: "#22C55E", bg: "rgba(34,197,94,0.22)" },
  reserved: { label: "Бронь", color: "#F59E0B", bg: "rgba(245,158,11,0.24)" },
  sold: { label: "Продано", color: "#EF4444", bg: "rgba(239,68,68,0.20)" },
};

export const DEAL_STAGES: { key: DealStage; label: string; color: string }[] = [
  { key: "new", label: "Новый лид", color: "#60A5FA" },
  { key: "viewing", label: "Показ", color: "#A78BFA" },
  { key: "reserved", label: "Бронь", color: "#F59E0B" },
  { key: "contract", label: "Договор", color: "#38BDF8" },
  { key: "paid", label: "Оплачено", color: "#22C55E" },
];

export function formatMoney(n: number): string {
  return "$" + Math.round(n).toLocaleString("ru-RU");
}
