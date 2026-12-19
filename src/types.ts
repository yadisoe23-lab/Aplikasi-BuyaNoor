import type { Timestamp } from 'firebase/firestore';

export type ProductCategory = 'Cookies' | 'Puding' | 'Hampers';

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

export interface HppProductionRow {
  name: string;
  rateOrCost: number;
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

export type OrderStatus = 'pending' | 'processing' | 'ready' | 'completed' | 'cancelled';
export type DeliveryType = 'pickup' | 'delivery';
export type PaymentMethod = 'qris' | 'tunai' | 'transfer' | 'cod';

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
  deliveryType: DeliveryType;
  address: string;
  note: string;
  items: OrderItem[];
  total: number;
  paymentMethod: 'qris' | 'transfer' | 'cod';
  status: OrderStatus;
  stockDeducted: boolean;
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
  paymentMethod: PaymentMethod;
  createdAt?: Timestamp | null;
}

export type NotificationType =
  | 'online_order'
  | 'product_low'
  | 'product_out'
  | 'bmhp_low'
  | 'bmhp_out';

export type NotificationTargetTab =
  | 'orders'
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
  updatedAt?: Timestamp | null;
}

export interface PrivateSettings {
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
  items: OrderItem[];
  total: number;
  paymentMethod: PaymentMethod;
  statusLabel: string;
  source?: 'pos' | 'online';
}
