import { useCallback, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  LayoutDashboard,
  Calculator,
  Boxes,
  ShoppingBag,
  Sparkles,
  Settings,
  LogOut,
  Store,
  CreditCard,
  Cookie,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  OWNER_EMAIL,
  testConnection,
} from './lib/firebase';
import { seedInitialStoreData } from './lib/seed';
import { formatRp, playSoftChime, slugId } from './lib/format';
import { BAKERY_ASSETS, getDefaultImageByCategory } from './data/assets';
import type {
  AdminTab,
  BmhpItem,
  BmhpMovement,
  BmhpReason,
  BmhpType,
  DeliveryType,
  HppDraft,
  HppIngredientRow,
  NotificationItem,
  NotificationTargetTab,
  OnlineOrder,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PrivateSettings,
  ProductCategory,
  ProductCost,
  PublicProduct,
  PublicStoreConfig,
  ReceiptData,
  StockSubTab,
  TransactionRecord,
} from './types';
import { useToast } from './components/ToastProvider';
import { NotificationBell } from './components/NotificationBell';
import { ReceiptModal } from './components/ReceiptModal';
import { DashboardView } from './views/DashboardView';
import { HppCalculatorView } from './views/HppCalculatorView';
import { InventoryView } from './views/InventoryView';
import { PosView } from './views/PosView';
import { OnlineOrdersView } from './views/OnlineOrdersView';
import { AiFlyerView } from './views/AiFlyerView';
import { SettingsView } from './views/SettingsView';
import { StorefrontView } from './views/StorefrontView';

const DEFAULT_PUBLIC_CONFIG: PublicStoreConfig = {
  storeName: 'BuyaNoor',
  whatsappNumber: '6281234567890',
  instagramHandle: '@buyanoor',
  promoText: 'Fresh from oven setiap hari · Ready Stock & Open PO',
  deliveryNote: 'Ambil di toko atau kirim instan/kurir lokal area kota.',
  isStoreOpen: true,
  qrisImageUrl: '',
};

const DEFAULT_PRIVATE_SETTINGS: PrivateSettings = {
  defaultLowStock: 5,
  soundEnabled: true,
  seededDemo: false,
  sheetsWebhookUrl: '',
  sheetsAutoSync: false,
};

