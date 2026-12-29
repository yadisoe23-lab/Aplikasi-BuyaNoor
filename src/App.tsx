import { useCallback, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  arrayUnion,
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
  FileSpreadsheet,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  getResolvedAuthInfo,
  googleProvider,
  handleFirestoreError,
  OperationType,
  OWNER_EMAIL,
  testConnection,
} from './lib/firebase';
import { seedInitialStoreData } from './lib/seed';
import { formatRp, getLocalDateKey, playSoftChime, slugId, toDateObj } from './lib/format';
import { DEFAULT_SHIPPING_ZONES, emailToKey } from './lib/shipping';
import { BAKERY_ASSETS, getDefaultImageByCategory } from './data/assets';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_STORE_ADDRESS,
  type AdminTab,
  type BmhpItem,
  type BmhpMovement,
  type BmhpReason,
  type BmhpType,
  type DeliveryType,
  type HppDraft,
  type HppIngredientRow,
  type HppProductionRow,
  type HppRecipe,
  type HppRecipeStatus,
  type NotificationItem,
  type NotificationTargetTab,
  type OnlineOrder,
  type OnlinePaymentMethod,
  type OrderItem,
  type OrderStatus,
  type PaymentMethod,
  type PrivateSettings,
  type ProductCategory,
  type ProductCost,
  type PublicProduct,
  type PublicStoreConfig,
  type ReceiptData,
  type StaffSheetsConfig,
  type StockSubTab,
  type TeamMember,
  type TransactionRecord,
  type UserRole,
} from './types';
import { useToast } from './components/ToastProvider';
import { NotificationBell } from './components/NotificationBell';
import { ReceiptModal } from './components/ReceiptModal';
import { StoreLogo } from './components/StoreLogo';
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
  deliveryNote: 'Ambil di toko, kurir pembeli, atau antar langsung oleh penjual.',
  isStoreOpen: true,
  qrisImageUrl: '',
  qrisPayload: '',
  bankName: '',
  bankAccountNumber: '',
  bankAccountHolder: '',
  storeAddressLabel: DEFAULT_STORE_ADDRESS,
  shippingBaseFee: 8000,
  shippingBaseKm: 2,
  shippingPerKm: 3000,
  shippingMaxKm: 20,
  shippingZones: DEFAULT_SHIPPING_ZONES,
  categories: [...DEFAULT_CATEGORIES],
  storeLogoUrl: '',
  storeImageUrl: '',
  footerText: 'Cookies & Puding Homemade',
  showFooterInstagram: true,
  showFooterContact: false,
};

const DEFAULT_PRIVATE_SETTINGS: PrivateSettings = {
  ownerName: '',
  defaultLowStock: 5,
  soundEnabled: true,
  seededDemo: false,
  sheetsWebhookUrl: '',
  sheetsAutoSync: false,
};

const ROLE_LABEL: Record<UserRole, string> = {
  admin: 'Admin (Pemilik)',
  admin_kasir: 'Admin Kasir',
  kasir: 'Kasir',
};

