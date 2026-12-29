import type { BmhpItem, PublicProduct } from '../types';
import { toDateObj } from './format';

export type MoveDirection = 'first' | 'up' | 'down' | 'last';

export function moveArrayItem<T>(list: T[], idx: number, dir: MoveDirection): T[] {
  const len = list.length;
  if (len <= 1 || idx < 0 || idx >= len) return list;
  let target = idx;
  if (dir === 'first') target = 0;
  else if (dir === 'up') target = idx - 1;
  else if (dir === 'down') target = idx + 1;
  else if (dir === 'last') target = len - 1;
  if (target < 0 || target >= len || target === idx) return list;
  const next = [...list];
  const [item] = next.splice(idx, 1);
  next.splice(target, 0, item);
  return next;
}

export type StockStatusFilter = 'all' | 'in_stock' | 'low' | 'out';

export type ProductSortKey =
  | 'name_asc'
  | 'name_desc'
  | 'price_asc'
  | 'price_desc'
  | 'stock_asc'
  | 'stock_desc'
  | 'sold_desc'
  | 'updated_desc';

export type StorefrontSortKey =
  | 'name_asc'
  | 'name_desc'
  | 'price_asc'
  | 'price_desc'
  | 'sold_desc'
  | 'stock_desc';

export type BmhpSortKey =
  | 'name_asc'
  | 'name_desc'
  | 'stock_asc'
  | 'stock_desc'
  | 'cost_asc'
  | 'cost_desc'
  | 'updated_desc';

export const PRODUCT_SORT_OPTIONS: Array<{ value: ProductSortKey; label: string }> = [
  { value: 'name_asc', label: 'Nama (A–Z)' },
  { value: 'name_desc', label: 'Nama (Z–A)' },
  { value: 'price_asc', label: 'Harga Terendah' },
  { value: 'price_desc', label: 'Harga Tertinggi' },
  { value: 'stock_asc', label: 'Stok Terendah' },
  { value: 'stock_desc', label: 'Stok Tertinggi' },
  { value: 'sold_desc', label: 'Terlaris' },
  { value: 'updated_desc', label: 'Terbaru Diperbarui' },
];

export const POS_SORT_OPTIONS: Array<{ value: ProductSortKey; label: string }> = [
  { value: 'name_asc', label: 'Nama (A–Z)' },
  { value: 'name_desc', label: 'Nama (Z–A)' },
  { value: 'price_asc', label: 'Harga Terendah' },
  { value: 'price_desc', label: 'Harga Tertinggi' },
  { value: 'stock_asc', label: 'Stok Terendah' },
  { value: 'stock_desc', label: 'Stok Tertinggi' },
  { value: 'sold_desc', label: 'Terlaris' },
];

export const STOREFRONT_SORT_OPTIONS: Array<{ value: StorefrontSortKey; label: string }> = [
  { value: 'name_asc', label: 'Nama (A–Z)' },
  { value: 'name_desc', label: 'Nama (Z–A)' },
  { value: 'price_asc', label: 'Harga Terendah' },
  { value: 'price_desc', label: 'Harga Tertinggi' },
  { value: 'sold_desc', label: 'Terlaris' },
  { value: 'stock_desc', label: 'Stok Terbanyak' },
];

export const BMHP_SORT_OPTIONS: Array<{ value: BmhpSortKey; label: string }> = [
  { value: 'name_asc', label: 'Nama (A–Z)' },
  { value: 'name_desc', label: 'Nama (Z–A)' },
  { value: 'stock_asc', label: 'Stok Terendah' },
  { value: 'stock_desc', label: 'Stok Tertinggi' },
  { value: 'cost_asc', label: 'Harga Satuan Terendah' },
  { value: 'cost_desc', label: 'Harga Satuan Tertinggi' },
  { value: 'updated_desc', label: 'Terbaru Diperbarui' },
];

export const SORT_STORAGE_KEYS = {
  stockProducts: 'buyanoor_sort_stock_products',
  stockBmhp: 'buyanoor_sort_stock_bmhp',
  storefront: 'buyanoor_sort_storefront',
  pos: 'buyanoor_sort_pos',
} as const;