export default function App() {
  const { showToast } = useToast();

  // Mode Katalog Online Publik (?store=1)
  const [viewMode, setViewMode] = useState<'admin' | 'storefront'>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('store') === '1' ? 'storefront' : 'admin';
  });

  // Auth state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isOwnerUser, setIsOwnerUser] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  // Navigation
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [stockSubTab, setStockSubTab] = useState<StockSubTab>('products');
  const [flyerSeed, setFlyerSeed] = useState<{
    name: string;
    category: ProductCategory;
    price: number;
  } | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<ReceiptData | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Public storefront state
  const [publicConfig, setPublicConfig] = useState<PublicStoreConfig>(DEFAULT_PUBLIC_CONFIG);
  const [publicProducts, setPublicProducts] = useState<PublicProduct[]>([]);
  const [publicLoading, setPublicLoading] = useState(true);

  // Owner state
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [costs, setCosts] = useState<Record<string, ProductCost>>({});
  const [bmhpItems, setBmhpItems] = useState<BmhpItem[]>([]);
  const [bmhpMovements, setBmhpMovements] = useState<BmhpMovement[]>([]);
  const [orders, setOrders] = useState<OnlineOrder[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [hppDraft, setHppDraft] = useState<HppDraft | null>(null);
  const [privateSettings, setPrivateSettings] = useState<PrivateSettings>(DEFAULT_PRIVATE_SETTINGS);

  const initialOrdersLoadedRef = useRef(false);
  const knownPendingIdsRef = useRef<Set<string>>(new Set());

  // Startup connection check & Auth listener
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (!u || !u.emailVerified) {
        setIsOwnerUser(false);
        setAuthReady(true);
        return;
      }
      if (u.email === OWNER_EMAIL) {
        setIsOwnerUser(true);
        setAuthReady(true);
        return;
      }
      try {
        const adminDoc = await getDoc(doc(db, 'admins', u.uid));
        setIsOwnerUser(adminDoc.exists());
      } catch {
        setIsOwnerUser(false);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // Public store config (always readable)
  useEffect(() => {
    const unsubConfig = onSnapshot(
      doc(db, 'publicStoreConfig', 'default'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as Partial<PublicStoreConfig>;
          setPublicConfig({
            storeName: d.storeName || DEFAULT_PUBLIC_CONFIG.storeName,
            whatsappNumber: d.whatsappNumber || DEFAULT_PUBLIC_CONFIG.whatsappNumber,
            instagramHandle: d.instagramHandle || '',
            promoText: d.promoText || DEFAULT_PUBLIC_CONFIG.promoText,
            deliveryNote: d.deliveryNote || DEFAULT_PUBLIC_CONFIG.deliveryNote,
            isStoreOpen: d.isStoreOpen ?? true,
            qrisImageUrl: d.qrisImageUrl || '',
            updatedAt: d.updatedAt ?? null,
          });
        }
      },
      () => {
        // Gunakan konfigurasi default bila dokumen belum dibuat
      }
    );
    return unsubConfig;
  }, []);

  // Sync browser tab title with store name
  useEffect(() => {
    document.title = `${publicConfig.storeName} — Cookies & Puding Homemade`;
  }, [publicConfig.storeName]);

  // Public published products listener (for storefront)
  useEffect(() => {
    const qPub = query(
      collection(db, 'publicProducts'),
      where('isPublished', '==', true),
      limit(50)
    );
    const unsub = onSnapshot(
      qPub,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PublicProduct, 'id'>),
        }));
        setPublicProducts(list);
        setPublicLoading(false);
      },
      (err) => {
        console.error('Public products snapshot error:', err);
        setPublicLoading(false);
      }
    );
    return unsub;
  }, []);

  // Owner real-time listeners (strictly gated on authReady && isOwnerUser)
  useEffect(() => {
    if (!authReady || !isOwnerUser) return;

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'publicProducts'), limit(60)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PublicProduct, 'id'>),
          }));
          setProducts(list.sort((a, b) => a.name.localeCompare(b.name)));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'publicProducts')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'productCosts'), limit(60)),
        (snap) => {
          const map: Record<string, ProductCost> = {};
          snap.docs.forEach((d) => {
            map[d.id] = { id: d.id, ...(d.data() as Omit<ProductCost, 'id'>) };
          });
          setCosts(map);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'productCosts')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'bmhpItems'), limit(100)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<BmhpItem, 'id'>),
          }));
          setBmhpItems(list.sort((a, b) => a.name.localeCompare(b.name)));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'bmhpItems')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'bmhpMovements'), orderBy('createdAt', 'desc'), limit(30)),
        (snap) => {
          setBmhpMovements(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<BmhpMovement, 'id'>),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'bmhpMovements')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(50)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OnlineOrder, 'id'>),
          }));
          setOrders(list);

          const pendingIds = new Set(list.filter((o) => o.status === 'pending').map((o) => o.id));
          if (initialOrdersLoadedRef.current) {
            for (const o of list) {
              if (o.status === 'pending' && !knownPendingIdsRef.current.has(o.id)) {
                showToast(`Pesanan online baru #${o.orderNumber} dari ${o.customerName}!`, 'info');
                if (privateSettings.soundEnabled) playSoftChime();
                break;
              }
            }
          }
          knownPendingIdsRef.current = pendingIds;
          initialOrdersLoadedRef.current = true;
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'transactions'), orderBy('createdAt', 'desc'), limit(100)),
        (snap) => {
          setTransactions(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<TransactionRecord, 'id'>),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(50)),
        (snap) => {
          setNotifications(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<NotificationItem, 'id'>),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'hppDrafts', 'active'),
        (snap) => {
          if (snap.exists()) {
            setHppDraft({ id: snap.id, ...(snap.data() as Omit<HppDraft, 'id'>) });
          }
        },
        () => {
          // Belum ada draf tersimpan
        }
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'privateSettings', 'default'),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data() as Partial<PrivateSettings>;
            setPrivateSettings({
              defaultLowStock: d.defaultLowStock ?? 5,
              soundEnabled: d.soundEnabled ?? true,
              seededDemo: d.seededDemo ?? false,
              sheetsWebhookUrl: d.sheetsWebhookUrl || '',
              sheetsAutoSync: d.sheetsAutoSync ?? false,
              updatedAt: d.updatedAt ?? null,
            });
          }
        },
        () => {
          // Belum ada pengaturan privat tersimpan
        }
      )
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, isOwnerUser, privateSettings.soundEnabled, showToast]);

  const switchMode = (mode: 'admin' | 'storefront') => {
    setViewMode(mode);
    const url = new URL(window.location.href);
    if (mode === 'storefront') {
      url.searchParams.set('store', '1');
    } else {
      url.searchParams.delete('store');
    }
    window.history.replaceState({}, '', url.toString());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      showToast(msg, 'error');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    showToast('Anda telah keluar dari panel pemilik.', 'info');
  };

  const pushStockNotification = useCallback(
    async (payload: {
      type: NotificationItem['type'];
      title: string;
      message: string;
      targetTab: NotificationTargetTab;
      targetId: string;
    }) => {
      const notifId = slugId('alert');
      try {
        await setDoc(doc(db, 'notifications', notifId), {
          ...payload,
          isRead: false,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('Gagal membuat notifikasi stok:', err);
      }
    },
    []
  );

  // Handlers: Seed Demo
  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      await seedInitialStoreData();
      showToast('Data contoh berhasil dimuat ke cloud!');
    } catch {
      showToast('Gagal memuat data contoh.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  // Handlers: Notifications
  const handleMarkNotifRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { isRead: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
    }
  };

  const handleMarkAllNotifRead = async () => {
    const unread = notifications.filter((n) => !n.isRead);
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      unread.forEach((n) => {
        batch.update(doc(db, 'notifications', n.id), { isRead: true });
      });
      await batch.commit();
      showToast('Semua notifikasi ditandai dibaca.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notifications');
    }
  };

  const handleNotifNavigate = (tab: NotificationTargetTab) => {
    if (tab === 'orders') setActiveTab('orders');
    else if (tab === 'stock-products') {
      setActiveTab('stock');
      setStockSubTab('products');
    } else if (tab === 'stock-bmhp') {
      setActiveTab('stock');
      setStockSubTab('bmhp');
    } else {
      setActiveTab('dashboard');
    }
  };

  // Handlers: HPP Draft & Save Batch
  const handleSaveHppDraft = async (draft: Omit<HppDraft, 'id' | 'updatedAt'>) => {
    try {
      await setDoc(doc(db, 'hppDrafts', 'active'), {
        ...draft,
        updatedAt: serverTimestamp(),
      });
      showToast('Draf kalkulator HPP disimpan ke cloud.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'hppDrafts/active');
    }
  };

  const handleSaveBatchToCatalog = async (payload: {
    name: string;
    category: ProductCategory;
    yieldQty: number;
    hppUnit: number;
    recommendedPrice: number;
    targetMargin: number;
    deductBmhp: boolean;
    ingredients: HppIngredientRow[];
    packing: HppIngredientRow[];
  }) => {
    try {
      const existing = products.find(
        (p) => p.name.toLowerCase() === payload.name.toLowerCase()
      );
      const prodId = existing ? existing.id : slugId('prod');
      const batch = writeBatch(db);

      const nextStock = (existing?.stock ?? 0) + payload.yieldQty;
      batch.set(doc(db, 'publicProducts', prodId), {
        name: payload.name,
        category: payload.category,
        price: payload.recommendedPrice,
        stock: nextStock,
        sold: existing?.sold ?? 0,
        lowStockThreshold: existing?.lowStockThreshold ?? privateSettings.defaultLowStock,
        isPublished: existing?.isPublished ?? true,
        description:
          existing?.description ||
          `${payload.name} fresh homemade dari ${publicConfig.storeName}.`,
        imageUrl: existing?.imageUrl || getDefaultImageByCategory(payload.category),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'productCosts', prodId), {
        productId: prodId,
        hpp: payload.hppUnit,
        targetMargin: payload.targetMargin,
        lastBatchYield: payload.yieldQty,
        updatedAt: serverTimestamp(),
      });

      const bmhpAlerts: Array<{ item: BmhpItem; remaining: number }> = [];

      if (payload.deductBmhp) {
        const usedRows = [...payload.ingredients, ...payload.packing].filter(
          (r) => r.bmhpId && (r.qtyAmount ?? 0) > 0
        );
        const aggregated = new Map<string, number>();
        for (const r of usedRows) {
          const id = r.bmhpId as string;
          aggregated.set(id, (aggregated.get(id) ?? 0) + (r.qtyAmount ?? 0));
        }

        for (const [bmhpId, used] of aggregated.entries()) {
          const bmhp = bmhpItems.find((b) => b.id === bmhpId);
          if (!bmhp) continue;
          const remaining = Math.max(0, bmhp.stock - used);
          batch.update(doc(db, 'bmhpItems', bmhpId), {
            name: bmhp.name,
            type: bmhp.type,
            unit: bmhp.unit,
            stock: remaining,
            minStock: bmhp.minStock,
            unitCost: bmhp.unitCost,
            supplier: bmhp.supplier,
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'bmhpMovements', slugId('mov')), {
            bmhpId,
            bmhpName: bmhp.name,
            delta: -used,
            unit: bmhp.unit,
            reason: 'produksi',
            note: `Batch ${payload.name} (${payload.yieldQty} pcs)`,
            createdAt: serverTimestamp(),
          });
          if (remaining <= bmhp.minStock) {
            bmhpAlerts.push({ item: bmhp, remaining });
          }
        }
      }

      await batch.commit();

      for (const a of bmhpAlerts) {
        await pushStockNotification({
          type: a.remaining === 0 ? 'bmhp_out' : 'bmhp_low',
          title: a.remaining === 0 ? 'Stok BMHP Habis' : 'Stok BMHP Menipis',
          message: `${a.item.name} tersisa ${a.remaining} ${a.item.unit} (batas minimum ${a.item.minStock} ${a.item.unit}).`,
          targetTab: 'stock-bmhp',
          targetId: a.item.id,
        });
      }

      showToast(`Batch "${payload.name}" (+${payload.yieldQty} pcs) disimpan ke stok!`);
      setActiveTab('stock');
      setStockSubTab('products');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'publicProducts');
    }
  };

  // Handlers: Inventory Products
  const handleAddProduct = async (payload: {
    name: string;
    category: ProductCategory;
    price: number;
    hpp: number;
    stock: number;
    lowStockThreshold: number;
    description: string;
    imageUrl: string;
  }) => {
    try {
      const id = slugId('prod');
      const batch = writeBatch(db);
      batch.set(doc(db, 'publicProducts', id), {
        name: payload.name,
        category: payload.category,
        price: payload.price,
        stock: payload.stock,
        sold: 0,
        lowStockThreshold: payload.lowStockThreshold,
        isPublished: true,
        description: payload.description,
        imageUrl: payload.imageUrl,
        updatedAt: serverTimestamp(),
      });
      const margin = payload.hpp > 0 ? Math.round(((payload.price - payload.hpp) / payload.hpp) * 100) : 0;
      batch.set(doc(db, 'productCosts', id), {
        productId: id,
        hpp: payload.hpp,
        targetMargin: Math.max(0, Math.min(1000, margin)),
        lastBatchYield: Math.max(1, payload.stock),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showToast(`Produk "${payload.name}" berhasil ditambahkan.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'publicProducts');
    }
  };

  const handleAdjustProductStock = async (product: PublicProduct, delta: number) => {
    const nextStock = Math.max(0, product.stock + delta);
    try {
      await updateDoc(doc(db, 'publicProducts', product.id), {
        name: product.name,
        category: product.category,
        price: product.price,
        stock: nextStock,
        sold: product.sold,
        lowStockThreshold: product.lowStockThreshold,
        isPublished: product.isPublished,
        description: product.description,
        imageUrl: product.imageUrl,
        updatedAt: serverTimestamp(),
      });
      if (delta < 0 && nextStock <= product.lowStockThreshold) {
        await pushStockNotification({
          type: nextStock === 0 ? 'product_out' : 'product_low',
          title: nextStock === 0 ? 'Stok Produk Habis' : 'Stok Produk Menipis',
          message: `${product.name} tersisa ${nextStock} pcs (batas minimum ${product.lowStockThreshold} pcs).`,
          targetTab: 'stock-products',
          targetId: product.id,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `publicProducts/${product.id}`);
    }
  };

  const handleTogglePublish = async (product: PublicProduct) => {
    try {
      await updateDoc(doc(db, 'publicProducts', product.id), {
        name: product.name,
        category: product.category,
        price: product.price,
        stock: product.stock,
        sold: product.sold,
        lowStockThreshold: product.lowStockThreshold,
        isPublished: !product.isPublished,
        description: product.description,
        imageUrl: product.imageUrl,
        updatedAt: serverTimestamp(),
      });
      showToast(
        !product.isPublished
          ? `"${product.name}" ditampilkan di Katalog Online.`
          : `"${product.name}" disembunyikan dari Katalog Online.`,
        'info'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `publicProducts/${product.id}`);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'publicProducts', productId));
      batch.delete(doc(db, 'productCosts', productId));
      await batch.commit();
      showToast('Produk dihapus dari inventaris.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `publicProducts/${productId}`);
    }
  };

  // Handlers: Inventory BMHP
  const handleAddBmhp = async (payload: {
    name: string;
    type: BmhpType;
    unit: string;
    stock: number;
    minStock: number;
    unitCost: number;
    supplier: string;
  }) => {
    try {
      const id = slugId('bmhp');
      await setDoc(doc(db, 'bmhpItems', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      showToast(`Item BMHP "${payload.name}" ditambahkan.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'bmhpItems');
    }
  };

  const handleAdjustBmhpStock = async (payload: {
    item: BmhpItem;
    delta: number;
    reason: BmhpReason;
    note: string;
  }) => {
    const nextStock = Math.max(0, payload.item.stock + payload.delta);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'bmhpItems', payload.item.id), {
        name: payload.item.name,
        type: payload.item.type,
        unit: payload.item.unit,
        stock: nextStock,
        minStock: payload.item.minStock,
        unitCost: payload.item.unitCost,
        supplier: payload.item.supplier,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'bmhpMovements', slugId('mov')), {
        bmhpId: payload.item.id,
        bmhpName: payload.item.name,
        delta: payload.delta,
        unit: payload.item.unit,
        reason: payload.reason,
        note: payload.note,
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      if (nextStock <= payload.item.minStock) {
        await pushStockNotification({
          type: nextStock === 0 ? 'bmhp_out' : 'bmhp_low',
          title: nextStock === 0 ? 'Stok BMHP Habis' : 'Stok BMHP Menipis',
          message: `${payload.item.name} tersisa ${nextStock} ${payload.item.unit} (batas minimum ${payload.item.minStock} ${payload.item.unit}).`,
          targetTab: 'stock-bmhp',
          targetId: payload.item.id,
        });
      }
      showToast(`Stok "${payload.item.name}" diperbarui.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `bmhpItems/${payload.item.id}`);
    }
  };

  const handleDeleteBmhp = async (bmhpId: string) => {
    try {
      await deleteDoc(doc(db, 'bmhpItems', bmhpId));
      showToast('Item BMHP dihapus.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `bmhpItems/${bmhpId}`);
    }
  };

  // Handlers: POS Payment
  const handleConfirmPosPayment = async (payload: {
    customerName: string;
    items: OrderItem[];
    total: number;
    paymentMethod: PaymentMethod;
  }): Promise<ReceiptData | null> => {
    const orderNumber = `MK-POS-${String(Date.now()).slice(-6)}`;
    const txId = slugId('tx');
    try {
      let estProfit = 0;
      const lowAlerts: Array<{ prod: PublicProduct; nextStock: number }> = [];

      await runTransaction(db, async (tx) => {
        const prodSnaps = await Promise.all(
          payload.items.map((item) => tx.get(doc(db, 'publicProducts', item.productId)))
        );

        prodSnaps.forEach((snap, idx) => {
          const item = payload.items[idx];
          if (!snap.exists()) return;
          const data = snap.data() as Omit<PublicProduct, 'id'>;
          const nextStock = Math.max(0, (data.stock || 0) - item.qty);
          const nextSold = (data.sold || 0) + item.qty;
          const hpp = costs[item.productId]?.hpp ?? Math.round(item.price * 0.6);
          estProfit += (item.price - hpp) * item.qty;

          tx.update(doc(db, 'publicProducts', item.productId), {
            name: data.name,
            category: data.category,
            price: data.price,
            stock: nextStock,
            sold: nextSold,
            lowStockThreshold: data.lowStockThreshold,
            isPublished: data.isPublished,
            description: data.description,
            imageUrl: data.imageUrl,
            updatedAt: serverTimestamp(),
          });

          if (nextStock <= data.lowStockThreshold) {
            lowAlerts.push({ prod: { id: item.productId, ...data }, nextStock });
          }
        });

        tx.set(doc(db, 'transactions', txId), {
          orderNumber,
          source: 'pos',
          customerName: payload.customerName,
          items: payload.items,
          total: payload.total,
          estimatedProfit: Math.round(estProfit),
          paymentMethod: payload.paymentMethod,
          createdAt: serverTimestamp(),
        });
      });

      for (const a of lowAlerts) {
        await pushStockNotification({
          type: a.nextStock === 0 ? 'product_out' : 'product_low',
          title: a.nextStock === 0 ? 'Stok Produk Habis' : 'Stok Produk Menipis',
          message: `${a.prod.name} tersisa ${a.nextStock} pcs setelah transaksi POS.`,
          targetTab: 'stock-products',
          targetId: a.prod.id,
        });
      }

      void syncTransactionToSheets({
        orderNumber,
        source: 'POS',
        customerName: payload.customerName,
        items: payload.items,
        paymentMethod: payload.paymentMethod,
        total: payload.total,
        estimatedProfit: Math.round(estProfit),
      });

      showToast(`Transaksi #${orderNumber} lunas! Stok otomatis terpotong.`);
      return {
        orderNumber,
        date: new Date().toLocaleString('id-ID'),
        customerName: payload.customerName,
        items: payload.items,
        total: payload.total,
        paymentMethod: payload.paymentMethod,
        statusLabel: 'LUNAS',
        source: 'pos',
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'transactions');
      return null;
    }
  };

  const syncTransactionToSheets = async (txPayload: {
    orderNumber: string;
    source: 'POS' | 'Online';
    customerName: string;
    items: OrderItem[];
    paymentMethod: PaymentMethod;
    total: number;
    estimatedProfit: number;
  }) => {
    const webhookUrl = privateSettings.sheetsWebhookUrl?.trim();
    if (!privateSettings.sheetsAutoSync || !webhookUrl) return;
    try {
      const itemsSummary = txPayload.items.map((i) => `${i.name} (${i.qty}x)`).join(', ');
      const res = await fetch('/api/sheets/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookUrl,
          row: {
            orderNumber: txPayload.orderNumber,
            date: new Date().toLocaleString('id-ID'),
            source: txPayload.source,
            customerName: txPayload.customerName,
            itemsSummary,
            paymentMethod: txPayload.paymentMethod.toUpperCase(),
            total: txPayload.total,
            estimatedProfit: txPayload.estimatedProfit,
            status: 'LUNAS',
          },
        }),
      });
      if (!res.ok) {
        showToast('Transaksi tersimpan di cloud, namun gagal mengirim ke Google Sheets.', 'info');
      }
    } catch {
      showToast('Transaksi tersimpan di cloud, namun sinkronisasi Google Sheets sedang terganggu.', 'info');
    }
  };

  // Handlers: Public Online Order Submission
  const handleSubmitOnlineOrder = async (payload: {
    customerName: string;
    customerPhone: string;
    deliveryType: DeliveryType;
    address: string;
    note: string;
    paymentMethod: 'qris' | 'transfer' | 'cod';
    items: OrderItem[];
    total: number;
  }): Promise<{ orderNumber: string; total: number } | null> => {
    const orderId = slugId('ord');
    const notifId = slugId('notif');
    const orderNumber = `MK-ONL-${String(Date.now()).slice(-6)}`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'orders', orderId), {
        orderNumber,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        deliveryType: payload.deliveryType,
        address: payload.address,
        note: payload.note,
        items: payload.items,
        total: payload.total,
        paymentMethod: payload.paymentMethod,
        status: 'pending',
        stockDeducted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'notifications', notifId), {
        type: 'online_order',
        title: `Pesanan Online Baru #${orderNumber}`,
        message: `${payload.customerName} memesan ${payload.items.reduce((s, i) => s + i.qty, 0)} item (${formatRp(payload.total)}).`,
        targetTab: 'orders',
        targetId: orderId,
        isRead: false,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      showToast(`Pesanan #${orderNumber} berhasil dikirim!`);
      return { orderNumber, total: payload.total };
    } catch (err) {
      showToast('Gagal mengirim pesanan. Silakan periksa koneksi Anda.', 'error');
      handleFirestoreError(err, OperationType.CREATE, 'orders');
      return null;
    }
  };

  // Handlers: Owner Update Online Order Status
  const handleUpdateOrderStatus = async (order: OnlineOrder, nextStatus: OrderStatus) => {
    try {
      const shouldDeduct =
        !order.stockDeducted &&
        (nextStatus === 'processing' || nextStatus === 'ready' || nextStatus === 'completed');
      const shouldRecordTx = nextStatus === 'completed';

      const lowAlerts: Array<{ prod: PublicProduct; nextStock: number }> = [];

      await runTransaction(db, async (tx) => {
        let estProfit = 0;

        if (shouldDeduct) {
          const snaps = await Promise.all(
            order.items.map((it) => tx.get(doc(db, 'publicProducts', it.productId)))
          );
          snaps.forEach((snap, idx) => {
            const it = order.items[idx];
            if (!snap.exists()) return;
            const data = snap.data() as Omit<PublicProduct, 'id'>;
            const nextStock = Math.max(0, (data.stock || 0) - it.qty);
            const nextSold = (data.sold || 0) + it.qty;
            tx.update(doc(db, 'publicProducts', it.productId), {
              name: data.name,
              category: data.category,
              price: data.price,
              stock: nextStock,
              sold: nextSold,
              lowStockThreshold: data.lowStockThreshold,
              isPublished: data.isPublished,
              description: data.description,
              imageUrl: data.imageUrl,
              updatedAt: serverTimestamp(),
            });
            if (nextStock <= data.lowStockThreshold) {
              lowAlerts.push({ prod: { id: it.productId, ...data }, nextStock });
            }
          });
        }

        if (shouldRecordTx) {
          order.items.forEach((it) => {
            const hpp = costs[it.productId]?.hpp ?? Math.round(it.price * 0.6);
            estProfit += (it.price - hpp) * it.qty;
          });
          tx.set(doc(db, 'transactions', `tx_onl_${order.id}`), {
            orderNumber: order.orderNumber,
            source: 'online',
            customerName: order.customerName,
            items: order.items,
            total: order.total,
            estimatedProfit: Math.round(estProfit),
            paymentMethod: order.paymentMethod,
            createdAt: serverTimestamp(),
          });
        }

        tx.update(doc(db, 'orders', order.id), {
          status: nextStatus,
          stockDeducted: order.stockDeducted || shouldDeduct,
          updatedAt: serverTimestamp(),
        });
      });

      for (const a of lowAlerts) {
        await pushStockNotification({
          type: a.nextStock === 0 ? 'product_out' : 'product_low',
          title: a.nextStock === 0 ? 'Stok Produk Habis' : 'Stok Produk Menipis',
          message: `${a.prod.name} tersisa ${a.nextStock} pcs setelah konfirmasi pesanan online #${order.orderNumber}.`,
          targetTab: 'stock-products',
          targetId: a.prod.id,
        });
      }

      if (shouldRecordTx) {
        let estProfit = 0;
        order.items.forEach((it) => {
          const hpp = costs[it.productId]?.hpp ?? Math.round(it.price * 0.6);
          estProfit += (it.price - hpp) * it.qty;
        });
        void syncTransactionToSheets({
          orderNumber: order.orderNumber,
          source: 'Online',
          customerName: order.customerName,
          items: order.items,
          paymentMethod: order.paymentMethod,
          total: order.total,
          estimatedProfit: Math.round(estProfit),
        });
      }

      showToast(`Status pesanan #${order.orderNumber} diperbarui.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  // Handlers: Settings
  const handleSaveSettings = async (
    pub: Omit<PublicStoreConfig, 'updatedAt'>,
    priv: Omit<PrivateSettings, 'updatedAt'>
  ) => {
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'publicStoreConfig', 'default'), {
        ...pub,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'privateSettings', 'default'), {
        ...priv,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showToast('Pengaturan toko berhasil disimpan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'storeSettings');
    }
  };

  // Public Storefront view
  if (viewMode === 'storefront') {
    return (
      <StorefrontView
        config={publicConfig}
        products={publicProducts}
        loading={publicLoading}
        onSubmitOrder={handleSubmitOnlineOrder}
        onBackToAdmin={() => switchMode('admin')}
      />
    );
  }

  // Auth loading
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FDFBF7] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 rounded-xl bg-[#C26D1F] text-white mx-auto flex items-center justify-center">
            <Cookie className="w-5 h-5" />
          </div>
          <p className="text-sm text-[#6B5B53]">Menyiapkan BuyaNoor...</p>
        </div>
      </div>
    );
  }

  // Owner Sign-in gate
  if (!user || !isOwnerUser) {
    return (
      <div className="min-h-screen bg-[#FDFBF7] grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-6 hidden lg:block relative overflow-hidden">
          <img
            src={BAKERY_ASSETS.hero}
            alt="BuyaNoor Cookies dan Puding"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#231A16]/85 via-[#231A16]/35 to-transparent flex flex-col justify-end p-12 text-white">
            <h2 className="font-display text-4xl font-semibold leading-tight max-w-md text-balance">
              Kelola dapur, HPP, stok bahan, dan pesanan online dari satu tempat.
            </h2>
            <p className="text-sm text-white/80 mt-3 max-w-md">
              Seluruh data tersinkron real-time di cloud dengan notifikasi langsung saat pelanggan memesan.
            </p>
          </div>
        </div>

        <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-12">
          <div className="max-w-sm w-full space-y-7">
            <div className="space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-[#C26D1F] text-white flex items-center justify-center">
                <Cookie className="w-6 h-6" />
              </div>
              <h1 className="font-display text-3xl font-bold text-[#231A16] tracking-tight pt-1">
                {publicConfig.storeName}
              </h1>
              <p className="text-sm text-[#6B5B53] leading-relaxed">
                Masuk sebagai pemilik toko untuk membuka Dashboard KPI, Kalkulator HPP, Stok Produk &amp; BMHP, Kasir QRIS, serta Notifikasi Pesanan Online.
              </p>
            </div>

            {user && !isOwnerUser && (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-[#9F1239] space-y-1.5">
                <p className="font-semibold">Akses Panel Pemilik Dibatasi</p>
                <p>
                  Akun <b>{user.email}</b> belum terdaftar sebagai pemilik toko. Silakan masuk menggunakan akun pemilik ({OWNER_EMAIL}) atau kunjungi Katalog Online Publik.
                </p>
              </div>
            )}

            <div className="space-y-3">
              {!user ? (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleGoogleSignIn}
                  className="w-full py-3 px-4 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {authBusy ? 'Membuka Login...' : 'Masuk dengan Google (Pemilik)'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full py-3 px-4 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Ganti Akun Google
                </button>
              )}

              <button
                type="button"
                onClick={() => switchMode('storefront')}
                className="w-full py-3 px-4 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-[#231A16] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Store className="w-4 h-4 text-[#C26D1F]" />
                Buka Katalog Online Publik
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const pendingOnlineCount = orders.filter((o) => o.status === 'pending').length;
  const lowStockAlertCount =
    products.filter((p) => p.stock <= p.lowStockThreshold).length +
    bmhpItems.filter((b) => b.stock <= b.minStock).length;

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard KPI', icon: LayoutDashboard },
    { id: 'hpp', label: 'Kalkulator HPP', icon: Calculator },
    { id: 'stock', label: 'Stok & BMHP', icon: Boxes, count: lowStockAlertCount },
    { id: 'pos', label: 'Katalog & POS', icon: CreditCard },
    { id: 'orders', label: 'Pesanan Online', icon: ShoppingBag, count: pendingOnlineCount },
    { id: 'ai', label: 'AI Flyer & Konten', icon: Sparkles },
    { id: 'settings', label: 'Pengaturan', icon: Settings },
  ];

  const activeLabel = navItems.find((n) => n.id === activeTab)?.label ?? 'Dashboard KPI';

  return (
    <div className="min-h-screen bg-[#FDFBF7] flex flex-col md:landscape:flex-row lg:flex-row">
      {/* Sidebar Desktop & Tablet Landscape */}
      <aside className="hidden md:landscape:flex lg:flex md:landscape:flex-col lg:flex-col md:landscape:w-56 lg:w-64 md:landscape:shrink-0 lg:shrink-0 md:landscape:sticky lg:sticky md:landscape:top-0 lg:top-0 md:landscape:h-screen lg:h-screen bg-white border-r border-[#EAE0D2] md:landscape:p-4 lg:p-5 print:hidden">
        <div className="flex items-center gap-3 pb-6 border-b border-[#F3ECE1]">
          <div className="w-10 h-10 rounded-xl bg-[#C26D1F] text-white flex items-center justify-center shrink-0">
            <Cookie className="w-5 h-5" />
          </div>
          <span className="font-display text-lg font-bold text-[#231A16] truncate">
            {publicConfig.storeName}
          </span>
        </div>

        <nav className="flex-1 py-4 space-y-1 overflow-y-auto" aria-label="Navigasi Utama">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#F7F1E7] text-[#9C5312] font-semibold'
                    : 'text-[#6B5B53] hover:bg-[#FDFBF7] hover:text-[#231A16]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
                {item.count !== undefined && item.count > 0 && (
                  <span
                    className={`ml-auto text-[11px] font-bold tabular-nums ${
                      item.id === 'orders' ? 'text-[#BE123C]' : 'text-[#C26D1F]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-[#F3ECE1] space-y-2">
          <button
            type="button"
            onClick={() => switchMode('storefront')}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-[#EAE0D2] hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] transition-colors cursor-pointer"
          >
            <Store className="w-4 h-4 text-[#C26D1F]" />
            Lihat Katalog Online
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-medium text-[#6B5B53] hover:text-[#B91C1C] hover:bg-rose-50 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Keluar ({user.email?.split('@')[0]})
          </button>
        </div>
      </aside>

      {/* Main Wrapper */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Ringkas (Desktop & Mobile) */}
        <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-sm border-b border-[#EAE0D2] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <span className="md:landscape:hidden lg:hidden font-display text-lg font-bold text-[#231A16] whitespace-nowrap shrink-0">
              {publicConfig.storeName}
            </span>
            <span className="hidden md:landscape:inline lg:inline text-sm text-[#6B5B53] whitespace-nowrap">
              {publicConfig.storeName} <span className="mx-1.5 text-[#D8CBB8]">/</span>{' '}
              <span className="font-semibold text-[#231A16]">{activeLabel}</span>
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => switchMode('storefront')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer whitespace-nowrap"
            >
              <Store className="w-3.5 h-3.5 text-[#C26D1F]" />
              Toko Online
            </button>
            <NotificationBell
              notifications={notifications}
              onMarkRead={handleMarkNotifRead}
              onMarkAllRead={handleMarkAllNotifRead}
              onNavigate={handleNotifNavigate}
            />
          </div>
        </header>

        {/* Navigasi horizontal portrait/mobile (disembunyikan saat tablet landscape & laptop) */}
        <nav
          aria-label="Navigasi Mobile"
          className="md:landscape:hidden lg:hidden bg-white border-b border-[#EAE0D2] px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar print:hidden"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={`m-${item.id}`}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive ? 'bg-[#231A16] text-white' : 'bg-[#F7F1E7] text-[#6B5B53]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
                {item.count !== undefined && item.count > 0 && (
                  <span className="ml-0.5 tabular-nums opacity-90">({item.count})</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Area Konten */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 print:hidden">
          {activeTab === 'dashboard' && (
            <DashboardView
              products={products}
              costs={costs}
              bmhpItems={bmhpItems}
              orders={orders}
              transactions={transactions}
              onNavigateTab={(tab, sub) => {
                setActiveTab(tab);
                if (sub) setStockSubTab(sub);
              }}
              onOpenStorefront={() => switchMode('storefront')}
              onSeedDemo={handleSeedDemo}
              seeding={seeding}
            />
          )}

          {activeTab === 'hpp' && (
            <HppCalculatorView
              bmhpItems={bmhpItems}
              savedDraft={hppDraft}
              onSaveDraft={handleSaveHppDraft}
              onSaveBatchToCatalog={handleSaveBatchToCatalog}
              onSendToFlyer={(payload) => {
                setFlyerSeed(payload);
                setActiveTab('ai');
              }}
            />
          )}

          {activeTab === 'stock' && (
            <InventoryView
              subTab={stockSubTab}
              onChangeSubTab={setStockSubTab}
              products={products}
              costs={costs}
              bmhpItems={bmhpItems}
              bmhpMovements={bmhpMovements}
              onAddProduct={handleAddProduct}
              onAdjustProductStock={handleAdjustProductStock}
              onTogglePublish={handleTogglePublish}
              onDeleteProduct={handleDeleteProduct}
              onAddBmhp={handleAddBmhp}
              onAdjustBmhpStock={handleAdjustBmhpStock}
              onDeleteBmhp={handleDeleteBmhp}
            />
          )}

          {activeTab === 'pos' && (
            <PosView
              products={products}
              transactions={transactions}
              storeName={publicConfig.storeName}
              qrisImageUrl={publicConfig.qrisImageUrl}
              onConfirmPayment={handleConfirmPosPayment}
              onOpenReceipt={(r) => setActiveReceipt(r)}
            />
          )}

          {activeTab === 'orders' && (
            <OnlineOrdersView
              orders={orders}
              onUpdateStatus={handleUpdateOrderStatus}
              onOpenReceipt={(r) => setActiveReceipt(r)}
              onOpenStorefront={() => switchMode('storefront')}
            />
          )}

          {activeTab === 'ai' && (
            <AiFlyerView
              products={products}
              initialData={flyerSeed}
              storeName={publicConfig.storeName}
              contactLine={`WA: ${publicConfig.whatsappNumber} · ${publicConfig.instagramHandle}`}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              publicConfig={publicConfig}
              privateSettings={privateSettings}
              onSaveSettings={handleSaveSettings}
              onOpenStorefront={() => switchMode('storefront')}
            />
          )}
        </main>
      </div>

      {/* Modal Preview & Cetak Struk Thermal */}
      <ReceiptModal
        receipt={activeReceipt}
        storeName={publicConfig.storeName}
        instagramHandle={publicConfig.instagramHandle}
        onClose={() => setActiveReceipt(null)}
      />
    </div>
  );
}
