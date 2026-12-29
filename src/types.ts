import type { Timestamp } from 'firebase/firestore';

export type ProductCategory = string;

export const DEFAULT_CATEGORIES: string[] = ['Cookies', 'Puding', 'Hampers'];

export const DEFAULT_STORE_ADDRESS =
  '3JQW+9JM, Jl. Babakan Hantap No.125, RT.04/RW.08, Babakan Surabaya, Kec. Kiaracondong, Kota Bandung, Jawa Barat 40281';

export type UserRole = 'admin' | 'admin_kasir' | 'kasir';

export interface TeamMember {
  id: string; // normalized emailKey
  name: string;
  email: string;
  role: 'admin_kasir' | 'kasir';
  isActive: boolean;
  updatedAt?: Timestamp | null;
}

export interface ShippingZone {
  id: string;
  name: string;
  fee: number;
}

export interface PublicProduct {
  id: string;
  name: string;
  category: ProductCategory;
  price: number;
  stock: number;
  sold: number;
  lowStockThreshold: number;
  isPublished: boolean;
  description: string;
  imageUrl: string;
  updatedAt?: Timestamp | null;
}

export interface ProductCost {
  id: string;
  productId: string;
  hpp: number;
  targetMargin: number;
  lastBatchYield: number;
  updatedAt?: Timestamp | null;
}

export type BmhpType = 'bahan' | 'kemasan';

export interface BmhpItem {
  id: string;
  name: string;
  type: BmhpType;
  unit: string;
  stock: number;
  minStock: number;
  unitCost: number;
  supplier: string;
  updatedAt?: Timestamp | null;
}

export type BmhpReason = 'restock' | 'produksi' | 'koreksi';

export interface BmhpMovement {
  id: string;
  bmhpId: string;
  bmhpName: string;
  delta: number;
  unit: string;
  reason: BmhpReason;
  note: string;
  createdAt?: Timestamp | null;
}

export interface HppIngredientRow {
  name: string;
  qty: string;
  qtyAmount?: number;
  cost: number;
  bmhpId?: string;
}

export type HppProductionCostType = 'hourly' | 'fixed';

export const DEFAULT_PRODUCTION_STAGES: string[] = [
  'Persiapan & Adonan',
  'Memasak / Memanggang',
  'Pendinginan & Finishing',
  'Tenaga Kerja',
  'Lainnya',
];

export interface HppProductionRow {
  name: string;
  rateOrCost: number;
  stage?: string;
  costType?: HppProductionCostType;
  minutes?: number;
}

export interface HppDraft {
  id: string;
  name: string;
  category: ProductCategory;
  yieldQty: number;
  marginPercent: number;
  prodMinutes: number;
  isTimerMode: boolean;
  ingredients: HppIngredientRow[];
  packing: HppIngredientRow[];
  production: HppProductionRow[];
  updatedAt?: Timestamp | null;
}

export type HppRecipeStatus = 'rencana' | 'dibuat';