export default function App() {
  const { showToast } = useToast();

  // Mode Katalog Online Publik (?store=1 atau ?track=...)
  const [viewMode, setViewMode] = useState<'admin' | 'storefront'>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('store') === '1' || Boolean(params.get('track')) ? 'storefront' : 'admin';
  });
  const [initialTrackOrder, setInitialTrackOrder] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('track')?.trim() || '';
  });

  // Google Maps Demo Key quota banner state
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  // Auth & RBAC state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [resolvedEmail, setResolvedEmail] = useState('');
  const [authErrorMsg, setAuthErrorMsg] = useState('');
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [teamMemberName, setTeamMemberName] = useState('');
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
  const [sheetDuplicateNotice, setSheetDuplicateNotice] = useState<{
    orderNumber: string;
    source: 'POS' | 'Online' | 'Riwayat BMHP';
  } | null>(null);
  const [sessionReceipts, setSessionReceipts] = useState<ReceiptData[]>([]);
  const [seeding, setSeeding] = useState(false);

  // Public storefront state
  const [publicConfig, setPublicConfig] = useState<PublicStoreConfig>(DEFAULT_PUBLIC_CONFIG);
  const [publicProducts, setPublicProducts] = useState<PublicProduct[]>([]);
  const [publicLoading, setPublicLoading] = useState(true);

  // Role-gated state
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [costs, setCosts] = useState<Record<string, ProductCost>>({});
  const [bmhpItems, setBmhpItems] = useState<BmhpItem[]>([]);
  const [bmhpMovements, setBmhpMovements] = useState<BmhpMovement[]>([]);
  const [bmhpLimit, setBmhpLimit] = useState(100);
  const [orders, setOrders] = useState<OnlineOrder[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [txLimit, setTxLimit] = useState(100);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [hppDraft, setHppDraft] = useState<HppDraft | null>(null);
  const [hppRecipes, setHppRecipes] = useState<HppRecipe[]>([]);
  const [hppRecipesLoading, setHppRecipesLoading] = useState(true);
  const [privateSettings, setPrivateSettings] = useState<PrivateSettings>(DEFAULT_PRIVATE_SETTINGS);
  const [staffSheetsConfig, setStaffSheetsConfig] = useState<StaffSheetsConfig>({
    sheetsWebhookUrl: '',
    sheetsAutoSync: false,
  });
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);

  const initialOrdersLoadedRef = useRef(false);
  const knownPendingIdsRef = useRef<Set<string>>(new Set());
  const backfillingTxIdsRef = useRef<Set<string>>(new Set());
  const orderActionLockRef = useRef<Set<string>>(new Set());

  const isAdmin = userRole === 'admin';
  const isAdminKasir = userRole === 'admin' || userRole === 'admin_kasir';
  const isStaff = userRole !== null;

  const activeUserEmail = (resolvedEmail || user?.email || '').trim().toLowerCase();
  const activeUserName =
    userRole === 'admin'
      ? (privateSettings.ownerName || '').trim() ||
        user?.displayName?.trim() ||
        'Pemilik Toko'
      : teamMemberName.trim() ||
        user?.displayName?.trim() ||
        (activeUserEmail ? activeUserEmail.split('@')[0] : 'Petugas');

  // Listen to global Maps quota-exceeded event
  useEffect(() => {
    const handler = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  // Startup connection check & Auth + Role lookup
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthErrorMsg('');
      if (!u) {
        setResolvedEmail('');
        setUserRole(null);
        setTeamMemberName('');
        setAuthReady(true);
        return;
      }

      const info = await getResolvedAuthInfo(u);
      setResolvedEmail(info.email);

      if (!info.email || !info.isVerified) {
        setUserRole(null);
        setTeamMemberName('');
        setAuthErrorMsg(
          !info.email
            ? 'missing_email'
            : 'unverified_email'
        );
        setAuthReady(true);
        return;
      }

      if (info.email === OWNER_EMAIL.toLowerCase()) {
        setTeamMemberName('');
        setUserRole('admin');
        setAuthReady(true);
        return;
      }

      try {
        const adminDoc = await getDoc(doc(db, 'admins', u.uid));
        if (adminDoc.exists()) {
          setTeamMemberName('');
          setUserRole('admin');
          setAuthReady(true);
          return;
        }
        const key = emailToKey(info.email);
        const memberDoc = await getDoc(doc(db, 'teamMembers', key));
        if (memberDoc.exists()) {
          const d = memberDoc.data() as Omit<TeamMember, 'id'>;
          if (d.isActive && (d.role === 'admin_kasir' || d.role === 'kasir')) {
            setTeamMemberName((d.name || '').trim());
            setUserRole(d.role);
            if (d.role === 'kasir') {
              setActiveTab('pos');
            }
            setAuthReady(true);
            return;
          }
          if (!d.isActive) {
            setAuthErrorMsg('inactive_member');
          }
        }
        setTeamMemberName('');
        setUserRole(null);
      } catch (err) {
        console.error('Gagal memeriksa peran tim:', err);
        setAuthErrorMsg('lookup_failed');
        setTeamMemberName('');
        setUserRole(null);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // Kasir daily POS receipt persistence in localStorage (auto-resets at midnight / next day)
  useEffect(() => {
    if (!authReady || userRole !== 'kasir' || !activeUserEmail) {
      setSessionReceipts([]);
      return;
    }

    const storageKey = `buyanoor_kasir_daily_receipts_${emailToKey(activeUserEmail)}`;

    const syncDailyReceipts = () => {
      const todayKey = getLocalDateKey();
      try {
        const raw = localStorage.getItem(storageKey);
        if (!raw) {
          setSessionReceipts([]);
          return;
        }
        const parsed = JSON.parse(raw) as { dateKey?: string; receipts?: ReceiptData[] };
        if (parsed.dateKey === todayKey && Array.isArray(parsed.receipts)) {
          setSessionReceipts(parsed.receipts);
        } else {
          localStorage.removeItem(storageKey);
          setSessionReceipts([]);
        }
      } catch {
        setSessionReceipts([]);
      }
    };

    syncDailyReceipts();
    const timer = window.setInterval(syncDailyReceipts, 60_000);
    window.addEventListener('focus', syncDailyReceipts);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', syncDailyReceipts);
    };
  }, [authReady, userRole, activeUserEmail]);

  // Keep activeTab strictly within allowed tabs for the current role
  useEffect(() => {
    if (userRole === 'kasir' && activeTab !== 'pos' && activeTab !== 'orders') {
      setActiveTab('pos');
    } else if (userRole === 'admin_kasir' && activeTab === 'settings') {
      setActiveTab('dashboard');
    }
  }, [userRole, activeTab]);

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
            qrisPayload: d.qrisPayload || '',
            bankName: d.bankName || '',
            bankAccountNumber: d.bankAccountNumber || '',
            bankAccountHolder: d.bankAccountHolder || '',
            storeLat: typeof d.storeLat === 'number' ? d.storeLat : undefined,
            storeLng: typeof d.storeLng === 'number' ? d.storeLng : undefined,
            storeAddressLabel: d.storeAddressLabel || DEFAULT_STORE_ADDRESS,
            shippingBaseFee: d.shippingBaseFee ?? DEFAULT_PUBLIC_CONFIG.shippingBaseFee,
            shippingBaseKm: d.shippingBaseKm ?? DEFAULT_PUBLIC_CONFIG.shippingBaseKm,
            shippingPerKm: d.shippingPerKm ?? DEFAULT_PUBLIC_CONFIG.shippingPerKm,
            shippingMaxKm: d.shippingMaxKm ?? DEFAULT_PUBLIC_CONFIG.shippingMaxKm,
            shippingZones:
              Array.isArray(d.shippingZones) && d.shippingZones.length > 0
                ? d.shippingZones
                : DEFAULT_SHIPPING_ZONES,
            categories:
              Array.isArray(d.categories) && d.categories.length > 0
                ? d.categories
                    .map((c) => String(c || '').trim())
                    .filter((c) => c.length > 0)
                    .slice(0, 20)
                : [...DEFAULT_CATEGORIES],
            storeLogoUrl: d.storeLogoUrl || '',
            storeImageUrl: d.storeImageUrl || '',
            footerText: typeof d.footerText === 'string' ? d.footerText : DEFAULT_PUBLIC_CONFIG.footerText,
            showFooterInstagram: d.showFooterInstagram ?? true,
            showFooterContact: d.showFooterContact ?? false,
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

  // Staff real-time listeners (publicProducts, orders, notifications, staffIntegrations/sheets)
  useEffect(() => {
    if (!authReady || !isStaff) {
      setStaffSheetsConfig({ sheetsWebhookUrl: '', sheetsAutoSync: false });
      return;
    }

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'staffIntegrations', 'sheets'),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data() as Partial<StaffSheetsConfig>;
            setStaffSheetsConfig({
              sheetsWebhookUrl: d.sheetsWebhookUrl || '',
              sheetsAutoSync: Boolean(d.sheetsAutoSync),
              updatedAt: d.updatedAt ?? null,
            });
          } else {
            setStaffSheetsConfig({ sheetsWebhookUrl: '', sheetsAutoSync: false });
          }
        },
        () => {
          // Belum ada konfigurasi sinkronisasi staff
        }
      )
    );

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

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, isStaff, privateSettings.soundEnabled, showToast]);

  // Role-scoped real-time notifications listener (Kasir strictly blocked from BMHP at query & rules level)
  useEffect(() => {
    if (!authReady || !isStaff) {
      setNotifications([]);
      return;
    }

    const q = isAdminKasir
      ? query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(50))
      : query(
          collection(db, 'notifications'),
          where('type', 'in', ['online_order', 'pos_sale', 'product_low', 'product_out']),
          limit(60)
        );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<NotificationItem, 'id'>),
        }));
        if (!isAdminKasir) {
          list.sort(
            (a, b) =>
              (toDateObj(b.createdAt)?.getTime() || 0) -
              (toDateObj(a.createdAt)?.getTime() || 0)
          );
        }
        setNotifications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    return unsub;
  }, [authReady, isStaff, isAdminKasir]);

  // Admin & Admin Kasir listeners (strictly blocked from Kasir)
  useEffect(() => {
    if (!authReady || !isAdminKasir) {
      setCosts({});
      setBmhpItems([]);
      setBmhpMovements([]);
      setTransactions([]);
      setHppDraft(null);
      setHppRecipes([]);
      setHppRecipesLoading(false);
      return;
    }

    const unsubs: Array<() => void> = [];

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

    setHppRecipesLoading(true);
    unsubs.push(
      onSnapshot(
        query(collection(db, 'hppRecipes'), orderBy('updatedAt', 'desc'), limit(200)),
        (snap) => {
          setHppRecipes(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<HppRecipe, 'id'>),
            }))
          );
          setHppRecipesLoading(false);
        },
        (err) => {
          setHppRecipesLoading(false);
          handleFirestoreError(err, OperationType.LIST, 'hppRecipes');
        }
      )
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, isAdminKasir]);

  // BMHP movements listener with dynamic Cloud pagination limit
  useEffect(() => {
    if (!authReady || !isAdminKasir) {
      setBmhpMovements([]);
      return;
    }

    return onSnapshot(
      query(collection(db, 'bmhpMovements'), orderBy('createdAt', 'desc'), limit(bmhpLimit)),
      (snap) => {
        setBmhpMovements(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<BmhpMovement, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'bmhpMovements')
    );
  }, [authReady, isAdminKasir, bmhpLimit]);

  // Transactions listener with dynamic Cloud pagination limit
  useEffect(() => {
    if (!authReady || !isAdminKasir) {
      setTransactions([]);
      return;
    }

    return onSnapshot(
      query(collection(db, 'transactions'), orderBy('createdAt', 'desc'), limit(txLimit)),
      (snap) => {
        setTransactions(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<TransactionRecord, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
    );
  }, [authReady, isAdminKasir, txLimit]);

  // Sync Admin / Admin Kasir HPP map into server memory so Kasir sales compute real profit securely
  useEffect(() => {
    if (!authReady || !isAdminKasir || !user) return;
    const costEntries = Object.entries(costs);
    if (costEntries.length === 0) return;

    let cancelled = false;
    void (async () => {
      try {
        const token = await user.getIdToken();
        if (cancelled || !token) return;
        const payload = Object.fromEntries(
          costEntries.map(([prodId, item]) => [prodId, item.hpp])
        );
        await fetch('/api/internal/cost-cache', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ costs: payload }),
        });
      } catch {
        // Abaikan bila server sedang restart
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, isAdminKasir, user, costs]);

  // Admin-only listeners (privateSettings & teamMembers)
  useEffect(() => {
    if (!authReady || !isAdmin) {
      setTeamMembers([]);
      return;
    }

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'privateSettings', 'default'),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data() as Partial<PrivateSettings>;
            const nextUrl = (d.sheetsWebhookUrl || '').trim();
            const nextAuto = Boolean(d.sheetsAutoSync);
            setPrivateSettings({
              ownerName: typeof d.ownerName === 'string' ? d.ownerName : '',
              defaultLowStock: d.defaultLowStock ?? 5,
              soundEnabled: d.soundEnabled ?? true,
              seededDemo: d.seededDemo ?? false,
              sheetsWebhookUrl: nextUrl,
              sheetsAutoSync: nextAuto,
              updatedAt: d.updatedAt ?? null,
            });

            // Backfill konfigurasi Google Sheets ke staffIntegrations/sheets agar Admin Kasir & Kasir ikut sinkron
            if (nextUrl || nextAuto) {
              void getDoc(doc(db, 'staffIntegrations', 'sheets'))
                .then((staffSnap) => {
                  const current = staffSnap.exists()
                    ? (staffSnap.data() as Partial<StaffSheetsConfig>)
                    : null;
                  if (
                    !staffSnap.exists() ||
                    (current?.sheetsWebhookUrl || '') !== nextUrl ||
                    Boolean(current?.sheetsAutoSync) !== nextAuto
                  ) {
                    return setDoc(doc(db, 'staffIntegrations', 'sheets'), {
                      sheetsWebhookUrl: nextUrl,
                      sheetsAutoSync: nextAuto,
                      updatedAt: serverTimestamp(),
                    });
                  }
                  return undefined;
                })
                .catch(() => {
                  // Abaikan bila gagal backfill otomatis
                });
            }
          }
        },
        () => {
          // Belum ada pengaturan privat tersimpan
        }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'teamMembers'), limit(50)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<TeamMember, 'id'>),
          }));
          setTeamMembers(list.sort((a, b) => a.name.localeCompare(b.name)));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'teamMembers')
      )
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, isAdmin]);

  const switchMode = (mode: 'admin' | 'storefront') => {
    setViewMode(mode);
    const url = new URL(window.location.href);
    if (mode === 'storefront') {
      url.searchParams.set('store', '1');
    } else {
      url.searchParams.delete('store');
      url.searchParams.delete('track');
      setInitialTrackOrder('');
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
    setSessionReceipts([]);
    showToast('Anda telah keluar dari panel toko.', 'info');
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
          readBy: [],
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

  // Handlers: Notifications (per-user readBy + Admin/AdminKasir manual delete)
  const currentUserEmailKey = activeUserEmail ? emailToKey(activeUserEmail) : '';

  const isNotifReadByCurrentUser = useCallback(
    (n: NotificationItem): boolean => {
      if (Array.isArray(n.readBy)) {
        return currentUserEmailKey ? n.readBy.includes(currentUserEmailKey) : Boolean(n.isRead);
      }
      return Boolean(n.isRead);
    },
    [currentUserEmailKey]
  );

  const handleMarkNotifRead = async (id: string) => {
    if (!currentUserEmailKey) return;
    try {
      await updateDoc(doc(db, 'notifications', id), {
        readBy: arrayUnion(currentUserEmailKey),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
    }
  };

  const handleMarkAllNotifRead = async () => {
    if (!currentUserEmailKey) return;
    const unread = notifications.filter((n) => !isNotifReadByCurrentUser(n));
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      unread.forEach((n) => {
        batch.update(doc(db, 'notifications', n.id), {
          readBy: arrayUnion(currentUserEmailKey),
        });
      });
      await batch.commit();
      showToast('Semua notifikasi ditandai sudah dibaca untuk akun ini.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notifications');
    }
  };

  const handleDeleteNotif = async (id: string) => {
    if (!isAdminKasir) return;
    try {
      await deleteDoc(doc(db, 'notifications', id));
      showToast('Notifikasi dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `notifications/${id}`);
    }
  };

  const handleClearReadNotifs = async (targetIds?: string[]) => {
    if (!isAdminKasir) return;
    const readItems =
      targetIds && targetIds.length > 0
        ? notifications.filter((n) => targetIds.includes(n.id))
        : notifications.filter((n) => isNotifReadByCurrentUser(n));
    if (readItems.length === 0) return;
    try {
      const batch = writeBatch(db);
      readItems.forEach((n) => {
        batch.delete(doc(db, 'notifications', n.id));
      });
      await batch.commit();
      showToast(`${readItems.length} notifikasi yang sudah dibaca berhasil dihapus.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'notifications');
    }
  };

  const handleNotifNavigate = (tab: NotificationTargetTab) => {
    if (tab === 'orders') setActiveTab('orders');
    else if (tab === 'pos' || userRole === 'kasir') setActiveTab('pos');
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

  // Handlers: Team RBAC (Admin only)
  const handleSaveTeamMember = async (payload: {
    name: string;
    email: string;
    role: 'admin_kasir' | 'kasir';
    isActive: boolean;
  }) => {
    const memberId = emailToKey(payload.email);
    try {
      await setDoc(doc(db, 'teamMembers', memberId), {
        name: payload.name,
        email: payload.email.trim().toLowerCase(),
        role: payload.role,
        isActive: payload.isActive,
        updatedAt: serverTimestamp(),
      });
      showToast(`Akses tim untuk "${payload.name}" berhasil disimpan.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `teamMembers/${memberId}`);
    }
  };

  const handleDeleteTeamMember = async (memberId: string) => {
    try {
      await deleteDoc(doc(db, 'teamMembers', memberId));
      showToast('Anggota tim dihapus. Akses langsung dicabut.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `teamMembers/${memberId}`);
    }
  };

  // Handlers: HPP Draft, Recipe Collection & Save Batch
  const sanitizeRecipeRows = (rows: HppIngredientRow[]): HppIngredientRow[] =>
    rows.map((r) => {
      const clean: HppIngredientRow = {
        name: String(r.name || '').trim() || 'Item',
        qty: String(r.qty || ''),
        cost: Number(r.cost) || 0,
      };
      if (typeof r.qtyAmount === 'number' && Number.isFinite(r.qtyAmount)) {
        clean.qtyAmount = r.qtyAmount;
      }
      if (r.bmhpId) {
        clean.bmhpId = r.bmhpId;
      }
      return clean;
    });

  const sanitizeProductionRows = (rows: HppProductionRow[]): HppProductionRow[] =>
    rows.slice(0, 40).map((p) => {
      const costType = p.costType === 'fixed' ? 'fixed' : 'hourly';
      const clean: HppProductionRow = {
        name: String(p.name || '').trim().slice(0, 120) || 'Biaya',
        rateOrCost: Math.max(0, Number(p.rateOrCost) || 0),
        costType,
        minutes:
          costType === 'hourly'
            ? Math.max(0, Math.min(10000, Math.round(Number(p.minutes) || 0)))
            : 0,
      };
      const cleanStage = typeof p.stage === 'string' ? p.stage.trim().slice(0, 40) : '';
      if (cleanStage) {
        clean.stage = cleanStage;
      }
      return clean;
    });

  const handleSaveHppDraft = async (draft: Omit<HppDraft, 'id' | 'updatedAt'>) => {
    try {
      const cleanProduction = sanitizeProductionRows(draft.production);
      const totalMinutes = cleanProduction.reduce(
        (sum, row) => (row.costType === 'hourly' ? sum + (row.minutes || 0) : sum),
        0
      );
      await setDoc(doc(db, 'hppDrafts', 'active'), {
        ...draft,
        prodMinutes: Math.max(0, Math.min(10000, totalMinutes)),
        isTimerMode: cleanProduction.some((row) => row.costType === 'hourly'),
        ingredients: sanitizeRecipeRows(draft.ingredients).slice(0, 60),
        packing: sanitizeRecipeRows(draft.packing).slice(0, 40),
        production: cleanProduction,
        updatedAt: serverTimestamp(),
      });
      showToast('Draf kalkulator HPP disimpan ke cloud.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'hppDrafts/active');
    }
  };

  const handleSaveHppRecipe = async (
    payload: {
      name: string;
      category: ProductCategory;
      status: HppRecipeStatus;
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
    },
    existingId?: string
  ): Promise<string | null> => {
    const cleanIngredients = sanitizeRecipeRows(payload.ingredients).slice(0, 60);
    const cleanPacking = sanitizeRecipeRows(payload.packing).slice(0, 40);
    const cleanProduction = sanitizeProductionRows(payload.production);
    const totalMinutes = cleanProduction.reduce(
      (sum, row) => (row.costType === 'hourly' ? sum + (row.minutes || 0) : sum),
      0
    );
    const cleanInstructions = payload.instructions
      .map((s) => String(s || '').trim().slice(0, 500))
      .filter(Boolean)
      .slice(0, 40);
    const baseData = {
      name: payload.name.trim().slice(0, 120) || 'Resep Baru',
      category: payload.category.trim().slice(0, 40) || 'Umum',
      status: payload.status,
      yieldQty: Math.max(1, Math.min(100000, Number(payload.yieldQty) || 1)),
      marginPercent: Math.max(0, Math.min(1000, Number(payload.marginPercent) || 0)),
      prodMinutes: Math.max(0, Math.min(10000, totalMinutes)),
      isTimerMode: cleanProduction.some((row) => row.costType === 'hourly'),
      ingredients: cleanIngredients,
      packing: cleanPacking,
      production: cleanProduction,
      instructions: cleanInstructions,
      prepNotes: payload.prepNotes.trim().slice(0, 1000),
      subIngredients: Math.max(0, Math.round(payload.subIngredients || 0)),
      subPacking: Math.max(0, Math.round(payload.subPacking || 0)),
      subProduction: Math.max(0, Math.round(payload.subProduction || 0)),
      totalBatch: Math.max(0, Math.round(payload.totalBatch || 0)),
      hppUnit: Math.max(0, Math.round(payload.hppUnit || 0)),
      recommendedPrice: Math.max(0, Math.round(payload.recommendedPrice || 0)),
      updatedByName: activeUserName.slice(0, 100),
      ...(activeUserEmail ? { updatedByEmail: activeUserEmail.slice(0, 150) } : {}),
      updatedAt: serverTimestamp(),
    };

    try {
      if (existingId) {
        await updateDoc(doc(db, 'hppRecipes', existingId), baseData);
        showToast(`Resep "${baseData.name}" berhasil diperbarui.`);
        return existingId;
      }
      const newId = slugId('rcp');
      await setDoc(doc(db, 'hppRecipes', newId), {
        ...baseData,
        createdByName: activeUserName.slice(0, 100),
        ...(activeUserEmail ? { createdByEmail: activeUserEmail.slice(0, 150) } : {}),
        createdAt: serverTimestamp(),
      });
      showToast(`Resep "${baseData.name}" disimpan ke Koleksi Resep.`);
      return newId;
    } catch (err) {
      handleFirestoreError(
        err,
        existingId ? OperationType.UPDATE : OperationType.CREATE,
        existingId ? `hppRecipes/${existingId}` : 'hppRecipes'
      );
      showToast('Gagal menyimpan resep ke Koleksi Resep.', 'error');
      return null;
    }
  };

  const handleUpdateHppRecipeMeta = async (
    recipeId: string,
    patch: {
      status: HppRecipeStatus;
      instructions: string[];
      prepNotes: string;
    }
  ) => {
    try {
      const cleanInstructions = patch.instructions
        .map((s) => String(s || '').trim().slice(0, 500))
        .filter(Boolean)
        .slice(0, 40);
      await updateDoc(doc(db, 'hppRecipes', recipeId), {
        status: patch.status,
        instructions: cleanInstructions,
        prepNotes: patch.prepNotes.trim().slice(0, 1000),
        updatedByName: activeUserName.slice(0, 100),
        ...(activeUserEmail ? { updatedByEmail: activeUserEmail.slice(0, 150) } : {}),
        updatedAt: serverTimestamp(),
      });
      showToast('Cara membuat & status resep berhasil disimpan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `hppRecipes/${recipeId}`);
      showToast('Gagal memperbarui cara membuat resep.', 'error');
    }
  };

  const handleDuplicateHppRecipe = async (recipe: HppRecipe) => {
    const copyName = `${recipe.name} (Salinan)`.slice(0, 120);
    await handleSaveHppRecipe({
      name: copyName,
      category: recipe.category,
      status: 'rencana',
      yieldQty: recipe.yieldQty,
      marginPercent: recipe.marginPercent,
      prodMinutes: recipe.prodMinutes,
      isTimerMode: recipe.isTimerMode,
      ingredients: recipe.ingredients,
      packing: recipe.packing,
      production: recipe.production,
      instructions: recipe.instructions,
      prepNotes: recipe.prepNotes,
      subIngredients: recipe.subIngredients,
      subPacking: recipe.subPacking,
      subProduction: recipe.subProduction,
      totalBatch: recipe.totalBatch,
      hppUnit: recipe.hppUnit,
      recommendedPrice: recipe.recommendedPrice,
    });
  };

  const handleDeleteHppRecipe = async (recipeId: string) => {
    try {
      await deleteDoc(doc(db, 'hppRecipes', recipeId));
      showToast('Resep dihapus dari Koleksi Resep.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `hppRecipes/${recipeId}`);
      showToast('Gagal menghapus resep.', 'error');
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
      const createdBmhpMovements: Array<{
        movId: string;
        item: BmhpItem;
        delta: number;
        remaining: number;
        note: string;
      }> = [];

      if (payload.deductBmhp) {
        const usedRows = [...payload.ingredients, ...payload.packing].filter(
          (r) => r.bmhpId && (r.qtyAmount ?? 0) > 0
        );
        const aggregated: Record<string, number> = {};
        for (const r of usedRows) {
          const id = r.bmhpId as string;
          aggregated[id] = (aggregated[id] ?? 0) + (r.qtyAmount ?? 0);
        }

        for (const [bmhpId, used] of Object.entries(aggregated)) {
          const bmhp = bmhpItems.find((b) => b.id === bmhpId);
          if (!bmhp) continue;
          const remaining = Math.max(0, bmhp.stock - used);
          const movId = slugId('mov');
          const movNote = `Batch ${payload.name} (${payload.yieldQty} pcs)`;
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
          batch.set(doc(db, 'bmhpMovements', movId), {
            bmhpId,
            bmhpName: bmhp.name,
            delta: -used,
            unit: bmhp.unit,
            reason: 'produksi',
            note: movNote,
            createdAt: serverTimestamp(),
          });
          createdBmhpMovements.push({
            movId,
            item: bmhp,
            delta: -used,
            remaining,
            note: movNote,
          });
          if (remaining <= bmhp.minStock) {
            bmhpAlerts.push({ item: bmhp, remaining });
          }
        }
      }

      await batch.commit();

      for (const m of createdBmhpMovements) {
        void syncBmhpMovementToSheets({
          movementId: m.movId,
          bmhpName: m.item.name,
          bmhpType: m.item.type,
          reason: 'produksi',
          delta: m.delta,
          unit: m.item.unit,
          stockAfter: m.remaining,
          note: m.note,
          staffName: activeUserName,
          silent: true,
        });
      }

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

  const handleUpdateProduct = async (
    product: PublicProduct,
    payload: {
      name: string;
      category: ProductCategory;
      price: number;
      hpp: number;
      stock: number;
      lowStockThreshold: number;
      description: string;
      imageUrl: string;
    }
  ) => {
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'publicProducts', product.id), {
        name: payload.name,
        category: payload.category,
        price: payload.price,
        stock: payload.stock,
        sold: product.sold,
        lowStockThreshold: payload.lowStockThreshold,
        isPublished: product.isPublished,
        description: payload.description,
        imageUrl: payload.imageUrl,
        updatedAt: serverTimestamp(),
      });
      const margin =
        payload.hpp > 0
          ? Math.round(((payload.price - payload.hpp) / payload.hpp) * 100)
          : 0;
      batch.set(doc(db, 'productCosts', product.id), {
        productId: product.id,
        hpp: payload.hpp,
        targetMargin: Math.max(0, Math.min(1000, margin)),
        lastBatchYield: Math.max(
          1,
          costs[product.id]?.lastBatchYield ?? Math.max(1, payload.stock)
        ),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showToast(`Produk "${payload.name}" berhasil diperbarui.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `publicProducts/${product.id}`);
    }
  };

  const activeCategories =
    publicConfig.categories && publicConfig.categories.length > 0
      ? publicConfig.categories
      : DEFAULT_CATEGORIES;

  const handleAddCategory = async (categoryName: string) => {
    const clean = categoryName.trim().slice(0, 40);
    if (!clean) return;
    if (activeCategories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      showToast(`Kategori "${clean}" sudah ada.`, 'info');
      return;
    }
    if (activeCategories.length >= 20) {
      showToast('Maksimal 20 kategori produk.', 'error');
      return;
    }
    const nextCategories = [...activeCategories, clean];
    try {
      const configRef = doc(db, 'publicStoreConfig', 'default');
      const snap = await getDoc(configRef);
      if (snap.exists()) {
        await updateDoc(configRef, {
          categories: nextCategories,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(configRef, {
          storeName: publicConfig.storeName,
          whatsappNumber: publicConfig.whatsappNumber,
          instagramHandle: publicConfig.instagramHandle,
          promoText: publicConfig.promoText,
          deliveryNote: publicConfig.deliveryNote,
          isStoreOpen: publicConfig.isStoreOpen,
          categories: nextCategories,
          updatedAt: serverTimestamp(),
        });
      }
      showToast(`Kategori "${clean}" ditambahkan.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'publicStoreConfig/default');
    }
  };

  const handleDeleteCategory = async (categoryName: string, moveToCategory: string) => {
    if (activeCategories.length <= 1) {
      showToast('Minimal harus ada 1 kategori aktif.', 'error');
      return;
    }
    const nextCategories = activeCategories.filter((c) => c !== categoryName);
    const affectedProducts = products.filter((p) => p.category === categoryName);
    const safeTarget =
      moveToCategory && nextCategories.includes(moveToCategory)
        ? moveToCategory
        : nextCategories[0];

    try {
      const configRef = doc(db, 'publicStoreConfig', 'default');
      const snap = await getDoc(configRef);
      const batch = writeBatch(db);

      affectedProducts.forEach((p) => {
        batch.update(doc(db, 'publicProducts', p.id), {
          category: safeTarget,
          updatedAt: serverTimestamp(),
        });
      });

      if (snap.exists()) {
        batch.update(configRef, {
          categories: nextCategories,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(configRef, {
          storeName: publicConfig.storeName,
          whatsappNumber: publicConfig.whatsappNumber,
          instagramHandle: publicConfig.instagramHandle,
          promoText: publicConfig.promoText,
          deliveryNote: publicConfig.deliveryNote,
          isStoreOpen: publicConfig.isStoreOpen,
          categories: nextCategories,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      showToast(
        affectedProducts.length > 0
          ? `Kategori "${categoryName}" dihapus dan ${affectedProducts.length} produk dipindahkan ke "${safeTarget}".`
          : `Kategori "${categoryName}" dihapus.`,
        'info'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'publicStoreConfig/default');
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
    const movId = slugId('mov');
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
      batch.set(doc(db, 'bmhpMovements', movId), {
        bmhpId: payload.item.id,
        bmhpName: payload.item.name,
        delta: payload.delta,
        unit: payload.item.unit,
        reason: payload.reason,
        note: payload.note,
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      void syncBmhpMovementToSheets({
        movementId: movId,
        bmhpName: payload.item.name,
        bmhpType: payload.item.type,
        reason: payload.reason,
        delta: payload.delta,
        unit: payload.item.unit,
        stockAfter: nextStock,
        note: payload.note,
        staffName: activeUserName,
        silent: true,
      });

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

  // Handlers: POS Payment (works for Admin, Admin Kasir, and Kasir)
  const handleConfirmPosPayment = async (payload: {
    customerName: string;
    items: OrderItem[];
    total: number;
    paymentMethod: PaymentMethod;
    submissionKey?: string;
  }): Promise<ReceiptData | null> => {
    const orderNumber = `BN-POS-${String(Date.now()).slice(-6)}`;
    const cleanKey = (payload.submissionKey || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const txId = cleanKey ? `tx_${cleanKey}` : slugId('tx');
    try {
      let estProfit = 0;
      const lowAlerts: Array<{ prod: PublicProduct; nextStock: number }> = [];

      await runTransaction(db, async (tx) => {
        const prodSnaps = await Promise.all(
          payload.items.map((item) => tx.get(doc(db, 'publicProducts', item.productId)))
        );

        const stockErrors: string[] = [];
        const updates: Array<{
          productId: string;
          nextStock: number;
          nextSold: number;
          prod: PublicProduct;
        }> = [];

        prodSnaps.forEach((snap, idx) => {
          const item = payload.items[idx];
          if (!snap.exists()) {
            stockErrors.push(`"${item.name}" sudah dihapus dari katalog.`);
            return;
          }
          const data = snap.data() as Omit<PublicProduct, 'id'>;
          const liveStock = data.stock || 0;
          if (liveStock < item.qty) {
            stockErrors.push(
              `${data.name} (sisa stok terbaru: ${liveStock} pcs, diminta: ${item.qty} pcs)`
            );
            return;
          }

          const nextStock = liveStock - item.qty;
          const nextSold = (data.sold || 0) + item.qty;
          if (isAdminKasir) {
            const hpp = costs[item.productId]?.hpp ?? Math.round(item.price * 0.6);
            estProfit += (item.price - hpp) * item.qty;
          }

          updates.push({
            productId: item.productId,
            nextStock,
            nextSold,
            prod: { id: item.productId, ...data },
          });
        });

        if (stockErrors.length > 0) {
          throw new Error(
            `STOCK_CONFLICT:Transaksi dibatalkan karena stok berubah di kasir/pesanan lain: ${stockErrors.join('; ')}.`
          );
        }

        updates.forEach((u) => {
          tx.update(doc(db, 'publicProducts', u.productId), {
            stock: u.nextStock,
            sold: u.nextSold,
            updatedAt: serverTimestamp(),
          });
          if (u.nextStock <= u.prod.lowStockThreshold) {
            lowAlerts.push({ prod: u.prod, nextStock: u.nextStock });
          }
        });

        tx.set(doc(db, 'transactions', txId), {
          orderNumber,
          source: 'pos',
          customerName: payload.customerName,
          items: payload.items,
          total: payload.total,
          estimatedProfit: isAdminKasir ? Math.round(estProfit) : 0,
          profitPending: !isAdminKasir,
          paymentMethod: payload.paymentMethod,
          staffName: activeUserName,
          staffEmail: activeUserEmail,
          staffRole: userRole || 'kasir',
          createdAt: serverTimestamp(),
        });
      });

      await pushStockNotification({
        type: 'pos_sale',
        title: `Transaksi POS #${orderNumber}`,
        message: `${payload.customerName} (${formatRp(payload.total)}) oleh ${activeUserName}.`,
        targetTab: 'pos',
        targetId: txId,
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
        estimatedProfit: isAdminKasir ? Math.round(estProfit) : 0,
        staffName: activeUserName,
        computeProfitOnServer: !isAdminKasir,
      });

      const receipt: ReceiptData = {
        orderNumber,
        date: new Date().toLocaleString('id-ID'),
        customerName: payload.customerName,
        items: payload.items,
        total: payload.total,
        paymentMethod: payload.paymentMethod,
        statusLabel: 'LUNAS',
        source: 'pos',
        staffName: activeUserName,
      };
      setSessionReceipts((prev) => {
        const next = [receipt, ...prev].slice(0, userRole === 'kasir' ? 100 : 15);
        if (userRole === 'kasir' && activeUserEmail) {
          try {
            localStorage.setItem(
              `buyanoor_kasir_daily_receipts_${emailToKey(activeUserEmail)}`,
              JSON.stringify({
                dateKey: getLocalDateKey(),
                receipts: next,
              })
            );
          } catch {
            // Abaikan error penyimpanan lokal
          }
        }
        return next;
      });
      showToast(`Transaksi #${orderNumber} lunas! Stok otomatis terpotong.`);
      return receipt;
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('STOCK_CONFLICT:')) {
        showToast(err.message.replace('STOCK_CONFLICT:', ''), 'error');
        return null;
      }
      handleFirestoreError(err, OperationType.WRITE, 'transactions');
      return null;
    }
  };

  const syncTransactionToSheets = useCallback(
    async (txPayload: {
      orderNumber: string;
      source: 'POS' | 'Online';
      customerName: string;
      items: OrderItem[];
      paymentMethod: PaymentMethod;
      total: number;
      estimatedProfit: number;
      staffName?: string;
      date?: string;
      mode?: 'append' | 'update_profit';
      computeProfitOnServer?: boolean;
      force?: boolean;
      silent?: boolean;
    }): Promise<{ ok: boolean; updated: boolean }> => {
      let webhookUrl = (
        staffSheetsConfig.sheetsWebhookUrl ||
        privateSettings.sheetsWebhookUrl ||
        ''
      ).trim();
      let autoSync = Boolean(
        staffSheetsConfig.sheetsAutoSync || privateSettings.sheetsAutoSync
      );

      if ((!webhookUrl || !autoSync) && isStaff) {
        try {
          const staffSnap = await getDoc(doc(db, 'staffIntegrations', 'sheets'));
          if (staffSnap.exists()) {
            const d = staffSnap.data() as Partial<StaffSheetsConfig>;
            if (d.sheetsWebhookUrl) webhookUrl = d.sheetsWebhookUrl.trim();
            if (typeof d.sheetsAutoSync === 'boolean') autoSync = d.sheetsAutoSync;
          }
          if (!webhookUrl && isAdmin) {
            const privSnap = await getDoc(doc(db, 'privateSettings', 'default'));
            if (privSnap.exists()) {
              const p = privSnap.data() as Partial<PrivateSettings>;
              if (p.sheetsWebhookUrl) webhookUrl = p.sheetsWebhookUrl.trim();
              if (typeof p.sheetsAutoSync === 'boolean') autoSync = p.sheetsAutoSync;
            }
          }
        } catch {
          // Abaikan bila gagal fallback
        }
      }

      if (!webhookUrl) {
        if (txPayload.force && !txPayload.silent) {
          showToast(
            'URL Google Sheets belum diisi. Minta Pemilik menyimpannya di menu Pengaturan.',
            'info'
          );
        }
        return { ok: false, updated: false };
      }

      if (!txPayload.force && !autoSync) {
        return { ok: false, updated: false };
      }

      const postSheets = async (forceRefreshToken: boolean) => {
        const token = auth.currentUser
          ? await auth.currentUser.getIdToken(forceRefreshToken)
          : '';
        return fetch('/api/sheets/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            webhookUrl,
            target: 'transaksi',
            mode: txPayload.mode ?? 'append',
            computeProfitOnServer: Boolean(txPayload.computeProfitOnServer),
            items: txPayload.items.map((i) => ({
              productId: i.productId,
              price: i.price,
              qty: i.qty,
            })),
            row: {
              orderNumber: txPayload.orderNumber,
              date: txPayload.date || new Date().toLocaleString('id-ID'),
              source: txPayload.source,
              customerName: txPayload.customerName,
              itemsSummary,
              paymentMethod: txPayload.paymentMethod.toUpperCase(),
              total: txPayload.total,
              estimatedProfit: txPayload.estimatedProfit,
              status: 'LUNAS',
              staffName: txPayload.staffName || '',
            },
          }),
        });
      };

      const itemsSummary = txPayload.items
        .map((i) => `${i.name} (${i.qty}x)`)
        .join(', ');

      try {
        let res = await postSheets(false);
        if ((res.status === 401 || res.status === 403) && auth.currentUser) {
          res = await postSheets(true);
        }
        const json = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          updated?: boolean;
          sheet?: string;
          error?: string;
        };
        if (!res.ok || json.ok === false) {
          if (!txPayload.silent) {
            showToast(
              json.error ||
                'Transaksi tersimpan di cloud, namun gagal mengirim ke Google Sheets.',
              'info'
            );
          }
          return { ok: false, updated: false };
        }
        const isUpdated = Boolean(json?.updated);
        if (isUpdated && !txPayload.silent) {
          setSheetDuplicateNotice({
            orderNumber: txPayload.orderNumber,
            source: txPayload.source,
          });
        }
        return { ok: true, updated: isUpdated };
      } catch {
        if (!txPayload.silent) {
          showToast(
            'Transaksi tersimpan di cloud, namun sinkronisasi Google Sheets sedang terganggu.',
            'info'
          );
        }
        return { ok: false, updated: false };
      }
    },
    [
      isAdmin,
      isStaff,
      privateSettings.sheetsAutoSync,
      privateSettings.sheetsWebhookUrl,
      showToast,
      staffSheetsConfig.sheetsAutoSync,
      staffSheetsConfig.sheetsWebhookUrl,
    ]
  );

  const syncBmhpMovementToSheets = useCallback(
    async (bmhpPayload: {
      movementId: string;
      bmhpName: string;
      bmhpType?: BmhpType;
      reason: BmhpReason;
      delta: number;
      unit: string;
      stockAfter?: number;
      note: string;
      staffName?: string;
      date?: string;
      force?: boolean;
      silent?: boolean;
    }): Promise<{ ok: boolean; updated: boolean; error?: string; sheet?: string }> => {
      if (!isAdminKasir) {
        return {
          ok: false,
          updated: false,
          error: 'Hanya Admin atau Admin Kasir yang dapat mengirim Riwayat BMHP.',
        };
      }
      let webhookUrl = (
        staffSheetsConfig.sheetsWebhookUrl ||
        privateSettings.sheetsWebhookUrl ||
        ''
      ).trim();
      let autoSync = Boolean(
        staffSheetsConfig.sheetsAutoSync || privateSettings.sheetsAutoSync
      );

      if (!webhookUrl || !autoSync) {
        try {
          const staffSnap = await getDoc(doc(db, 'staffIntegrations', 'sheets'));
          if (staffSnap.exists()) {
            const d = staffSnap.data() as Partial<StaffSheetsConfig>;
            if (d.sheetsWebhookUrl) webhookUrl = d.sheetsWebhookUrl.trim();
            if (typeof d.sheetsAutoSync === 'boolean') autoSync = d.sheetsAutoSync;
          }
          if (!webhookUrl && isAdmin) {
            const privSnap = await getDoc(doc(db, 'privateSettings', 'default'));
            if (privSnap.exists()) {
              const p = privSnap.data() as Partial<PrivateSettings>;
              if (p.sheetsWebhookUrl) webhookUrl = p.sheetsWebhookUrl.trim();
              if (typeof p.sheetsAutoSync === 'boolean') autoSync = p.sheetsAutoSync;
            }
          }
        } catch {
          // Abaikan bila gagal fallback
        }
      }

      if (!webhookUrl) {
        const msg =
          'URL Google Sheets belum diisi. Simpan URL Web App di menu Pengaturan terlebih dahulu.';
        if (bmhpPayload.force && !bmhpPayload.silent) {
          showToast(msg, 'info');
        }
        return { ok: false, updated: false, error: msg };
      }

      if (!bmhpPayload.force && !autoSync) {
        return { ok: false, updated: false };
      }

      const postBmhp = async (forceRefreshToken: boolean) => {
        const token = auth.currentUser
          ? await auth.currentUser.getIdToken(forceRefreshToken)
          : '';
        return fetch('/api/sheets/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            webhookUrl,
            target: 'bmhp',
            bmhpRow: {
              movementId: bmhpPayload.movementId,
              date: bmhpPayload.date || new Date().toLocaleString('id-ID'),
              bmhpName: bmhpPayload.bmhpName,
              bmhpType: bmhpPayload.bmhpType === 'kemasan' ? 'Kemasan' : 'Bahan Baku',
              reason:
                bmhpPayload.reason === 'restock'
                  ? 'Restock'
                  : bmhpPayload.reason === 'produksi'
                    ? 'Produksi'
                    : 'Koreksi',
              delta: bmhpPayload.delta,
              unit: bmhpPayload.unit,
              stockAfter: bmhpPayload.stockAfter,
              note: bmhpPayload.note,
              staffName: bmhpPayload.staffName || activeUserName,
            },
          }),
        });
      };

      try {
        let res = await postBmhp(false);
        if ((res.status === 401 || res.status === 403) && auth.currentUser) {
          res = await postBmhp(true);
        }
        const json = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          updated?: boolean;
          sheet?: string;
          error?: string;
        };
        if (!res.ok || json.ok === false) {
          const errMsg =
            json.error || `Gagal mengirim riwayat BMHP ke Google Sheets (HTTP ${res.status}).`;
          if (!bmhpPayload.silent) {
            showToast(errMsg, 'error');
          }
          return { ok: false, updated: false, error: errMsg };
        }
        if (json.sheet && json.sheet !== 'Riwayat BMHP') {
          const mismatchMsg =
            'Deployment Google Apps Script masih versi lama (tab "Riwayat BMHP" belum dikenali). Perbarui Kode.gs lalu pilih Deploy → Kelola deployment → Edit → Versi Baru → Terapkan.';
          if (!bmhpPayload.silent) {
            showToast(mismatchMsg, 'error');
          }
          return { ok: false, updated: false, error: mismatchMsg, sheet: json.sheet };
        }
        if (!json.sheet) {
          const legacyMsg =
            'Deployment Google Apps Script belum diperbarui ke versi terbaru yang mendukung tab "Riwayat BMHP". Salin ulang kode di menu Pengaturan lalu Deploy → Kelola deployment → Edit → Versi Baru → Terapkan.';
          if (!bmhpPayload.silent) {
            showToast(legacyMsg, 'error');
          }
          return { ok: false, updated: false, error: legacyMsg };
        }
        const isUpdated = Boolean(json?.updated);
        if (isUpdated && !bmhpPayload.silent) {
          setSheetDuplicateNotice({
            orderNumber: bmhpPayload.movementId,
            source: 'Riwayat BMHP',
          });
        }
        return { ok: true, updated: isUpdated, sheet: json.sheet };
      } catch (err: unknown) {
        const errMsg =
          err instanceof Error
            ? `Sinkronisasi Riwayat BMHP gagal: ${err.message}`
            : 'Sinkronisasi Riwayat BMHP ke Google Sheets sedang terganggu.';
        if (!bmhpPayload.silent) {
          showToast(errMsg, 'error');
        }
        return { ok: false, updated: false, error: errMsg };
      }
    },
    [
      activeUserName,
      isAdmin,
      isAdminKasir,
      privateSettings.sheetsAutoSync,
      privateSettings.sheetsWebhookUrl,
      showToast,
      staffSheetsConfig.sheetsAutoSync,
      staffSheetsConfig.sheetsWebhookUrl,
    ]
  );

  const handleManualSyncBmhpToSheets = async (
    m: BmhpMovement,
    options?: { silent?: boolean }
  ): Promise<{ ok: boolean; updated: boolean; error?: string; sheet?: string }> => {
    const matchedItem = bmhpItems.find((b) => b.id === m.bmhpId);
    const res = await syncBmhpMovementToSheets({
      movementId: m.id,
      bmhpName: m.bmhpName,
      bmhpType: matchedItem?.type,
      reason: m.reason,
      delta: m.delta,
      unit: m.unit,
      stockAfter: matchedItem?.stock,
      note: m.note,
      staffName: activeUserName,
      date: m.createdAt?.toDate ? m.createdAt.toDate().toLocaleString('id-ID') : undefined,
      force: true,
      silent: options?.silent,
    });
    if (res.ok && !res.updated && !options?.silent) {
      showToast(`Log BMHP "${m.bmhpName}" berhasil dikirim ke sheet Riwayat BMHP!`);
    }
    return res;
  };

  // Auto-backfill profitPending transactions whenever Admin / Admin Kasir opens the panel
  useEffect(() => {
    if (!authReady || !isAdminKasir) return;
    if (Object.keys(costs).length === 0) return;

    const pendingTxs = transactions.filter(
      (t) => t.profitPending === true && !backfillingTxIdsRef.current.has(t.id)
    );
    if (pendingTxs.length === 0) return;

    pendingTxs.forEach((t) => {
      backfillingTxIdsRef.current.add(t.id);
      const calcProfit = Math.round(
        t.items.reduce((sum, it) => {
          const hpp = costs[it.productId]?.hpp ?? Math.round(it.price * 0.6);
          return sum + (it.price - hpp) * it.qty;
        }, 0)
      );

      void updateDoc(doc(db, 'transactions', t.id), {
        estimatedProfit: calcProfit,
        profitPending: false,
      })
        .then(() =>
          syncTransactionToSheets({
            orderNumber: t.orderNumber,
            source: t.source === 'online' ? 'Online' : 'POS',
            customerName: t.customerName,
            items: t.items,
            paymentMethod: t.paymentMethod,
            total: t.total,
            estimatedProfit: calcProfit,
            staffName: t.staffName || '',
            date: t.createdAt?.toDate ? t.createdAt.toDate().toLocaleString('id-ID') : undefined,
            mode: 'update_profit',
            silent: true,
          })
        )
        .catch(() => {
          backfillingTxIdsRef.current.delete(t.id);
        });
    });
  }, [authReady, isAdminKasir, costs, transactions, syncTransactionToSheets]);

  // Handlers: Public Online Order Submission (Non-COD + Map Pin + Shipping Breakdown)
  const handleSubmitOnlineOrder = async (payload: {
    customerName: string;
    customerPhone: string;
    deliveryType: DeliveryType;
    address: string;
    note: string;
    paymentMethod: OnlinePaymentMethod;
    items: OrderItem[];
    subtotal: number;
    shippingFee: number;
    shippingZone: string;
    shippingConfirmed: boolean;
    deliveryLat?: number;
    deliveryLng?: number;
    distanceKm?: number;
    total: number;
  }): Promise<{ orderNumber: string; total: number } | null> => {
    const orderId = slugId('ord');
    const notifId = slugId('notif');
    const orderNumber = `BN-ONL-${String(Date.now()).slice(-6)}`;
    try {
      const batch = writeBatch(db);
      const orderDoc: Record<string, unknown> = {
        orderNumber,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        deliveryType: payload.deliveryType,
        address: payload.address,
        note: payload.note,
        items: payload.items,
        subtotal: payload.subtotal,
        shippingFee: payload.shippingFee,
        shippingZone: payload.shippingZone,
        shippingConfirmed: payload.shippingConfirmed,
        total: payload.total,
        paymentMethod: payload.paymentMethod,
        status: 'pending',
        stockDeducted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (typeof payload.deliveryLat === 'number' && Number.isFinite(payload.deliveryLat)) {
        orderDoc.deliveryLat = payload.deliveryLat;
      }
      if (typeof payload.deliveryLng === 'number' && Number.isFinite(payload.deliveryLng)) {
        orderDoc.deliveryLng = payload.deliveryLng;
      }
      if (typeof payload.distanceKm === 'number' && Number.isFinite(payload.distanceKm)) {
        orderDoc.distanceKm = payload.distanceKm;
      }

      batch.set(doc(db, 'orders', orderId), orderDoc);
      batch.set(doc(db, 'publicOrderTracking', orderNumber), {
        orderId,
        orderNumber,
        status: 'pending',
        deliveryType: payload.deliveryType,
        paymentMethod: payload.paymentMethod,
        items: payload.items,
        subtotal: payload.subtotal,
        shippingFee: payload.shippingFee,
        shippingConfirmed: payload.shippingConfirmed,
        total: payload.total,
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
        readBy: [],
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

  // Handlers: Staff adjust real shipping fee on online order
  const handleUpdateOrderShippingFee = async (order: OnlineOrder, realShippingFee: number) => {
    const subtotal =
      order.subtotal ?? order.items.reduce((s, it) => s + it.price * it.qty, 0);
    const nextTotal = subtotal + realShippingFee;
    try {
      await runTransaction(db, async (tx) => {
        const trackingRef = doc(db, 'publicOrderTracking', order.orderNumber);
        const trackingSnap = await tx.get(trackingRef);

        tx.update(doc(db, 'orders', order.id), {
          shippingFee: realShippingFee,
          total: nextTotal,
          shippingConfirmed: true,
          updatedAt: serverTimestamp(),
        });

        if (trackingSnap.exists()) {
          tx.update(trackingRef, {
            shippingFee: realShippingFee,
            total: nextTotal,
            shippingConfirmed: true,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(trackingRef, {
            orderId: order.id,
            orderNumber: order.orderNumber,
            status: order.status,
            deliveryType: order.deliveryType,
            paymentMethod: order.paymentMethod,
            items: order.items,
            subtotal,
            shippingFee: realShippingFee,
            shippingConfirmed: true,
            total: nextTotal,
            createdAt: order.createdAt ?? serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      });
      showToast(`Ongkir pesanan #${order.orderNumber} diperbarui ke ${formatRp(realShippingFee)}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  // Handlers: Staff Update Online Order Status (including concurrency lock, staff attribution & stock restoration)
  const handleUpdateOrderStatus = async (order: OnlineOrder, nextStatus: OrderStatus) => {
    if (orderActionLockRef.current.has(order.id)) return;
    orderActionLockRef.current.add(order.id);

    try {
      const lowAlerts: Array<{ prod: PublicProduct; nextStock: number }> = [];
      let completedProfit = 0;
      let txRecorded = false;
      let stockRestored = false;

      await runTransaction(db, async (tx) => {
        const orderRef = doc(db, 'orders', order.id);
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists()) {
          throw new Error(
            `ORDER_CONFLICT:Pesanan #${order.orderNumber} tidak ditemukan atau sudah dihapus.`
          );
        }

        const liveOrderData = orderSnap.data() as Partial<OnlineOrder>;
        const currentStatus = (liveOrderData.status ?? order.status) as OrderStatus;

        if (currentStatus === 'completed') {
          const byWho =
            liveOrderData.completedByName || liveOrderData.updatedByName || 'petugas lain';
          throw new Error(
            `ORDER_CONFLICT:Pesanan #${order.orderNumber} sudah diselesaikan oleh ${byWho}.`
          );
        }
        if (currentStatus === 'cancelled') {
          const byWho = liveOrderData.updatedByName || 'petugas lain';
          throw new Error(
            `ORDER_CONFLICT:Pesanan #${order.orderNumber} sudah dibatalkan oleh ${byWho}.`
          );
        }
        if (currentStatus === nextStatus) {
          const byWho = liveOrderData.updatedByName || 'petugas lain';
          throw new Error(
            `ORDER_CONFLICT:Status pesanan #${order.orderNumber} baru saja diperbarui oleh ${byWho}.`
          );
        }

        const isValidTransition =
          (nextStatus === 'processing' && currentStatus === 'pending') ||
          (nextStatus === 'ready' && currentStatus === 'processing') ||
          (nextStatus === 'completed' &&
            (currentStatus === 'processing' || currentStatus === 'ready')) ||
          (nextStatus === 'cancelled' &&
            (currentStatus === 'pending' ||
              currentStatus === 'processing' ||
              currentStatus === 'ready'));

        if (!isValidTransition) {
          const byWho = liveOrderData.updatedByName || 'petugas lain';
          throw new Error(
            `ORDER_CONFLICT:Status pesanan #${order.orderNumber} sudah diubah menjadi "${currentStatus}" oleh ${byWho}.`
          );
        }

        const currentStockDeducted = Boolean(
          liveOrderData.stockDeducted ?? order.stockDeducted
        );

        const shouldDeduct =
          !currentStockDeducted &&
          (nextStatus === 'processing' || nextStatus === 'ready' || nextStatus === 'completed');
        const shouldRestore = currentStockDeducted && nextStatus === 'cancelled';
        const shouldRecordTx = nextStatus === 'completed';

        const trackingRef = doc(db, 'publicOrderTracking', order.orderNumber);
        const trackingSnap = await tx.get(trackingRef);
        const prodSnaps =
          shouldDeduct || shouldRestore
            ? await Promise.all(
                order.items.map((it) => tx.get(doc(db, 'publicProducts', it.productId)))
              )
            : [];

        if (shouldDeduct) {
          prodSnaps.forEach((snap, idx) => {
            const it = order.items[idx];
            if (!snap.exists()) return;
            const data = snap.data() as Omit<PublicProduct, 'id'>;
            const nextStock = Math.max(0, (data.stock || 0) - it.qty);
            const nextSold = (data.sold || 0) + it.qty;
            tx.update(doc(db, 'publicProducts', it.productId), {
              stock: nextStock,
              sold: nextSold,
              updatedAt: serverTimestamp(),
            });
            if (nextStock <= data.lowStockThreshold) {
              lowAlerts.push({ prod: { id: it.productId, ...data }, nextStock });
            }
          });
        } else if (shouldRestore) {
          prodSnaps.forEach((snap, idx) => {
            const it = order.items[idx];
            if (!snap.exists()) return;
            const data = snap.data() as Omit<PublicProduct, 'id'>;
            const restoredStock = (data.stock || 0) + it.qty;
            const restoredSold = Math.max(0, (data.sold || 0) - it.qty);
            tx.update(doc(db, 'publicProducts', it.productId), {
              stock: restoredStock,
              sold: restoredSold,
              updatedAt: serverTimestamp(),
            });
          });
          stockRestored = true;
        }

        if (shouldRecordTx) {
          let estProfit = 0;
          if (isAdminKasir) {
            order.items.forEach((it) => {
              const hpp = costs[it.productId]?.hpp ?? Math.round(it.price * 0.6);
              estProfit += (it.price - hpp) * it.qty;
            });
          }
          completedProfit = isAdminKasir ? Math.round(estProfit) : 0;
          tx.set(doc(db, 'transactions', `tx_onl_${order.id}`), {
            orderNumber: order.orderNumber,
            source: 'online',
            customerName: order.customerName,
            items: order.items,
            total: order.total,
            estimatedProfit: completedProfit,
            profitPending: !isAdminKasir,
            paymentMethod: order.paymentMethod,
            staffName: activeUserName,
            staffEmail: activeUserEmail,
            staffRole: userRole || 'kasir',
            createdAt: serverTimestamp(),
          });
          txRecorded = true;
        }

        const orderUpdatePayload: Record<string, unknown> = {
          status: nextStatus,
          stockDeducted: shouldRestore ? false : currentStockDeducted || shouldDeduct,
          updatedByName: activeUserName,
          updatedByEmail: activeUserEmail,
          updatedAt: serverTimestamp(),
        };
        if (nextStatus === 'completed') {
          orderUpdatePayload.completedByName = activeUserName;
          orderUpdatePayload.completedByEmail = activeUserEmail;
          orderUpdatePayload.completedByRole = userRole || 'kasir';
        }
        tx.update(orderRef, orderUpdatePayload);

        if (trackingSnap.exists()) {
          tx.update(trackingRef, {
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
        } else {
          const fallbackSubtotal =
            order.subtotal ?? order.items.reduce((s, it) => s + it.price * it.qty, 0);
          tx.set(trackingRef, {
            orderId: order.id,
            orderNumber: order.orderNumber,
            status: nextStatus,
            deliveryType: order.deliveryType,
            paymentMethod: order.paymentMethod,
            items: order.items,
            subtotal: fallbackSubtotal,
            shippingFee: order.shippingFee ?? 0,
            shippingConfirmed: Boolean(order.shippingConfirmed),
            total: order.total,
            createdAt: order.createdAt ?? serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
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

      if (txRecorded) {
        void syncTransactionToSheets({
          orderNumber: order.orderNumber,
          source: 'Online',
          customerName: order.customerName,
          items: order.items,
          paymentMethod: order.paymentMethod,
          total: order.total,
          estimatedProfit: completedProfit,
          staffName: activeUserName,
          computeProfitOnServer: !isAdminKasir,
        });
      }

      showToast(
        stockRestored
          ? `Pesanan #${order.orderNumber} dibatalkan & stok produk dikembalikan otomatis.`
          : nextStatus === 'completed'
            ? `Pesanan #${order.orderNumber} selesai & dicatat atas nama ${activeUserName}.`
            : `Status pesanan #${order.orderNumber} diperbarui.`
      );
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('ORDER_CONFLICT:')) {
        showToast(err.message.replace('ORDER_CONFLICT:', ''), 'info');
        return;
      }
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      orderActionLockRef.current.delete(order.id);
    }
  };

  const handleManualSyncOrderToSheets = async (order: OnlineOrder) => {
    let estProfit = 0;
    if (isAdminKasir) {
      order.items.forEach((it) => {
        const hpp = costs[it.productId]?.hpp ?? Math.round(it.price * 0.6);
        estProfit += (it.price - hpp) * it.qty;
      });
    }
    const res = await syncTransactionToSheets({
      orderNumber: order.orderNumber,
      source: 'Online',
      customerName: order.customerName,
      items: order.items,
      paymentMethod: order.paymentMethod,
      total: order.total,
      estimatedProfit: isAdminKasir ? Math.round(estProfit) : 0,
      staffName: order.completedByName || order.updatedByName || '',
      date: order.createdAt?.toDate ? order.createdAt.toDate().toLocaleString('id-ID') : undefined,
      computeProfitOnServer: !isAdminKasir,
      force: true,
    });
    if (res.ok && !res.updated) {
      showToast(`Pesanan #${order.orderNumber} berhasil dikirim ke Google Sheets!`);
    }
  };

  const handleManualSyncTxToSheets = async (t: TransactionRecord) => {
    const calcProfit =
      t.profitPending && isAdminKasir && Object.keys(costs).length > 0
        ? Math.round(
            t.items.reduce((sum, it) => {
              const hpp = costs[it.productId]?.hpp ?? Math.round(it.price * 0.6);
              return sum + (it.price - hpp) * it.qty;
            }, 0)
          )
        : t.estimatedProfit;
    const res = await syncTransactionToSheets({
      orderNumber: t.orderNumber,
      source: t.source === 'online' ? 'Online' : 'POS',
      customerName: t.customerName,
      items: t.items,
      paymentMethod: t.paymentMethod,
      total: t.total,
      estimatedProfit: calcProfit,
      staffName: t.staffName || '',
      date: t.createdAt?.toDate ? t.createdAt.toDate().toLocaleString('id-ID') : undefined,
      force: true,
    });
    if (res.ok && !res.updated) {
      showToast(`Transaksi #${t.orderNumber} berhasil dikirim ke Google Sheets!`);
    }
  };

  const handleDeleteTransactions = async (
    txList: TransactionRecord[],
    restoreStock: boolean
  ) => {
    if (!isAdminKasir || txList.length === 0) return;
    try {
      let restoredProductOps = 0;
      const chunkSize = 40;
      for (let start = 0; start < txList.length; start += chunkSize) {
        const chunk = txList.slice(start, start + chunkSize);
        await runTransaction(db, async (trx) => {
          const linkedOrderRefs = restoreStock
            ? chunk
                .filter((t) => t.source === 'online')
                .map((t) => ({
                  txId: t.id,
                  order: orders.find((o) => o.orderNumber === t.orderNumber) || null,
                }))
                .filter((pair): pair is { txId: string; order: OnlineOrder } => Boolean(pair.order))
            : [];

          const uniqueOrderById = new Map<string, OnlineOrder>();
          linkedOrderRefs.forEach(({ order }) => uniqueOrderById.set(order.id, order));
          const uniqueOrders = Array.from(uniqueOrderById.values());

          const uniqueProductIds = restoreStock
            ? Array.from(
                new Set(
                  chunk.flatMap((t) =>
                    (t.items || []).map((it) => it.productId).filter(Boolean)
                  )
                )
              )
            : [];

          const [orderSnaps, prodSnaps] = await Promise.all([
            Promise.all(uniqueOrders.map((o) => trx.get(doc(db, 'orders', o.id)))),
            Promise.all(uniqueProductIds.map((pid) => trx.get(doc(db, 'publicProducts', pid)))),
          ]);

          const orderSnapMap = new Map<string, { refId: string; stockDeducted: boolean }>();
          orderSnaps.forEach((snap, idx) => {
            const ord = uniqueOrders[idx];
            if (snap.exists()) {
              const data = snap.data() as Partial<OnlineOrder>;
              orderSnapMap.set(ord.orderNumber, {
                refId: ord.id,
                stockDeducted: Boolean(data.stockDeducted),
              });
            }
          });

          if (restoreStock) {
            const restoreQtyMap = new Map<string, number>();
            const ordersToUnmark = new Set<string>();

            chunk.forEach((t) => {
              let allowRestoreForTx = t.source === 'pos';
              if (t.source === 'online') {
                const linked = orderSnapMap.get(t.orderNumber);
                if (linked && linked.stockDeducted) {
                  allowRestoreForTx = true;
                  ordersToUnmark.add(linked.refId);
                }
              }
              if (allowRestoreForTx) {
                (t.items || []).forEach((it) => {
                  if (!it.productId || !it.qty) return;
                  restoreQtyMap.set(
                    it.productId,
                    (restoreQtyMap.get(it.productId) ?? 0) + it.qty
                  );
                });
              }
            });

            prodSnaps.forEach((snap, idx) => {
              const pid = uniqueProductIds[idx];
              const deltaQty = restoreQtyMap.get(pid) ?? 0;
              if (!snap.exists() || deltaQty <= 0) return;
              const data = snap.data() as Omit<PublicProduct, 'id'>;
              trx.update(doc(db, 'publicProducts', pid), {
                stock: (data.stock || 0) + deltaQty,
                sold: Math.max(0, (data.sold || 0) - deltaQty),
                updatedAt: serverTimestamp(),
              });
              restoredProductOps += 1;
            });

            ordersToUnmark.forEach((orderId) => {
              trx.update(doc(db, 'orders', orderId), {
                stockDeducted: false,
                updatedAt: serverTimestamp(),
              });
            });
          }

          chunk.forEach((t) => {
            trx.delete(doc(db, 'transactions', t.id));
          });
        });
      }

      showToast(
        restoreStock && restoredProductOps > 0
          ? `${txList.length} riwayat transaksi dihapus & stok produk terkait berhasil dikembalikan.`
          : `${txList.length} riwayat transaksi berhasil dihapus dari log aplikasi.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'transactions');
    }
  };

  const handleDeleteOrders = async (
    orderList: OnlineOrder[],
    restoreStock: boolean
  ) => {
    if (!isAdminKasir || orderList.length === 0) return;
    try {
      let restoredProductOps = 0;
      const chunkSize = 40;
      for (let start = 0; start < orderList.length; start += chunkSize) {
        const chunk = orderList.slice(start, start + chunkSize);
        await runTransaction(db, async (trx) => {
          const uniqueProductIds = restoreStock
            ? Array.from(
                new Set(
                  chunk.flatMap((o) =>
                    (o.items || []).map((it) => it.productId).filter(Boolean)
                  )
                )
              )
            : [];

          const [orderSnaps, prodSnaps] = await Promise.all([
            Promise.all(chunk.map((o) => trx.get(doc(db, 'orders', o.id)))),
            Promise.all(uniqueProductIds.map((pid) => trx.get(doc(db, 'publicProducts', pid)))),
          ]);

          if (restoreStock) {
            const restoreQtyMap = new Map<string, number>();
            chunk.forEach((o, idx) => {
              const snap = orderSnaps[idx];
              if (!snap.exists()) return;
              const data = snap.data() as Partial<OnlineOrder>;
              if (data.stockDeducted === true) {
                (o.items || []).forEach((it) => {
                  if (!it.productId || !it.qty) return;
                  restoreQtyMap.set(
                    it.productId,
                    (restoreQtyMap.get(it.productId) ?? 0) + it.qty
                  );
                });
              }
            });

            prodSnaps.forEach((snap, idx) => {
              const pid = uniqueProductIds[idx];
              const deltaQty = restoreQtyMap.get(pid) ?? 0;
              if (!snap.exists() || deltaQty <= 0) return;
              const data = snap.data() as Omit<PublicProduct, 'id'>;
              trx.update(doc(db, 'publicProducts', pid), {
                stock: (data.stock || 0) + deltaQty,
                sold: Math.max(0, (data.sold || 0) - deltaQty),
                updatedAt: serverTimestamp(),
              });
              restoredProductOps += 1;
            });
          }

          chunk.forEach((o) => {
            trx.delete(doc(db, 'orders', o.id));
            if (o.orderNumber) {
              trx.delete(doc(db, 'publicOrderTracking', o.orderNumber));
            }
          });
        });
      }

      showToast(
        restoreStock && restoredProductOps > 0
          ? `${orderList.length} pesanan online dihapus & stok produk yang sempat terpotong dikembalikan.`
          : `${orderList.length} pesanan online berhasil dihapus.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'orders');
    }
  };

  // Handlers: Settings (Admin only)
  const handleSaveSettings = async (
    pub: Omit<PublicStoreConfig, 'updatedAt'>,
    priv: Omit<PrivateSettings, 'updatedAt'>
  ) => {
    try {
      const cleanWebhook = (priv.sheetsWebhookUrl || '').trim();
      const batch = writeBatch(db);
      batch.set(doc(db, 'publicStoreConfig', 'default'), {
        ...pub,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'privateSettings', 'default'), {
        ...priv,
        sheetsWebhookUrl: cleanWebhook,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'staffIntegrations', 'sheets'), {
        sheetsWebhookUrl: cleanWebhook,
        sheetsAutoSync: Boolean(priv.sheetsAutoSync),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showToast('Pengaturan toko berhasil disimpan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'storeSettings');
    }
  };

  const quotaBanner = mapsQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm print:hidden">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  // Public Storefront view
  if (viewMode === 'storefront') {
    return (
      <>
        {quotaBanner}
        <StorefrontView
          config={publicConfig}
          products={publicProducts}
          loading={publicLoading}
          initialTrackOrder={initialTrackOrder}
          onSubmitOrder={handleSubmitOnlineOrder}
          onBackToAdmin={() => switchMode('admin')}
        />
      </>
    );
  }

  // Auth loading
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FDFBF7] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <StoreLogo
            src={publicConfig.storeLogoUrl}
            alt={publicConfig.storeName}
            className="w-12 h-12 rounded-2xl mx-auto"
          />
          <p className="text-sm text-[#6B5B53]">Menyiapkan {publicConfig.storeName}...</p>
        </div>
      </div>
    );
  }

  // Staff / Owner Sign-in gate
  if (!user || !userRole) {
    return (
      <div className="min-h-screen bg-[#FDFBF7] grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-6 hidden lg:block relative overflow-hidden">
          <img
            src={publicConfig.storeImageUrl || BAKERY_ASSETS.hero}
            alt={`${publicConfig.storeName} Cookies dan Puding`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#231A16]/85 via-[#231A16]/35 to-transparent flex flex-col justify-end p-12 text-white">
            <h2 className="font-display text-4xl font-semibold leading-tight max-w-md text-balance">
              Kelola dapur, kasir, stok bahan, dan pesanan online dari satu tempat.
            </h2>
            <p className="text-sm text-white/80 mt-3 max-w-md">
              Akses aman sesuai peran: Admin (Pemilik), Admin Kasir, dan Kasir.
            </p>
          </div>
        </div>

        <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-12">
          <div className="max-w-sm w-full space-y-7">
            <div className="space-y-2">
              <StoreLogo
                src={publicConfig.storeLogoUrl}
                alt={publicConfig.storeName}
                className="w-14 h-14 rounded-2xl"
              />
              <h1 className="font-display text-3xl font-bold text-[#231A16] tracking-tight pt-1">
                {publicConfig.storeName}
              </h1>
              <p className="text-sm text-[#6B5B53] leading-relaxed">
                Masuk dengan akun Google yang terdaftar sebagai Pemilik (Admin), Admin Kasir, atau Kasir toko.
              </p>
            </div>

            {user && !userRole && (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-[#9F1239] space-y-1.5">
                {authErrorMsg === 'missing_email' ? (
                  <>
                    <p className="font-semibold">Alamat Email Tidak Terbaca dari Google</p>
                    <p>
                      Akun Google ini tidak mengirimkan alamat email ke sistem (biasanya terjadi karena akun pernah dibuat saat pengaturan Firebase Auth mengizinkan duplikasi email). Minta pemilik menghapus akun bertanda <b>&ldquo;-&rdquo;</b> di <strong>Firebase Console → Authentication → Users</strong>, aktifkan <strong>One account per email address</strong> di tab <strong>Settings → User account linking</strong>, lalu coba masuk ulang.
                    </p>
                  </>
                ) : authErrorMsg === 'inactive_member' ? (
                  <>
                    <p className="font-semibold">Akun Tim Sedang Nonaktif</p>
                    <p>
                      Akun <b>{resolvedEmail}</b> saat ini dinonaktifkan. Minta pemilik ({OWNER_EMAIL}) mengaktifkan kembali akses Anda di menu <strong>Pengaturan → Kelola Tim</strong>.
                    </p>
                  </>
                ) : authErrorMsg === 'lookup_failed' ? (
                  <>
                    <p className="font-semibold">Gagal Memeriksa Hak Akses Akun</p>
                    <p>
                      Tidak dapat membaca izin untuk <b>{resolvedEmail || 'akun ini'}</b>. Pastikan koneksi stabil lalu klik <strong>Ganti Akun Google</strong> dan masuk kembali.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-semibold">Akun Belum Terdaftar di Tim Toko</p>
                    <p>
                      Akun <b>{resolvedEmail || user.email || '(tanpa email)'}</b> belum diberi akses tim. Minta pemilik ({OWNER_EMAIL}) menambahkan email Anda melalui menu <strong>Pengaturan → Kelola Tim</strong>, atau buka Katalog Online Publik.
                    </p>
                  </>
                )}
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
                  {authBusy ? 'Membuka Login...' : 'Masuk dengan Google (Tim Toko)'}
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

  const allNavItems: Array<{
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
    roles: UserRole[];
  }> = [
    { id: 'dashboard', label: 'Dashboard KPI', icon: LayoutDashboard, roles: ['admin', 'admin_kasir'] },
    { id: 'hpp', label: 'Kalkulator HPP', icon: Calculator, roles: ['admin', 'admin_kasir'] },
    { id: 'stock', label: 'Stok & BMHP', icon: Boxes, count: lowStockAlertCount, roles: ['admin', 'admin_kasir'] },
    { id: 'pos', label: 'Katalog & POS', icon: CreditCard, roles: ['admin', 'admin_kasir', 'kasir'] },
    { id: 'orders', label: 'Pesanan Online', icon: ShoppingBag, count: pendingOnlineCount, roles: ['admin', 'admin_kasir', 'kasir'] },
    { id: 'ai', label: 'AI Flyer & Konten', icon: Sparkles, roles: ['admin', 'admin_kasir'] },
    { id: 'settings', label: 'Pengaturan', icon: Settings, roles: ['admin'] },
  ];

  const navItems = allNavItems.filter((item) => item.roles.includes(userRole));
  const activeLabel = navItems.find((n) => n.id === activeTab)?.label ?? navItems[0]?.label ?? 'BuyaNoor';

  return (
    <div className="min-h-screen bg-[#FDFBF7] flex flex-col">
      {quotaBanner}

      <div className="flex-1 flex flex-col md:landscape:flex-row lg:flex-row">
        {/* Sidebar Desktop & Tablet Landscape */}
        <aside className="hidden md:landscape:flex lg:flex md:landscape:flex-col lg:flex-col md:landscape:w-56 lg:w-64 md:landscape:shrink-0 lg:shrink-0 md:landscape:sticky lg:sticky md:landscape:top-0 lg:top-0 md:landscape:h-screen lg:h-screen bg-white border-r border-[#EAE0D2] md:landscape:p-4 lg:p-4 print:hidden">
          <div className="flex items-center gap-3 pb-4 border-b border-[#F3ECE1]">
            <StoreLogo
              src={publicConfig.storeLogoUrl}
              alt={publicConfig.storeName}
              className="w-10 h-10 rounded-xl"
            />
            <div className="min-w-0">
              <span className="block font-display text-lg font-bold text-[#231A16] truncate leading-tight">
                {publicConfig.storeName}
              </span>
              <span className="block text-[11px] font-semibold text-[#231A16] truncate mt-0.5">
                {activeUserName}
              </span>
              <span className="block text-[10px] font-medium text-[#9C5312] truncate">
                {ROLE_LABEL[userRole]}
              </span>
            </div>
          </div>

          <nav className="flex-1 py-3 space-y-0.5 overflow-y-auto" aria-label="Navigasi Utama">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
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

          <div className="pt-3 border-t border-[#F3ECE1] space-y-1.5">
            <button
              type="button"
              onClick={() => switchMode('storefront')}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl border border-[#EAE0D2] hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] transition-colors cursor-pointer"
            >
              <Store className="w-4 h-4 text-[#C26D1F]" />
              Lihat Katalog Online
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#6B5B53] hover:text-[#B91C1C] hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="truncate">Keluar ({activeUserName})</span>
            </button>
          </div>
        </aside>

        {/* Main Wrapper */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Bar Ringkas */}
          <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-sm border-b border-[#EAE0D2] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 print:hidden">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="md:landscape:hidden lg:hidden flex items-center gap-2.5 min-w-0">
                <StoreLogo
                  src={publicConfig.storeLogoUrl}
                  alt={publicConfig.storeName}
                  className="w-8 h-8 rounded-lg"
                />
                <div className="min-w-0">
                  <span className="block font-display text-base font-bold text-[#231A16] truncate leading-tight">
                    {publicConfig.storeName}
                  </span>
                  <span className="block text-[10px] font-medium text-[#9C5312] truncate">
                    {activeUserName} · {ROLE_LABEL[userRole]}
                  </span>
                </div>
              </div>
              <span className="hidden md:landscape:inline lg:inline text-sm text-[#6B5B53] whitespace-nowrap">
                {publicConfig.storeName} <span className="mx-1.5 text-[#D8CBB8]">/</span>{' '}
                <span className="font-semibold text-[#231A16]">{activeLabel}</span>
              </span>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <span className="hidden md:landscape:inline-flex lg:inline-flex items-center gap-1.5 text-xs text-[#6B5B53] whitespace-nowrap pr-1">
                <strong className="font-semibold text-[#231A16]">{activeUserName}</strong>
                <span aria-hidden="true">·</span>
                <span className="text-[#9C5312] font-medium">{ROLE_LABEL[userRole]}</span>
              </span>
              <button
                type="button"
                onClick={() => switchMode('storefront')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer whitespace-nowrap"
              >
                <Store className="w-3.5 h-3.5 text-[#C26D1F]" />
                Toko Online
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="md:landscape:hidden lg:hidden p-2 rounded-xl border border-[#EAE0D2] text-[#6B5B53] hover:text-[#B91C1C] cursor-pointer"
                aria-label="Keluar"
              >
                <LogOut className="w-4 h-4" />
              </button>
              <NotificationBell
                notifications={notifications}
                userRole={userRole}
                currentEmailKey={currentUserEmailKey}
                canDelete={isAdminKasir}
                onMarkRead={handleMarkNotifRead}
                onMarkAllRead={handleMarkAllNotifRead}
                onDelete={handleDeleteNotif}
                onClearRead={handleClearReadNotifs}
                onNavigate={handleNotifNavigate}
              />
            </div>
          </header>

          {/* Navigasi horizontal portrait/mobile */}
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
            {activeTab === 'dashboard' && isAdminKasir && (
              <DashboardView
                storeName={publicConfig.storeName}
                storeImageUrl={publicConfig.storeImageUrl}
                categories={activeCategories}
                products={products}
                costs={costs}
                bmhpItems={bmhpItems}
                orders={orders}
                transactions={transactions}
                txLimit={txLimit}
                canDelete={isAdminKasir}
                onLoadMoreTransactions={() => setTxLimit((prev) => prev + 100)}
                onSyncTxToSheets={handleManualSyncTxToSheets}
                onDeleteTransactions={handleDeleteTransactions}
                onOpenReceipt={(r) => setActiveReceipt(r)}
                onNavigateTab={(tab, sub) => {
                  setActiveTab(tab);
                  if (sub) setStockSubTab(sub);
                }}
                onOpenStorefront={() => switchMode('storefront')}
                onSeedDemo={handleSeedDemo}
                seeding={seeding}
              />
            )}

            {activeTab === 'hpp' && isAdminKasir && (
              <HppCalculatorView
                storeName={publicConfig.storeName}
                categories={activeCategories}
                bmhpItems={bmhpItems}
                savedDraft={hppDraft}
                recipes={hppRecipes}
                recipesLoading={hppRecipesLoading}
                onSaveDraft={handleSaveHppDraft}
                onSaveRecipe={handleSaveHppRecipe}
                onUpdateRecipeMeta={handleUpdateHppRecipeMeta}
                onDuplicateRecipe={handleDuplicateHppRecipe}
                onDeleteRecipe={handleDeleteHppRecipe}
                onSaveBatchToCatalog={handleSaveBatchToCatalog}
                onSendToFlyer={(payload) => {
                  setFlyerSeed(payload);
                  setActiveTab('ai');
                }}
                onNotify={showToast}
              />
            )}

            {activeTab === 'stock' && isAdminKasir && (
              <InventoryView
                subTab={stockSubTab}
                onChangeSubTab={setStockSubTab}
                categories={activeCategories}
                products={products}
                costs={costs}
                bmhpItems={bmhpItems}
                bmhpMovements={bmhpMovements}
                bmhpLimit={bmhpLimit}
                isAdminKasir={isAdminKasir}
                onLoadMoreBmhpMovements={() => setBmhpLimit((prev) => prev + 100)}
                onSyncBmhpToSheets={handleManualSyncBmhpToSheets}
                onAddCategory={handleAddCategory}
                onDeleteCategory={handleDeleteCategory}
                onAddProduct={handleAddProduct}
                onUpdateProduct={handleUpdateProduct}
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
                categories={activeCategories}
                products={products}
                transactions={transactions}
                sessionReceipts={sessionReceipts}
                userRole={userRole}
                storeName={publicConfig.storeName}
                qrisImageUrl={publicConfig.qrisImageUrl}
                qrisPayload={publicConfig.qrisPayload}
                bankName={publicConfig.bankName}
                bankAccountNumber={publicConfig.bankAccountNumber}
                bankAccountHolder={publicConfig.bankAccountHolder}
                onConfirmPayment={handleConfirmPosPayment}
                onOpenReceipt={(r) => setActiveReceipt(r)}
              />
            )}

            {activeTab === 'orders' && (
              <OnlineOrdersView
                orders={orders}
                storeConfig={publicConfig}
                userRole={userRole}
                canDelete={isAdminKasir}
                onUpdateStatus={handleUpdateOrderStatus}
                onUpdateShippingFee={handleUpdateOrderShippingFee}
                onSyncToSheets={handleManualSyncOrderToSheets}
                onDeleteOrders={handleDeleteOrders}
                onOpenReceipt={(r) => setActiveReceipt(r)}
                onOpenStorefront={() => switchMode('storefront')}
              />
            )}

            {activeTab === 'ai' && isAdminKasir && (
              <AiFlyerView
                categories={activeCategories}
                products={products}
                initialData={flyerSeed}
                storeName={publicConfig.storeName}
                contactLine={`WA: ${publicConfig.whatsappNumber} · ${publicConfig.instagramHandle}`}
              />
            )}

            {activeTab === 'settings' && isAdmin && (
              <SettingsView
                publicConfig={publicConfig}
                privateSettings={privateSettings}
                teamMembers={teamMembers}
                onSaveSettings={handleSaveSettings}
                onSaveTeamMember={handleSaveTeamMember}
                onDeleteTeamMember={handleDeleteTeamMember}
                onOpenStorefront={() => switchMode('storefront')}
              />
            )}
          </main>
        </div>
      </div>

      {/* Modal Preview & Cetak Struk Thermal */}
      <ReceiptModal
        receipt={activeReceipt}
        storeName={publicConfig.storeName}
        instagramHandle={publicConfig.instagramHandle}
        qrisImageUrl={publicConfig.qrisImageUrl}
        qrisPayload={publicConfig.qrisPayload}
        bankName={publicConfig.bankName}
        bankAccountNumber={publicConfig.bankAccountNumber}
        bankAccountHolder={publicConfig.bankAccountHolder}
        onClose={() => setActiveReceipt(null)}
      />

      {/* Pop-Up Pemberitahuan Kode Transaksi Sudah Tersedia di Google Sheets */}
      {sheetDuplicateNotice && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white border border-[#EAE0D2] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5 text-amber-700" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-amber-800">Pemberitahuan Google Sheets</p>
                  <h3 className="font-semibold text-base text-[#231A16]">
                    {sheetDuplicateNotice.source === 'Riwayat BMHP'
                      ? 'Kode Log BMHP Sudah Tersedia'
                      : 'Kode Transaksi Sudah Tersedia'}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSheetDuplicateNotice(null)}
                aria-label="Tutup pemberitahuan"
                className="p-1.5 rounded-lg text-[#6B5B53] hover:bg-[#F7F1E7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-3.5 space-y-1.5 text-xs text-[#4A3D36]">
              <p>
                {sheetDuplicateNotice.source === 'Riwayat BMHP' ? 'Kode log' : 'Kode transaksi'}{' '}
                <span className="font-mono font-bold text-[#231A16]">
                  #{sheetDuplicateNotice.orderNumber}
                </span>{' '}
                ({sheetDuplicateNotice.source}) sudah terdaftar di sheet{' '}
                <strong>
                  {sheetDuplicateNotice.source === 'Riwayat BMHP' ? 'Riwayat BMHP' : 'Transaksi'}
                </strong>{' '}
                Google Sheets Anda.
              </p>
              <p className="text-[#6B5B53]">
                {sheetDuplicateNotice.source === 'Riwayat BMHP'
                  ? 'Untuk mencegah baris ganda, sistem tidak menambahkan baris baru di sheet Riwayat BMHP.'
                  : 'Untuk mencegah baris ganda, sistem tidak menambahkan baris baru dan memperbarui nilai estimasi laba serta status pada baris yang sudah ada.'}
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSheetDuplicateNotice(null)}
                className="px-4 py-2 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] text-white text-xs font-semibold cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
