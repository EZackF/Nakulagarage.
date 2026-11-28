export interface SparepartCategory {
  id: string;
  icon: string;
  label: string;
  en: string;
}

export const SPAREPART_CATEGORIES: SparepartCategory[] = [
  { id: 'engine', icon: '🔧', label: 'Sistem Mesin', en: 'Engine System' },
  { id: 'electrical', icon: '⚡', label: 'Kelistrikan & Pengapian', en: 'Electrical & Ignition' },
  { id: 'cooling', icon: '❄️', label: 'Sistem Pendingin', en: 'Cooling System' },
  { id: 'fuel', icon: '⛽', label: 'Bahan Bakar & Asupan Udara', en: 'Fuel & Intake System' },
  { id: 'transmission', icon: '⚙️', label: 'Transmisi & Kopling', en: 'Transmission & Drivetrain' },
  { id: 'suspension', icon: '🏎️', label: 'Suspensi & Kemudi', en: 'Suspension & Steering' },
  { id: 'brakes', icon: '🛑', label: 'Kaki-Kaki & Rem', en: 'Braking System' },
  { id: 'exterior', icon: '💡', label: 'Eksterior', en: 'Exterior' },
  { id: 'interior', icon: '🪑', label: 'Interior', en: 'Interior & Cabin' },
  { id: 'exhaust', icon: '💨', label: 'Knalpot & Gas Buang', en: 'Exhaust System' },
  { id: 'ac', icon: '🧊', label: 'Sistem AC & Kenyamanan', en: 'Air Conditioning' },
  { id: 'accessories', icon: '🏎️', label: 'Aksesoris', en: 'Accessories' },
  { id: 'fluids', icon: '🧴', label: 'Cairan & Pelumas', en: 'Fluids & Maintenance' },
];