export function readStoredSort<T extends string>(
  storageKey: string,
  allowedValues: readonly T[],
  fallback: T
): T {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw && (allowedValues as readonly string[]).includes(raw)) {
      return raw as T;
    }
  } catch {
    // localStorage tidak tersedia / dibatasi
  }
  return fallback;
}

export function writeStoredSort(storageKey: string, value: string): void {
  try {
    window.localStorage.setItem(storageKey, value);
  } catch {
    // localStorage tidak tersedia / dibatasi
  }
}

export function matchesProductStockFilter(
  product: PublicProduct,
  filter: StockStatusFilter
): boolean {
  if (filter === 'all') return true;
  const stock = Number(product.stock) || 0;
  const threshold = Number(product.lowStockThreshold) || 0;
  if (filter === 'out') return stock <= 0;
  if (filter === 'low') return stock > 0 && stock <= threshold;
  return stock > threshold;
}

export function matchesBmhpStockFilter(
  item: BmhpItem,
  filter: StockStatusFilter
): boolean {
  if (filter === 'all') return true;
  const stock = Number(item.stock) || 0;
  const min = Number(item.minStock) || 0;
  if (filter === 'out') return stock <= 0;
  if (filter === 'low') return stock > 0 && stock <= min;
  return stock > min;
}

function compareNameAsc(a: string, b: string): number {
  return a.localeCompare(b, 'id', { sensitivity: 'base' });
}

function timestampMs(ts: unknown): number {
  const d = toDateObj(ts as never);
  return d ? d.getTime() : 0;
}

export function sortProducts(
  list: PublicProduct[],
  sortKey: ProductSortKey | StorefrontSortKey
): PublicProduct[] {
  return [...list].sort((a, b) => {
    let cmp = 0;
    switch (sortKey) {
      case 'name_desc':
        cmp = compareNameAsc(b.name, a.name);
        break;
      case 'price_asc':
        cmp = (Number(a.price) || 0) - (Number(b.price) || 0);
        break;
      case 'price_desc':
        cmp = (Number(b.price) || 0) - (Number(a.price) || 0);
        break;
      case 'stock_asc':
        cmp = (Number(a.stock) || 0) - (Number(b.stock) || 0);
        break;
      case 'stock_desc':
        cmp = (Number(b.stock) || 0) - (Number(a.stock) || 0);
        break;
      case 'sold_desc':
        cmp = (Number(b.sold) || 0) - (Number(a.sold) || 0);
        break;
      case 'updated_desc':
        cmp = timestampMs(b.updatedAt) - timestampMs(a.updatedAt);
        break;
      case 'name_asc':
      default:
        cmp = compareNameAsc(a.name, b.name);
        break;
    }
    return cmp !== 0 ? cmp : compareNameAsc(a.name, b.name);
  });
}

export function sortBmhpItems(list: BmhpItem[], sortKey: BmhpSortKey): BmhpItem[] {
  return [...list].sort((a, b) => {
    let cmp = 0;
    switch (sortKey) {
      case 'name_desc':
        cmp = compareNameAsc(b.name, a.name);
        break;
      case 'stock_asc':
        cmp = (Number(a.stock) || 0) - (Number(b.stock) || 0);
        break;
      case 'stock_desc':
        cmp = (Number(b.stock) || 0) - (Number(a.stock) || 0);
        break;
      case 'cost_asc':
        cmp = (Number(a.unitCost) || 0) - (Number(b.unitCost) || 0);
        break;
      case 'cost_desc':
        cmp = (Number(b.unitCost) || 0) - (Number(a.unitCost) || 0);
        break;
      case 'updated_desc':
        cmp = timestampMs(b.updatedAt) - timestampMs(a.updatedAt);
        break;
      case 'name_asc':
      default:
        cmp = compareNameAsc(a.name, b.name);
        break;
    }
    return cmp !== 0 ? cmp : compareNameAsc(a.name, b.name);
  });
}
