export type CourierCode = 'jne' | 'jnt' | 'sicepat' | 'lion' | 'pos' | 'tiki';
export type CourierLabel = 'JNE' | 'J&T' | 'SiCepat' | 'Lion Parcel' | 'POS Indonesia' | 'TIKI';

export const DEFAULT_MULTI_COURIER = 'jne:jnt:sicepat:lion:pos';

export const COURIER_LABELS: Record<CourierCode, CourierLabel> = {
  jne: 'JNE',
  jnt: 'J&T',
  sicepat: 'SiCepat',
  lion: 'Lion Parcel',
  pos: 'POS Indonesia',
  tiki: 'TIKI',
};

const COURIER_ALIASES: Record<string, CourierCode> = {
  jne: 'jne',
  jnt: 'jnt',
  'j&t': 'jnt',
  sicepat: 'sicepat',
  lion: 'lion',
  'lion parcel': 'lion',
  pos: 'pos',
  'pos indonesia': 'pos',
  tiki: 'tiki',
};

export interface ShippingOption {
  courierCode: CourierCode;
  courier: CourierLabel;
  service: string;
  description: string;
  cost: number;
  etd: string;
  isCargo: boolean;
}

export function resolveCourierCode(input: unknown): CourierCode | null {
  if (typeof input !== 'string') return null;
  return COURIER_ALIASES[input.trim().toLowerCase()] ?? null;
}

export function resolveCourierQuery(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return null;
  if (trimmed === 'all') return DEFAULT_MULTI_COURIER;
  const parts = trimmed.split(':').map(p => p.trim()).filter(Boolean);
  if (parts.length === 0 || parts.length > 6) return null;
  const resolved: CourierCode[] = [];
  for (const part of parts) {
    const code = COURIER_ALIASES[part];
    if (!code) return null;
    if (!resolved.includes(code)) resolved.push(code);
  }
  return resolved.join(':');
}

export function isMotorcycleFreightService(service: string): boolean {
  return /^JTR[<>]/i.test(service.trim());
}

export function isCargoService(service: string, description: string): boolean {
  return /\b(jtr|kargo|cargo|bigpack|gokil|trucking)\b/i.test(`${service} ${description}`);
}

export function cleanServiceDescription(service: string, description: string, isCargo: boolean): string {
  const desc = description.trim();
  if (!desc || desc.length <= 3 || /^\d+$/.test(desc) || desc.toLowerCase() === service.trim().toLowerCase()) {
    return isCargo ? 'Layanan Kargo' : 'Layanan Reguler';
  }
  return desc;
}

export function formatShippingEtd(raw: unknown): string {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text || text === '-') return '-';
  const normalized = text
    .replace(/\s*(days?|hari)\s*$/i, '')
    .replace(/\s*-\s*/g, '–')
    .trim();
  if (!normalized) return '-';
  return `${normalized} hari`;
}

export function normalizeShippingCosts(rawList: unknown, fallbackCode?: CourierCode): ShippingOption[] {
  if (!Array.isArray(rawList)) return [];
  const byKey = new Map<string, ShippingOption>();
  for (const entry of rawList) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const service = typeof item.service === 'string' ? item.service.trim() : '';
    const cost = Math.round(Number(item.cost));
    if (!service || !Number.isFinite(cost) || cost <= 0) continue;
    if (isMotorcycleFreightService(service)) continue;
    const courierCode = resolveCourierCode(item.code) ?? fallbackCode;
    if (!courierCode) continue;
    const rawDesc = typeof item.description === 'string' ? item.description : '';
    const isCargo = isCargoService(service, rawDesc);
    const option: ShippingOption = {
      courierCode,
      courier: COURIER_LABELS[courierCode],
      service,
      description: cleanServiceDescription(service, rawDesc, isCargo),
      cost,
      etd: formatShippingEtd(item.etd),
      isCargo,
    };
    const key = `${courierCode}:${service.toLowerCase()}`;
    const existing = byKey.get(key);
    if (!existing || option.cost < existing.cost) byKey.set(key, option);
  }
  return [...byKey.values()].sort((a, b) =>
    a.cost - b.cost || a.courierCode.localeCompare(b.courierCode) || a.service.localeCompare(b.service)
  );
}