export interface HppRecipe {
  id: string;
  name: string;
  category: ProductCategory;
  status: HppRecipeStatus;
  linkedProductId?: string;
  yieldQty: number;
  marginPercent: number;
  prodMinutes: number;
  isTimerMode: boolean;
  ingredients: HppIngredientRow[];
  packing: HppIngredientRow[];
  production: HppProductionRow[];
  instructions: string[];
  prepNotes: string;
  subIngredients: number;
  subPacking: number;
  subProduction: number;
  totalBatch: number;
  hppUnit: number;
  recommendedPrice: number;
  createdByName?: string;
  createdByEmail?: string;
  updatedByName?: string;
  updatedByEmail?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type OrderStatus = 'pending' | 'processing' | 'ready' | 'completed' | 'cancelled';
export type DeliveryType = 'pickup' | 'buyer_courier' | 'seller_delivery';
export type LegacyDeliveryType = DeliveryType | 'delivery';
export type OnlinePaymentMethod = 'qris' | 'transfer' | 'cash_pickup';
export type PaymentMethod = 'qris' | 'tunai' | 'transfer' | 'cash_pickup' | 'cod';

export interface OrderItem {
  productId: string;
  name: string;
  category?: ProductCategory;
  price: number;
  qty: number;
}

export interface OnlineOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  deliveryType: LegacyDeliveryType;
  address: string;
  note: string;
  items: OrderItem[];
  subtotal?: number;
  shippingFee?: number;
  shippingZone?: string;
  shippingConfirmed?: boolean;
  deliveryLat?: number;
  deliveryLng?: number;
  distanceKm?: number;
  total: number;
  paymentMethod: OnlinePaymentMethod | 'cod';
  status: OrderStatus;
  stockDeducted: boolean;
  updatedByName?: string;
  updatedByEmail?: string;
  completedByName?: string;
  completedByEmail?: string;
  completedByRole?: UserRole;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TransactionRecord {
  id: string;
  orderNumber: string;
  source: 'pos' | 'online';
  customerName: string;
  items: OrderItem[];
  total: number;
  estimatedProfit: number;
  profitPending?: boolean;
  paymentMethod: PaymentMethod;
  staffName?: string;
  staffEmail?: string;
  staffRole?: UserRole;
  createdAt?: Timestamp | null;
}

export type NotificationType =
  | 'online_order'
  | 'pos_sale'
  | 'product_low'
  | 'product_out'
  | 'bmhp_low'
  | 'bmhp_out';

export type NotificationTargetTab =
  | 'orders'
  | 'pos'
  | 'stock-products'
  | 'stock-bmhp'
  | 'dashboard';

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  targetTab: NotificationTargetTab;
  targetId: string;
  isRead: boolean;
  readBy?: string[];
  createdAt?: Timestamp | null;
}

export interface PublicStoreConfig {
  storeName: string;
  whatsappNumber: string;
  instagramHandle: string;
  promoText: string;
  deliveryNote: string;
  isStoreOpen: boolean;
  qrisImageUrl?: string;
  qrisPayload?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountHolder?: string;
  storeLat?: number;
  storeLng?: number;
  storeAddressLabel?: string;
  shippingBaseFee?: number;
  shippingBaseKm?: number;
  shippingPerKm?: number;
  shippingMaxKm?: number;
  shippingZones?: ShippingZone[];
  categories?: string[];
  storeLogoUrl?: string;
  storeImageUrl?: string;
  footerText?: string;
  showFooterInstagram?: boolean;
  showFooterContact?: boolean;
  updatedAt?: Timestamp | null;
}

export interface PrivateSettings {
  ownerName?: string;
  defaultLowStock: number;
  soundEnabled: boolean;
  seededDemo: boolean;
  sheetsWebhookUrl?: string;
  sheetsAutoSync?: boolean;
  updatedAt?: Timestamp | null;
}

export type AdminTab =
  | 'dashboard'
  | 'hpp'
  | 'stock'
  | 'pos'
  | 'orders'
  | 'ai'
  | 'settings';

export type StockSubTab = 'products' | 'bmhp';

export interface AiGeneratedContent {
  hook: string;
  caption: string;
  cta: string;
  seoKeywords: string[];
  hashtags: string[];
  imagePrompt: string;
  videoPrompt: string;
}

export interface ReceiptData {
  orderNumber: string;
  date: string;
  customerName: string;
  customerPhone?: string;
  items: OrderItem[];
  subtotal?: number;
  shippingFee?: number;
  total: number;
  paymentMethod: PaymentMethod;
  statusLabel: string;
  source?: 'pos' | 'online';
  staffName?: string;
}

export interface StaffSheetsConfig {
  sheetsWebhookUrl: string;
  sheetsAutoSync: boolean;
  updatedAt?: Timestamp | null;
}

export interface PublicOrderTracking {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  deliveryType: LegacyDeliveryType;
  paymentMethod: OnlinePaymentMethod | 'cod';
  items: OrderItem[];
  subtotal?: number;
  shippingFee?: number;
  shippingConfirmed?: boolean;
  total: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}
