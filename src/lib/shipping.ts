import type { PublicStoreConfig, ShippingZone } from '../types';

export const DEFAULT_STORE_CENTER = { lat: -6.2088, lng: 106.8456 };

export const DEFAULT_SHIPPING_ZONES: ShippingZone[] = [
  { id: 'zona_dekat', name: 'Area Dekat (0 – 3 km)', fee: 8000 },
  { id: 'zona_sedang', name: 'Area Kota (3 – 7 km)', fee: 15000 },
  { id: 'zona_jauh', name: 'Area Luar Kota (7 – 15 km)', fee: 25000 },
];

/** Normalisasi email menjadi ID dokumen aman untuk koleksi /teamMembers/{emailKey} */
export function emailToKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

/** Hitung jarak garis lurus Haversine (km) sebagai cadangan jika layanan rute sementara gagal */
export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/** Estimasi jarak jalan cadangan (faktor kelokan jalan rata-rata 1.3x) */
export function estimateRoadKmFallback(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const straight = haversineKm(lat1, lng1, lat2, lng2);
  return Math.round(straight * 1.3 * 10) / 10;
}

/** Hitung estimasi ongkos kirim dari jarak (km) menggunakan konfigurasi toko, dibulatkan ke Rp 1.000 terdekat */
export function calculateShippingFeeFromDistance(
  distanceKm: number,
  config: Pick<
    PublicStoreConfig,
    'shippingBaseFee' | 'shippingBaseKm' | 'shippingPerKm'
  >
): number {
  const baseFee = Math.max(0, Number(config.shippingBaseFee ?? 8000));
  const baseKm = Math.max(0, Number(config.shippingBaseKm ?? 2));
  const perKm = Math.max(0, Number(config.shippingPerKm ?? 3000));
  const dist = Math.max(0, Number(distanceKm) || 0);

  if (dist <= baseKm) {
    return Math.ceil(baseFee / 1000) * 1000;
  }
  const extraKm = dist - baseKm;
  const raw = baseFee + extraKm * perKm;
  return Math.ceil(raw / 1000) * 1000;
}

export function buildGoogleMapsPinUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}
