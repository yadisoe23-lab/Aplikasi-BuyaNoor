import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import {
  ShoppingBag,
  Plus,
  Minus,
  X,
  CheckCircle2,
  MessageCircle,
  Lock,
  Search,
  MapPin,
  Copy,
  Check,
  Landmark,
  AlertTriangle,
  Truck,
  Store,
  Package,
  Clock,
  PackageCheck,
  XCircle,
  Download,
  RefreshCw,
} from 'lucide-react';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_STORE_ADDRESS,
  type DeliveryType,
  type OnlinePaymentMethod,
  type OrderItem,
  type OrderStatus,
  type ProductCategory,
  type PublicOrderTracking,
  type PublicProduct,
  type PublicStoreConfig,
} from '../types';
import { db } from '../lib/firebase';
import { formatDateTime, formatRp, sanitizeWaPhone } from '../lib/format';
import { BAKERY_ASSETS } from '../data/assets';
import { ProductImage } from '../components/ProductImage';
import { StoreLogo } from '../components/StoreLogo';
import { DeliveryMapPicker, type PickedLocation } from '../components/DeliveryMapPicker';
import { buildDynamicQris, downloadQrisCardPng } from '../lib/qris';
import {
  buildGoogleMapsPinUrl,
  calculateShippingFeeFromDistance,
  DEFAULT_SHIPPING_ZONES,
} from '../lib/shipping';
import {
  SORT_STORAGE_KEYS,
  STOREFRONT_SORT_OPTIONS,
  matchesProductStockFilter,
  readStoredSort,
  sortProducts,
  writeStoredSort,
  type StockStatusFilter,
  type StorefrontSortKey,
} from '../lib/catalogSort';

interface StorefrontViewProps {
  config: PublicStoreConfig;
  products: PublicProduct[];
  loading: boolean;
  initialTrackOrder?: string;
  onSubmitOrder: (payload: {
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
  }) => Promise<{ orderNumber: string; total: number } | null>;
  onBackToAdmin: () => void;
}

const RECENT_ORDERS_STORAGE_KEY = 'buyanoor_recent_orders';

function normalizeOrderNumberInput(raw: string): string {
  return raw.trim().replace(/^#+/, '').toUpperCase();
}

function isValidOrderNumberId(val: string): boolean {
  return /^[a-zA-Z0-9_-]{3,40}$/.test(val);
}

const TRACK_STEPS: Array<{ status: Exclude<OrderStatus, 'cancelled'>; label: string }> = [
  { status: 'pending', label: 'Pesanan Masuk' },
  { status: 'processing', label: 'Diproses' },
  { status: 'ready', label: 'Siap Ambil/Kirim' },
  { status: 'completed', label: 'Selesai' },
];

interface ConfirmedState {
  orderNumber: string;
  subtotal: number;
  shippingFee: number;
  total: number;
  paymentMethod: OnlinePaymentMethod;
  deliveryType: DeliveryType;
  address: string;
  deliveryLat?: number;
  deliveryLng?: number;
  distanceKm?: number;
}

export function StorefrontView({
  config,
  products,
  loading,
  initialTrackOrder,
  onSubmitOrder,
  onBackToAdmin,
}: StorefrontViewProps) {
  const categories = useMemo(
    () =>
      config.categories && config.categories.length > 0
        ? config.categories
        : DEFAULT_CATEGORIES,
    [config.categories]
  );

  const [filterCat, setFilterCat] = useState<'Semua' | ProductCategory>('Semua');

  useEffect(() => {
    if (filterCat !== 'Semua' && !categories.includes(filterCat)) {
      setFilterCat('Semua');
    }
  }, [filterCat, categories]);
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<StockStatusFilter>('all');
  const [sortKey, setSortKey] = useState<StorefrontSortKey>(() =>
    readStoredSort(
      SORT_STORAGE_KEYS.storefront,
      STOREFRONT_SORT_OPTIONS.map((o) => o.value),
      'name_asc'
    )
  );
  useEffect(() => {
    writeStoredSort(SORT_STORAGE_KEYS.storefront, sortKey);
  }, [sortKey]);
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('pickup');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<OnlinePaymentMethod>('qris');
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [showStaticCheckoutQris, setShowStaticCheckoutQris] = useState(false);

  // Pengiriman peta & zona cadangan
  const hasStoreCoords =
    typeof config.storeLat === 'number' &&
    typeof config.storeLng === 'number' &&
    Number.isFinite(config.storeLat) &&
    Number.isFinite(config.storeLng);
  const storeCenter = useMemo(
    () => (hasStoreCoords ? { lat: config.storeLat as number, lng: config.storeLng as number } : null),
    [hasStoreCoords, config.storeLat, config.storeLng]
  );

  const availableZones = useMemo(
    () =>
      config.shippingZones && config.shippingZones.length > 0
        ? config.shippingZones
        : DEFAULT_SHIPPING_ZONES,
    [config.shippingZones]
  );

  const [useZoneFallback, setUseZoneFallback] = useState(!hasStoreCoords);
  const [pickedLoc, setPickedLoc] = useState<PickedLocation | null>(null);
  const [routeInfo, setRouteInfo] = useState<{
    distanceKm: number;
    durationMin: number;
    isFallback: boolean;
  } | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string>(availableZones[0]?.id || '');

  const [showCompletedPayment, setShowCompletedPayment] = useState(false);
  const [copiedBank, setCopiedBank] = useState(false);
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [downloadingQris, setDownloadingQris] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState<ConfirmedState | null>(null);
  const checkoutQrRef = useRef<HTMLDivElement | null>(null);
  const confirmedQrRef = useRef<HTMLDivElement | null>(null);
  const trackQrRef = useRef<HTMLDivElement | null>(null);

  // Lacak Pesanan state
  const [recentOrders, setRecentOrders] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_ORDERS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((v) => normalizeOrderNumberInput(String(v || '')))
        .filter((v) => isValidOrderNumberId(v))
        .slice(0, 8);
    } catch {
      return [];
    }
  });
  const [trackOpen, setTrackOpen] = useState<boolean>(() => Boolean(initialTrackOrder));
  const [trackInput, setTrackInput] = useState<string>(() =>
    initialTrackOrder ? normalizeOrderNumberInput(initialTrackOrder) : ''
  );
  const [activeTrackId, setActiveTrackId] = useState<string>(() => {
    const clean = initialTrackOrder ? normalizeOrderNumberInput(initialTrackOrder) : '';
    return isValidOrderNumberId(clean) ? clean : '';
  });
  const [trackedOrder, setTrackedOrder] = useState<PublicOrderTracking | null>(null);
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState('');

  useEffect(() => {
    if (initialTrackOrder) {
      const clean = normalizeOrderNumberInput(initialTrackOrder);
      setTrackInput(clean);
      if (isValidOrderNumberId(clean)) {
        setActiveTrackId(clean);
        setTrackError('');
      } else {
        setActiveTrackId('');
        setTrackError('Format nomor pesanan tidak valid.');
      }
      setTrackOpen(true);
    }
  }, [initialTrackOrder]);

  useEffect(() => {
    if (!trackOpen || !activeTrackId) {
      if (!activeTrackId) {
        setTrackedOrder(null);
        setTrackLoading(false);
      }
      return;
    }

    setTrackLoading(true);
    setTrackError('');

    const unsub = onSnapshot(
      doc(db, 'publicOrderTracking', activeTrackId),
      (snap) => {
        if (snap.exists()) {
          setTrackedOrder(snap.data() as PublicOrderTracking);
          setTrackError('');
        } else {
          setTrackedOrder(null);
          setTrackError(
            `Pesanan #${activeTrackId} tidak ditemukan. Periksa kembali nomor pesanan Anda.`
          );
        }
        setTrackLoading(false);
      },
      () => {
        setTrackedOrder(null);
        setTrackLoading(false);
        setTrackError('Gagal memuat status pesanan. Silakan coba beberapa saat lagi.');
      }
    );

    return unsub;
  }, [trackOpen, activeTrackId]);

  const openTrackerForOrder = (orderNum: string) => {
    const clean = normalizeOrderNumberInput(orderNum);
    setTrackInput(clean);
    if (isValidOrderNumberId(clean)) {
      setActiveTrackId(clean);
      setTrackError('');
    } else if (clean) {
      setActiveTrackId('');
      setTrackError('Format nomor pesanan tidak valid (contoh: BN-ONL-123456).');
    } else {
      setActiveTrackId('');
      setTrackError('');
    }
    setTrackOpen(true);
  };

  const handleRefreshTracker = async () => {
    if (!activeTrackId) return;
    setTrackLoading(true);
    setTrackError('');
    try {
      const snap = await getDoc(doc(db, 'publicOrderTracking', activeTrackId));
      if (snap.exists()) {
        setTrackedOrder(snap.data() as PublicOrderTracking);
      } else {
        setTrackedOrder(null);
        setTrackError(
          `Pesanan #${activeTrackId} tidak ditemukan. Periksa kembali nomor pesanan Anda.`
        );
      }
    } catch {
      setTrackError('Gagal menyegarkan status pesanan. Silakan coba beberapa saat lagi.');
    } finally {
      setTrackLoading(false);
    }
  };

  useEffect(() => {
    setShowCompletedPayment(false);
  }, [activeTrackId]);

  useEffect(() => {
    if (!hasStoreCoords) setUseZoneFallback(true);
  }, [hasStoreCoords]);

  useEffect(() => {
    if (paymentMethod === 'cash_pickup') {
      setPaymentMethod('qris');
    }
  }, [paymentMethod]);

  const q = search.trim().toLowerCase();
  const visibleProducts = sortProducts(
    products.filter((p) => {
      const matchCat = filterCat === 'Semua' || p.category === filterCat;
      const matchQ = !q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
      return matchCat && matchQ && matchesProductStockFilter(p, stockFilter);
    }),
    sortKey
  );

  const cartCount = cart.reduce((s, i) => s + i.qty, 0);
  const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);

  const selectedZone = availableZones.find((z) => z.id === selectedZoneId) || availableZones[0];
  const mapShippingFee =
    routeInfo && deliveryType === 'seller_delivery' && !useZoneFallback
      ? calculateShippingFeeFromDistance(routeInfo.distanceKm, config)
      : 0;

  const isOutOfRange =
    deliveryType === 'seller_delivery' &&
    !useZoneFallback &&
    routeInfo !== null &&
    (config.shippingMaxKm ?? 0) > 0 &&
    routeInfo.distanceKm > (config.shippingMaxKm ?? 0);

  const estimatedShippingFee =
    deliveryType === 'seller_delivery'
      ? useZoneFallback
        ? selectedZone?.fee ?? 0
        : mapShippingFee
      : 0;

  const checkoutTotal = subtotal + estimatedShippingFee;

  useEffect(() => {
    setPaymentConfirmed(false);
  }, [paymentMethod, checkoutTotal, deliveryType, cart.length]);

  const checkoutDynamicQris = useMemo(() => {
    if (!drawerOpen || confirmed || paymentMethod !== 'qris' || checkoutTotal <= 0) return null;
    return buildDynamicQris(config.qrisPayload, checkoutTotal);
  }, [drawerOpen, confirmed, paymentMethod, config.qrisPayload, checkoutTotal]);

  const hasBankInfo = Boolean(config.bankName && config.bankAccountNumber);

  const handleRouteDistance = useCallback(
    (info: { distanceKm: number; durationMin: number; isFallback: boolean } | null) => {
      setRouteInfo(info);
    },
    []
  );

  const addItem = (product: PublicProduct) => {
    if (product.stock <= 0 || !config.isStoreOpen) return;
    setCart((prev) => {
      const ex = prev.find((i) => i.productId === product.id);
      if (ex) {
        if (ex.qty >= product.stock) return prev;
        return prev.map((i) => (i.productId === product.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          category: product.category,
          price: product.price,
          qty: 1,
        },
      ];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    const prod = products.find((p) => p.id === productId);
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.productId !== productId) return i;
          const next = i.qty + delta;
          if (next <= 0) return null;
          if (prod && next > prod.stock) return i;
          return { ...i, qty: next };
        })
        .filter((i): i is OrderItem => i !== null)
    );
  };

  const storeAddress = (config.storeAddressLabel || '').trim() || DEFAULT_STORE_ADDRESS;

  const handleCopyBank = async () => {
    if (!config.bankAccountNumber) return;
    try {
      await navigator.clipboard.writeText(config.bankAccountNumber);
      setCopiedBank(true);
      window.setTimeout(() => setCopiedBank(false), 2000);
    } catch {
      // Abaikan jika clipboard ditolak
    }
  };

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(storeAddress);
      setCopiedAddress(true);
      window.setTimeout(() => setCopiedAddress(false), 2000);
    } catch {
      // Abaikan jika clipboard ditolak
    }
  };

  const handleDownloadQrisPng = async (opts: {
    container: HTMLDivElement | null;
    useStaticImg: boolean;
    orderNumber: string;
    amount: number;
  }) => {
    setDownloadingQris(true);
    try {
      const svgEl = opts.useStaticImg ? null : opts.container?.querySelector('svg') ?? null;
      await downloadQrisCardPng({
        svgElement: svgEl,
        staticImageUrl: opts.useStaticImg ? config.qrisImageUrl : null,
        storeName: config.storeName,
        orderNumber: opts.orderNumber,
        amount: opts.amount,
      });
    } finally {
      setDownloadingQris(false);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentConfirmed) return;
    if (cart.length === 0 || !customerName.trim() || !customerPhone.trim()) return;
    if (deliveryType === 'seller_delivery' && !address.trim()) return;

    setSubmitting(true);
    try {
      const shippingZoneLabel =
        deliveryType === 'seller_delivery'
          ? useZoneFallback
            ? selectedZone?.name || 'Zona Manual'
            : `Peta (${routeInfo?.distanceKm ?? 0} km)`
          : '';

      const res = await onSubmitOrder({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        deliveryType,
        address: deliveryType === 'seller_delivery' ? address.trim() : '',
        note: note.trim(),
        paymentMethod,
        items: cart,
        subtotal,
        shippingFee: estimatedShippingFee,
        shippingZone: shippingZoneLabel,
        shippingConfirmed: deliveryType !== 'seller_delivery',
        ...(deliveryType === 'seller_delivery' && !useZoneFallback && pickedLoc
          ? {
              deliveryLat: pickedLoc.lat,
              deliveryLng: pickedLoc.lng,
              ...(routeInfo ? { distanceKm: routeInfo.distanceKm } : {}),
            }
          : {}),
        total: checkoutTotal,
      });

      if (res) {
        const nextRecent = [
          res.orderNumber,
          ...recentOrders.filter((o) => o !== res.orderNumber),
        ].slice(0, 8);
        setRecentOrders(nextRecent);
        try {
          localStorage.setItem(RECENT_ORDERS_STORAGE_KEY, JSON.stringify(nextRecent));
        } catch {
          // Abaikan bila localStorage penuh/diblokir
        }

        setConfirmed({
          orderNumber: res.orderNumber,
          subtotal,
          shippingFee: estimatedShippingFee,
          total: res.total,
          paymentMethod,
          deliveryType,
          address: deliveryType === 'seller_delivery' ? address.trim() : '',
          deliveryLat:
            deliveryType === 'seller_delivery' && !useZoneFallback ? pickedLoc?.lat : undefined,
          deliveryLng:
            deliveryType === 'seller_delivery' && !useZoneFallback ? pickedLoc?.lng : undefined,
          distanceKm:
            deliveryType === 'seller_delivery' && !useZoneFallback ? routeInfo?.distanceKm : undefined,
        });
        setCart([]);
        setCustomerName('');
        setCustomerPhone('');
        setAddress('');
        setNote('');
        setPickedLoc(null);
        setRouteInfo(null);
        setPaymentConfirmed(false);
        setShowStaticCheckoutQris(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const confirmedDynamicQris = useMemo(() => {
    if (!confirmed || confirmed.paymentMethod !== 'qris') return null;
    return buildDynamicQris(config.qrisPayload, confirmed.total);
  }, [confirmed, config.qrisPayload]);

  const adminWa = sanitizeWaPhone(config.whatsappNumber);
  const waConfirmUrl = useMemo(() => {
    if (!confirmed || !adminWa) return '';
    const deliveryLabel =
      confirmed.deliveryType === 'pickup'
        ? 'Ambil di Toko'
        : confirmed.deliveryType === 'buyer_courier'
          ? 'Kurir Diatur Pembeli (Pickup di Toko)'
          : 'Antar oleh Penjual';
    const paymentLabel =
      confirmed.paymentMethod === 'qris'
        ? 'QRIS'
        : confirmed.paymentMethod === 'transfer'
          ? 'Transfer Bank'
          : 'Cash di Toko';

    const lines = [
      `Halo ${config.storeName}, saya sudah memesan lewat katalog online.`,
      `No. Pesanan: #${confirmed.orderNumber}`,
      `Pengiriman: ${deliveryLabel}`,
    ];
    if (confirmed.address) lines.push(`Alamat: ${confirmed.address}`);
    if (typeof confirmed.deliveryLat === 'number' && typeof confirmed.deliveryLng === 'number') {
      lines.push(`Titik Maps: ${buildGoogleMapsPinUrl(confirmed.deliveryLat, confirmed.deliveryLng)}`);
    }
    if (confirmed.shippingFee > 0) {
      lines.push(`Subtotal Produk: ${formatRp(confirmed.subtotal)}`);
      lines.push(
        `Est. Ongkos Kirim${confirmed.distanceKm ? ` (${confirmed.distanceKm} km)` : ''}: ${formatRp(confirmed.shippingFee)}`
      );
    }
    lines.push(`Total${confirmed.deliveryType === 'seller_delivery' ? ' Sementara' : ''}: ${formatRp(confirmed.total)}`);
    lines.push(`Metode Bayar: ${paymentLabel}`);
    if (confirmed.paymentMethod === 'transfer' && hasBankInfo) {
      lines.push(
        `Tujuan Transfer: ${config.bankName} ${config.bankAccountNumber}${config.bankAccountHolder ? ` a.n. ${config.bankAccountHolder}` : ''}`
      );
    }
    if (confirmed.deliveryType === 'seller_delivery') {
      lines.push('Mohon konfirmasi ongkir final sebelum saya bayar ya. Terima kasih!');
    }
    return `https://wa.me/${adminWa}?text=${encodeURIComponent(lines.join('\n'))}`;
  }, [confirmed, adminWa, config, hasBankInfo]);

  const paymentOptions: Array<{ id: OnlinePaymentMethod; label: string }> = [
    { id: 'qris', label: 'QRIS' },
    { id: 'transfer', label: 'Transfer Bank' },
  ];

  return (
    <div className="min-h-screen bg-[#FDFBF7] text-[#231A16] flex flex-col">
      {/* Header Top Bar (3 Zona) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#EAE0D2]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <a href="#top" className="inline-flex items-center gap-2.5 font-display text-xl font-bold text-[#231A16] whitespace-nowrap shrink-0">
            <StoreLogo src={config.storeLogoUrl} alt={config.storeName} className="w-9 h-9 rounded-xl" />
            <span>{config.storeName}</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#6B5B53] max-w-xl overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setFilterCat('Semua')}
              className={`hover:text-[#231A16] cursor-pointer whitespace-nowrap shrink-0 ${
                filterCat === 'Semua' ? 'text-[#231A16] font-semibold' : ''
              }`}
            >
              Semua Menu
            </button>
            {categories.map((cat) => (
              <button
                key={`nav-${cat}`}
                type="button"
                onClick={() => setFilterCat(cat)}
                className={`hover:text-[#231A16] cursor-pointer whitespace-nowrap shrink-0 ${
                  filterCat === cat ? 'text-[#231A16] font-semibold' : ''
                }`}
              >
                {cat}
              </button>
            ))}
            <span className="text-[#EAE0D2]" aria-hidden="true">|</span>
            <button
              type="button"
              onClick={() => openTrackerForOrder(trackInput || recentOrders[0] || '')}
              className="inline-flex items-center gap-1.5 text-[#9C5312] hover:text-[#231A16] font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Clock className="w-3.5 h-3.5" />
              Lacak Pesanan
            </button>
          </nav>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#231A16] hover:bg-[#C26D1F] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-4 h-4" />
            Keranjang ({cartCount})
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center space-y-5">
              <p className="text-xs font-semibold text-[#9C5312]">
                {config.isStoreOpen ? config.promoText : 'Saat ini toko sedang istirahat sementara'}
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#231A16] leading-[1.1] tracking-tight text-balance">
                Cookies lembut &amp; puding lumer, dibuat hangat setiap hari.
              </h1>
              <p className="text-sm sm:text-base text-[#6B5B53] leading-relaxed max-w-md">
                {config.deliveryNote}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#katalog"
                  className="px-5 py-3 rounded-xl bg-[#C26D1F] hover:bg-[#9C5312] text-white text-sm font-semibold transition-colors"
                >
                  Pesan Sekarang
                </a>
                <button
                  type="button"
                  onClick={() => openTrackerForOrder(trackInput || recentOrders[0] || '')}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-[#231A16] text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Clock className="w-4 h-4 text-[#C26D1F]" />
                  Lacak Pesanan
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-3xl overflow-hidden border border-[#EAE0D2] h-full min-h-[260px] lg:min-h-[380px]">
                <img
                  src={config.storeImageUrl || BAKERY_ASSETS.hero}
                  alt={`Koleksi cookies dan puding ${config.storeName}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Katalog Grid */}
        <section id="katalog" className="max-w-6xl mx-auto px-4 sm:px-6 pb-16 space-y-6">
          <div className="space-y-3 border-b border-[#EAE0D2] pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {['Semua', ...categories].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFilterCat(cat)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      filterCat === cat
                        ? 'bg-[#231A16] text-white'
                        : 'bg-white border border-[#EAE0D2] text-[#6B5B53] hover:text-[#231A16]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="relative sm:w-64">
                <Search className="w-4 h-4 text-[#8E7D74] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari menu favorit..."
                  className="w-full rounded-xl border border-[#EAE0D2] bg-white pl-9 pr-3 py-2 text-sm outline-none focus:border-[#C26D1F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-between gap-2">
              <p className="hidden sm:block text-xs text-[#6B5B53] tabular-nums">
                Menampilkan {visibleProducts.length} menu
              </p>
              <div className="col-span-2 grid grid-cols-2 sm:flex sm:items-center gap-2">
                <select
                  value={stockFilter}
                  onChange={(e) => setStockFilter(e.target.value as StockStatusFilter)}
                  aria-label="Filter ketersediaan menu"
                  className="rounded-xl border border-[#EAE0D2] bg-white px-3 py-2 text-xs font-semibold text-[#231A16] outline-none focus:border-[#C26D1F] cursor-pointer whitespace-nowrap"
                >
                  <option value="all">Semua Stok</option>
                  <option value="in_stock">Tersedia</option>
                  <option value="low">Hampir Habis</option>
                  <option value="out">Habis</option>
                </select>
                <select
                  value={sortKey}
                  onChange={(e) => setSortKey(e.target.value as StorefrontSortKey)}
                  aria-label="Urutkan katalog menu"
                  className="rounded-xl border border-[#EAE0D2] bg-white px-3 py-2 text-xs font-semibold text-[#231A16] outline-none focus:border-[#C26D1F] cursor-pointer whitespace-nowrap"
                >
                  {STOREFRONT_SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      Urut: {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-white border border-[#EAE0D2] rounded-2xl overflow-hidden animate-pulse">
                  <div className="aspect-[4/3] bg-[#F7F1E7]" />
                  <div className="p-5 space-y-2.5">
                    <div className="h-4 bg-[#F7F1E7] rounded w-1/3" />
                    <div className="h-5 bg-[#F7F1E7] rounded w-2/3" />
                    <div className="h-9 bg-[#F7F1E7] rounded w-full mt-4" />
                  </div>
                </div>
              ))}
            </div>
          ) : visibleProducts.length === 0 ? (
            <div className="bg-white border border-[#EAE0D2] rounded-2xl p-12 text-center text-sm text-[#6B5B53] space-y-3">
              <p>Menu yang Anda cari belum tersedia untuk filter ini.</p>
              {(search.trim() || filterCat !== 'Semua' || stockFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setFilterCat('Semua');
                    setStockFilter('all');
                  }}
                  className="inline-flex px-4 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer"
                >
                  Reset Filter
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {visibleProducts.map((p) => {
                const isOut = p.stock <= 0;
                const inCart = cart.find((i) => i.productId === p.id);
                return (
                  <div
                    key={p.id}
                    className={`bg-white border border-[#EAE0D2] rounded-2xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 ${
                      isOut ? 'opacity-70' : ''
                    }`}
                  >
                    <ProductImage
                      src={p.imageUrl}
                      alt={p.name}
                      category={p.category}
                      className="w-full aspect-[4/3]"
                    />
                    <div className="p-5 flex-1 flex flex-col gap-2">
                      <p className="text-xs text-[#6B5B53]">
                        {p.category} ·{' '}
                        <span className={isOut ? 'text-[#B91C1C] font-semibold' : p.stock <= 5 ? 'text-[#C26D1F] font-semibold' : ''}>
                          {isOut ? 'Habis' : `Tersisa ${p.stock} pcs`}
                        </span>
                      </p>
                      <h3 className="font-display text-lg font-semibold text-[#231A16] leading-snug">
                        {p.name}
                      </h3>
                      <p className="text-xs text-[#6B5B53] leading-relaxed line-clamp-2">
                        {p.description}
                      </p>

                      <div className="mt-auto pt-4 flex items-center justify-between gap-3">
                        <span className="text-base font-bold text-[#9C5312] tabular-nums">
                          {formatRp(p.price)}
                        </span>
                        <button
                          type="button"
                          disabled={isOut || !config.isStoreOpen || (inCart ? inCart.qty >= p.stock : false)}
                          onClick={() => addItem(p)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#231A16] hover:bg-[#C26D1F] disabled:bg-[#EAE0D2] disabled:text-[#8E7D74] text-white text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          {isOut ? 'Habis' : inCart ? `Di Tas (${inCart.qty})` : 'Tambah'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-[#EAE0D2] bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6B5B53]">
          <div className="inline-flex items-center gap-2">
            <StoreLogo src={config.storeLogoUrl} alt={config.storeName} className="w-6 h-6 rounded-lg" />
            <span>
              {config.storeName}
              {(config.footerText ?? 'Cookies & Puding Homemade').trim()
                ? ` · ${(config.footerText ?? 'Cookies & Puding Homemade').trim()}`
                : ''}
            </span>
          </div>
          <div className="flex items-center gap-4">
            {(config.showFooterInstagram ?? true) && config.instagramHandle && (
              <span>{config.instagramHandle}</span>
            )}
            {config.showFooterContact === true && adminWa && (
              <a
                href={`https://wa.me/${adminWa}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 hover:text-[#231A16] transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp
              </a>
            )}
            <button
              type="button"
              onClick={onBackToAdmin}
              className="p-1.5 rounded-lg text-[#9A8A81] hover:text-[#231A16] hover:bg-[#F7F1E7] transition-colors cursor-pointer"
              aria-label="Login Admin"
              title="Login Admin"
            >
              <Lock className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </footer>

      {/* Slide-over Keranjang & Checkout */}
      {drawerOpen && (
        <div className="fixed inset-0 z-[70] bg-[#231A16]/50 backdrop-blur-[2px] flex justify-end">
          <div className="w-full max-w-lg bg-white h-full flex flex-col shadow-2xl">
            <div className="px-5 py-4 border-b border-[#EAE0D2] flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#231A16]">
                {confirmed ? 'Pesanan Diterima' : `Keranjang (${cartCount})`}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  if (confirmed) setConfirmed(null);
                }}
                className="p-1.5 rounded-lg text-[#6B5B53] hover:bg-[#F7F1E7] cursor-pointer"
                aria-label="Tutup keranjang"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {confirmed ? (
              <div className="flex-1 overflow-y-auto p-6 text-center space-y-5">
                <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-700 mx-auto flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-[#6B5B53]">Nomor Pesanan Anda</p>
                  <p className="font-mono text-xl font-bold text-[#231A16]">#{confirmed.orderNumber}</p>
                  <p className="text-sm text-[#6B5B53] pt-1">
                    Pesanan sudah masuk ke dapur kami. Total{' '}
                    {confirmed.deliveryType === 'seller_delivery' ? 'sementara ' : 'tagihan '}
                    <span className="font-bold text-[#9C5312] tabular-nums">{formatRp(confirmed.total)}</span>.
                  </p>
                  {confirmed.deliveryType === 'seller_delivery' && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mt-2">
                      Ongkir di atas adalah estimasi. Jika ada selisih dengan ongkir riil kurir, penjual akan mengonfirmasi via WhatsApp.
                    </p>
                  )}
                </div>

                {/* QRIS Dinamis / Statis + Download PNG */}
                {confirmed.paymentMethod === 'qris' && (
                  <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-2xl p-4 flex flex-col items-center gap-3">
                    <p className="text-xs font-semibold text-[#231A16]">
                      {confirmedDynamicQris
                        ? 'Scan QRIS Dinamis (Nominal Otomatis)'
                        : 'Scan QRIS untuk Pembayaran'}
                    </p>

                    <div ref={confirmedQrRef} className="inline-flex justify-center">
                      {confirmedDynamicQris ? (
                        <div className="bg-white p-3 rounded-xl border border-[#EAE0D2]">
                          <QRCodeSVG value={confirmedDynamicQris} size={190} level="M" />
                        </div>
                      ) : config.qrisImageUrl ? (
                        <img
                          src={config.qrisImageUrl}
                          alt={`QRIS resmi ${config.storeName}`}
                          className="w-52 h-auto max-h-64 object-contain rounded-xl bg-white p-2 border border-[#EAE0D2]"
                        />
                      ) : (
                        <QRCodeSVG
                          value={`QRIS|${config.storeName.toUpperCase()}|ORD:${confirmed.orderNumber}|AMT:${confirmed.total}`}
                          size={170}
                          level="M"
                        />
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        disabled={downloadingQris}
                        onClick={() =>
                          void handleDownloadQrisPng({
                            container: confirmedQrRef.current,
                            useStaticImg: Boolean(!confirmedDynamicQris && config.qrisImageUrl),
                            orderNumber: confirmed.orderNumber,
                            amount: confirmed.total,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#EAE0D2] hover:bg-[#F7F1E7] text-[11px] font-semibold text-[#231A16] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#C26D1F]" />
                        {downloadingQris ? 'Menyiapkan...' : 'Download QRIS (PNG)'}
                      </button>
                    </div>

                    <p className="text-[11px] text-[#6B5B53]">
                      {confirmedDynamicQris
                        ? `Nominal ${formatRp(confirmed.total)} otomatis terisi di aplikasi pembayaran Anda.`
                        : `Pastikan nominal sesuai total ${formatRp(confirmed.total)} lalu konfirmasi via WhatsApp.`}
                    </p>
                  </div>
                )}

                {/* Alamat Ambil di Toko / Pickup Kurir Pembeli */}
                {(confirmed.deliveryType === 'pickup' || confirmed.deliveryType === 'buyer_courier') && (
                  <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-2xl p-4 text-left space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#231A16]">
                        <MapPin className="w-3.5 h-3.5 text-[#C26D1F]" />
                        Alamat Pengambilan Toko
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyAddress}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#EAE0D2] text-[11px] font-semibold text-[#231A16] cursor-pointer"
                      >
                        {copiedAddress ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                        {copiedAddress ? 'Tersalin' : 'Salin Alamat'}
                      </button>
                    </div>
                    <p className="text-xs text-[#4A3D36] leading-relaxed">{storeAddress}</p>
                  </div>
                )}

                {/* Info Rekening Bank */}
                {confirmed.paymentMethod === 'transfer' && (
                  <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-2xl p-4 text-left space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#231A16]">
                      <Landmark className="w-4 h-4 text-[#C26D1F]" />
                      Informasi Transfer Bank
                    </div>
                    {hasBankInfo ? (
                      <div className="flex items-center justify-between gap-3 bg-white border border-[#EAE0D2] rounded-xl p-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#231A16]">{config.bankName}</p>
                          <p className="font-mono text-sm font-bold text-[#9C5312] tabular-nums">
                            {config.bankAccountNumber}
                          </p>
                          {config.bankAccountHolder && (
                            <p className="text-[11px] text-[#6B5B53]">a.n. {config.bankAccountHolder}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={handleCopyBank}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#EAE0D2] text-[11px] font-semibold text-[#231A16] cursor-pointer shrink-0"
                        >
                          {copiedBank ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedBank ? 'Tersalin' : 'Salin'}
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-[#6B5B53]">
                        Nomor rekening akan dikirimkan penjual melalui WhatsApp setelah pesanan dikonfirmasi.
                      </p>
                    )}
                    <p className="text-xs font-medium text-[#9C5312] bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                      Silahkan kirim bukti transfer dan konfirmasi via WhatsApp.
                    </p>
                  </div>
                )}

                {adminWa && (
                  <a
                    href={waConfirmUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Konfirmasi via WhatsApp
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const ord = confirmed.orderNumber;
                    setConfirmed(null);
                    setDrawerOpen(false);
                    openTrackerForOrder(ord);
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Clock className="w-3.5 h-3.5" />
                  Lacak Status Pesanan
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setConfirmed(null);
                    setDrawerOpen(false);
                  }}
                  className="w-full py-2.5 rounded-xl border border-[#EAE0D2] text-sm font-semibold text-[#231A16] cursor-pointer"
                >
                  Kembali Belanja
                </button>
              </div>
            ) : (
              <form onSubmit={handleCheckout} className="flex-1 flex flex-col min-h-0">
                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                  {cart.length === 0 ? (
                    <p className="text-sm text-[#6B5B53] text-center py-12">
                      Keranjang masih kosong. Yuk pilih cookies atau puding favoritmu.
                    </p>
                  ) : (
                    <>
                      <div className="space-y-2.5">
                        {cart.map((item) => (
                          <div key={item.productId} className="flex items-center justify-between gap-3 bg-[#FDFBF7] border border-[#F0E8DC] p-3 rounded-xl">
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-[#231A16] truncate">{item.name}</p>
                              <p className="text-xs text-[#6B5B53] tabular-nums">{formatRp(item.price)}</p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button type="button" onClick={() => updateQty(item.productId, -1)} className="w-7 h-7 rounded-lg bg-white border border-[#EAE0D2] flex items-center justify-center cursor-pointer">
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-6 text-center text-xs font-bold tabular-nums">{item.qty}</span>
                              <button type="button" onClick={() => updateQty(item.productId, 1)} className="w-7 h-7 rounded-lg bg-white border border-[#EAE0D2] flex items-center justify-center cursor-pointer">
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-3 pt-2 border-t border-[#F3ECE1]">
                        <h3 className="text-xs font-semibold text-[#231A16]">Data Pemesan</h3>
                        <input
                          required
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="Nama Lengkap *"
                          className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2.5 text-sm outline-none focus:border-[#C26D1F]"
                        />
                        <input
                          required
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="No. WhatsApp (mis. 0812...) *"
                          className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2.5 text-sm outline-none focus:border-[#C26D1F]"
                        />

                        {/* 3 Opsi Pengiriman */}
                        <div className="space-y-1.5">
                          <p className="text-xs font-medium text-[#6B5B53]">Metode Pengambilan / Pengiriman</p>
                          <div className="grid grid-cols-1 gap-2">
                            {([
                              {
                                id: 'pickup',
                                label: 'Ambil di Toko (Ongkos Kirim Gratis)',
                                desc: storeAddress,
                                icon: Store,
                                showCopyAddress: true,
                              },
                              {
                                id: 'seller_delivery',
                                label: 'Antar oleh Penjual (Est. Ongkir)',
                                desc: 'Tentukan titik peta atau zona untuk hitung ongkir otomatis.',
                                icon: Truck,
                                showCopyAddress: false,
                              },
                              {
                                id: 'buyer_courier',
                                label: 'Kurir Diatur Pembeli',
                                desc: 'Anda pesan GoSend/Grab/ojol sendiri untuk ambil ke toko (ongkir bayar langsung ke kurir).',
                                icon: Package,
                                showCopyAddress: true,
                              },
                            ] as const).map((opt) => {
                              const Icon = opt.icon;
                              const active = deliveryType === opt.id;
                              return (
                                <div
                                  key={opt.id}
                                  className={`rounded-xl border transition-colors ${
                                    active
                                      ? 'bg-[#231A16] border-[#231A16] text-white'
                                      : 'bg-white border-[#EAE0D2] text-[#231A16] hover:bg-[#FDFBF7]'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => setDeliveryType(opt.id)}
                                    className="w-full p-3 text-left flex items-start gap-2.5 cursor-pointer"
                                  >
                                    <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${active ? 'text-[#F5B06B]' : 'text-[#C26D1F]'}`} />
                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs font-semibold">{opt.label}</p>
                                      <p className={`text-[11px] mt-0.5 leading-relaxed ${active ? 'text-white/80' : 'text-[#6B5B53]'}`}>
                                        {opt.desc}
                                      </p>
                                    </div>
                                  </button>
                                  {opt.showCopyAddress && (
                                    <div
                                      className={`px-3 pb-2.5 pt-1 flex items-center justify-between gap-2 text-[11px] border-t ${
                                        active ? 'border-white/15 text-white/80' : 'border-[#F3ECE1] text-[#6B5B53]'
                                      }`}
                                    >
                                      <span className="truncate">
                                        {opt.id === 'buyer_courier' ? `Alamat pickup: ${storeAddress}` : 'Lokasi pengambilan toko'}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={handleCopyAddress}
                                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-semibold cursor-pointer shrink-0 ${
                                          active
                                            ? 'bg-white/15 hover:bg-white/25 text-white'
                                            : 'bg-[#FDFBF7] border border-[#EAE0D2] text-[#231A16]'
                                        }`}
                                      >
                                        {copiedAddress ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                                        {copiedAddress ? 'Tersalin' : 'Salin Alamat'}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Input Alamat + Peta Titik Lokasi saat Antar oleh Penjual */}
                        {deliveryType === 'seller_delivery' && (
                          <div className="space-y-3 bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-3.5">
                            <textarea
                              required
                              rows={2}
                              value={address}
                              onChange={(e) => setAddress(e.target.value)}
                              placeholder="Alamat lengkap (nama jalan, no rumah, RT/RW, patokan) *"
                              className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3.5 py-2 text-xs sm:text-sm outline-none focus:border-[#C26D1F]"
                            />

                            {hasStoreCoords && (
                              <div className="flex items-center gap-1.5 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => setUseZoneFallback(false)}
                                  className={`px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                                    !useZoneFallback
                                      ? 'bg-[#C26D1F] text-white'
                                      : 'bg-white border border-[#EAE0D2] text-[#6B5B53]'
                                  }`}
                                >
                                  <MapPin className="w-3 h-3 inline mr-1" />
                                  Pin di Peta (Otomatis)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setUseZoneFallback(true)}
                                  className={`px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                                    useZoneFallback
                                      ? 'bg-[#C26D1F] text-white'
                                      : 'bg-white border border-[#EAE0D2] text-[#6B5B53]'
                                  }`}
                                >
                                  Pilih Zona Manual
                                </button>
                              </div>
                            )}

                            {!useZoneFallback && storeCenter ? (
                              <div className="space-y-2">
                                <DeliveryMapPicker
                                  mode="delivery"
                                  storeCenter={storeCenter}
                                  value={pickedLoc}
                                  onChange={(loc) => {
                                    setPickedLoc(loc);
                                    if (loc.label && !address.trim()) {
                                      setAddress(loc.label);
                                    }
                                  }}
                                  onRouteDistance={handleRouteDistance}
                                  heightClassName="h-56"
                                />

                                {routeInfo && (
                                  <div className="bg-white border border-[#EAE0D2] rounded-xl p-3 text-xs space-y-1">
                                    <div className="flex justify-between">
                                      <span className="text-[#6B5B53]">Jarak rute {routeInfo.isFallback ? '(perkiraan)' : ''}</span>
                                      <span className="font-semibold tabular-nums">
                                        {routeInfo.distanceKm} km · ±{routeInfo.durationMin} mnt
                                      </span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-[#6B5B53]">Estimasi Ongkos Kirim</span>
                                      <span className="font-bold text-[#9C5312] tabular-nums">
                                        {formatRp(mapShippingFee)}
                                      </span>
                                    </div>
                                  </div>
                                )}

                                {isOutOfRange && (
                                  <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-[11px] text-[#9F1239]">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                    <span>
                                      Jarak melebihi batas antar toko ({config.shippingMaxKm} km). Anda tetap bisa lanjut untuk konfirmasi WA atau pilih <strong>Kurir Diatur Pembeli</strong>.
                                    </span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                <label className="block text-[11px] font-medium text-[#6B5B53]">
                                  Pilih Zona Estimasi Ongkir
                                </label>
                                <select
                                  value={selectedZoneId}
                                  onChange={(e) => setSelectedZoneId(e.target.value)}
                                  className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3 py-2 text-xs outline-none focus:border-[#C26D1F]"
                                >
                                  {availableZones.map((z) => (
                                    <option key={z.id} value={z.id}>
                                      {z.name} — {formatRp(z.fee)}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            <p className="text-[11px] text-[#6B5B53]">
                              Estimasi ongkir sementara. Jika ada selisih dengan ongkir riil kurir, penjual akan mengonfirmasi melalui WhatsApp.
                            </p>
                          </div>
                        )}

                        <input
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="Catatan pesanan (opsional)"
                          className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2.5 text-sm outline-none focus:border-[#C26D1F]"
                        />

                        {/* Metode Pembayaran (QRIS & Transfer Bank) */}
                        <div>
                          <p className="text-xs font-medium text-[#6B5B53] mb-1.5">Metode Pembayaran</p>
                          <div className="grid grid-cols-2 gap-2">
                            {paymentOptions.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => setPaymentMethod(m.id)}
                                className={`py-2 px-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                                  paymentMethod === m.id
                                    ? 'bg-[#C26D1F] border-[#C26D1F] text-white'
                                    : 'bg-white border-[#EAE0D2] text-[#6B5B53]'
                                }`}
                              >
                                {m.label}
                              </button>
                            ))}
                          </div>

                          {paymentMethod === 'qris' && (
                            <div className="mt-2.5 rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] p-3.5 flex flex-col items-center gap-2.5 text-center">
                              <p className="text-xs font-semibold text-[#231A16]">
                                {checkoutDynamicQris && !showStaticCheckoutQris
                                  ? 'Scan QRIS Dinamis Sebelum Kirim Pesanan'
                                  : 'Scan QRIS Sebelum Kirim Pesanan'}
                              </p>
                              <div ref={checkoutQrRef} className="inline-flex justify-center">
                                {checkoutDynamicQris && !showStaticCheckoutQris ? (
                                  <div className="bg-white p-2.5 rounded-xl border border-[#EAE0D2]">
                                    <QRCodeSVG value={checkoutDynamicQris} size={172} level="M" />
                                  </div>
                                ) : config.qrisImageUrl ? (
                                  <img
                                    src={config.qrisImageUrl}
                                    alt={`QRIS resmi ${config.storeName}`}
                                    className="w-48 h-auto max-h-60 object-contain rounded-xl bg-white p-2 border border-[#EAE0D2]"
                                  />
                                ) : (
                                  <div className="bg-white p-2.5 rounded-xl border border-[#EAE0D2]">
                                    <QRCodeSVG
                                      value={`QRIS|${config.storeName.toUpperCase()}|AMT:${checkoutTotal}`}
                                      size={164}
                                      level="M"
                                    />
                                  </div>
                                )}
                              </div>
                              <p className="text-[11px] font-semibold text-[#9C5312] tabular-nums">
                                Nominal Bayar: {formatRp(checkoutTotal)}
                              </p>
                              <div className="flex flex-wrap items-center justify-center gap-2">
                                <button
                                  type="button"
                                  disabled={downloadingQris}
                                  onClick={() =>
                                    void handleDownloadQrisPng({
                                      container: checkoutQrRef.current,
                                      useStaticImg: Boolean(
                                        (!checkoutDynamicQris || showStaticCheckoutQris) &&
                                          config.qrisImageUrl
                                      ),
                                      orderNumber: 'CHECKOUT',
                                      amount: checkoutTotal,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#EAE0D2] hover:bg-[#F7F1E7] text-[11px] font-semibold text-[#231A16] cursor-pointer"
                                >
                                  <Download className="w-3 h-3 text-[#C26D1F]" />
                                  {downloadingQris ? 'Menyiapkan...' : 'Download QRIS'}
                                </button>
                                {checkoutDynamicQris && config.qrisImageUrl && (
                                  <button
                                    type="button"
                                    onClick={() => setShowStaticCheckoutQris((v) => !v)}
                                    className="text-[11px] font-semibold text-[#9C5312] underline cursor-pointer"
                                  >
                                    {showStaticCheckoutQris
                                      ? 'Gunakan QRIS Dinamis'
                                      : 'Lihat QRIS Statis'}
                                  </button>
                                )}
                              </div>
                              <p className="text-[11px] text-[#6B5B53]">
                                {checkoutDynamicQris && !showStaticCheckoutQris
                                  ? `Nominal ${formatRp(checkoutTotal)} otomatis terisi saat dipindai.`
                                  : `Bayar tepat sebesar ${formatRp(checkoutTotal)}, lalu centang konfirmasi di bawah.`}
                              </p>
                              {deliveryType === 'seller_delivery' && (
                                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 w-full">
                                  Ongkir di atas adalah estimasi. Selisih ongkir riil akan dikonfirmasi penjual via WhatsApp.
                                </p>
                              )}
                            </div>
                          )}

                          {paymentMethod === 'transfer' && (
                            <div className="mt-2.5 space-y-2 rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] px-3 py-2.5 text-[11px]">
                              <p className="font-semibold text-[#231A16] tabular-nums">
                                Transfer Tepat Sebesar: <span className="text-[#9C5312]">{formatRp(checkoutTotal)}</span>
                              </p>
                              {hasBankInfo ? (
                                <div className="flex items-center justify-between gap-2 bg-white border border-[#EAE0D2] rounded-lg px-2.5 py-2">
                                  <div className="min-w-0">
                                    <span className="font-semibold text-[#231A16]">{config.bankName}</span>{' '}
                                    <span className="font-mono font-bold text-[#9C5312]">{config.bankAccountNumber}</span>
                                    {config.bankAccountHolder && (
                                      <span className="block text-[#6B5B53]">a.n. {config.bankAccountHolder}</span>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={handleCopyBank}
                                    className="px-2 py-1 rounded-lg bg-[#FDFBF7] border border-[#EAE0D2] font-semibold cursor-pointer shrink-0"
                                  >
                                    {copiedBank ? 'Tersalin' : 'Salin'}
                                  </button>
                                </div>
                              ) : (
                                <p className="text-[#6B5B53]">
                                  Rekening bank belum diatur. Silakan hubungi WhatsApp toko untuk informasi rekening.
                                </p>
                              )}
                              <p className="text-[#9C5312] font-medium">
                                Lakukan transfer sesuai nominal, centang konfirmasi di bawah, lalu kirim bukti transfer via WhatsApp.
                              </p>
                              {deliveryType === 'seller_delivery' && (
                                <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                                  Ongkir di atas adalah estimasi. Selisih ongkir riil akan dikonfirmasi penjual via WhatsApp.
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {cart.length > 0 && (
                  <div className="p-5 border-t border-[#EAE0D2] space-y-2.5 bg-[#FDFBF7]">
                    {deliveryType === 'seller_delivery' && (
                      <div className="space-y-1 text-xs tabular-nums">
                        <div className="flex justify-between text-[#6B5B53]">
                          <span>Subtotal Produk</span>
                          <span>{formatRp(subtotal)}</span>
                        </div>
                        <div className="flex justify-between text-[#6B5B53]">
                          <span>Est. Ongkos Kirim</span>
                          <span>{estimatedShippingFee > 0 ? formatRp(estimatedShippingFee) : 'Konfirmasi WA'}</span>
                        </div>
                      </div>
                    )}
                    <div className="flex items-baseline justify-between">
                      <span className="text-sm text-[#6B5B53]">
                        {deliveryType === 'seller_delivery' ? 'Total Sementara' : 'Total Pesanan'}
                      </span>
                      <span className="text-xl font-bold text-[#9C5312] tabular-nums">{formatRp(checkoutTotal)}</span>
                    </div>
                    <label className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-[11px] text-[#231A16] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={paymentConfirmed}
                        onChange={(e) => setPaymentConfirmed(e.target.checked)}
                        className="w-4 h-4 accent-[#C26D1F] rounded mt-0.5 shrink-0 cursor-pointer"
                      />
                      <span className="leading-relaxed">
                        Saya sudah melakukan pembayaran sesuai nominal melalui{' '}
                        <strong className="font-semibold">
                          {paymentMethod === 'qris' ? 'QRIS' : 'Transfer Bank'}
                        </strong>{' '}
                        di atas.
                      </span>
                    </label>
                    <button
                      type="submit"
                      disabled={submitting || !config.isStoreOpen || !paymentConfirmed}
                      className="w-full py-3 rounded-xl bg-[#C26D1F] hover:bg-[#9C5312] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                      {submitting
                        ? 'Mengirim Pesanan...'
                        : !paymentConfirmed
                          ? 'Centang Konfirmasi Bayar untuk Kirim'
                          : 'Kirim Pesanan Sekarang'}
                    </button>
                  </div>
                )}
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal Lacak Pesanan Publik */}
      {trackOpen && (
        <div className="fixed inset-0 z-[75] bg-[#231A16]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#EAE0D2] rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EAE0D2] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#C26D1F]" />
                <h2 className="font-display text-lg font-semibold text-[#231A16]">
                  Lacak Pesanan Online
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTrackOpen(false)}
                className="p-1.5 rounded-lg text-[#6B5B53] hover:bg-[#F7F1E7] cursor-pointer"
                aria-label="Tutup pelacakan pesanan"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  openTrackerForOrder(trackInput);
                }}
                className="flex gap-2"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#8E7D74] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={trackInput}
                    onChange={(e) => setTrackInput(e.target.value)}
                    placeholder="Masukkan nomor pesanan (mis. BN-ONL-123456)"
                    className="w-full rounded-xl border border-[#E2D6C5] bg-[#FDFBF7] pl-9 pr-3 py-2.5 text-sm font-mono outline-none focus:border-[#C26D1F]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-[#231A16] hover:bg-[#C26D1F] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer shrink-0"
                >
                  Lacak
                </button>
              </form>

              {recentOrders.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-[#6B5B53]">
                    Pesanan terakhir dari perangkat ini:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {recentOrders.map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => openTrackerForOrder(num)}
                        className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold border cursor-pointer transition-colors ${
                          activeTrackId === num
                            ? 'bg-[#231A16] border-[#231A16] text-white'
                            : 'bg-[#FDFBF7] border-[#EAE0D2] text-[#231A16] hover:bg-[#F7F1E7]'
                        }`}
                      >
                        #{num}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {trackLoading && (
                <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-2xl p-6 text-center text-xs text-[#6B5B53] animate-pulse">
                  Memeriksa status pesanan...
                </div>
              )}

              {!trackLoading && trackError && (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-[#9F1239]">
                  {trackError}
                </div>
              )}

              {!trackLoading && !trackError && !trackedOrder && (
                <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-2xl p-6 text-center space-y-1.5">
                  <p className="text-sm font-medium text-[#231A16]">
                    Pantau Progres Pesanan Secara Real-Time
                  </p>
                  <p className="text-xs text-[#6B5B53]">
                    Masukkan kode pesanan yang Anda terima setelah checkout (contoh: <span className="font-mono font-semibold">BN-ONL-123456</span>) untuk melihat status terbaru.
                  </p>
                </div>
              )}

              {!trackLoading && trackedOrder && (() => {
                const currentStepIdx = TRACK_STEPS.findIndex(
                  (s) => s.status === trackedOrder.status
                );
                const isCancelled = trackedOrder.status === 'cancelled';
                const isSellerDeliv =
                  trackedOrder.deliveryType === 'seller_delivery' ||
                  trackedOrder.deliveryType === 'delivery';
                const trackSubtotal =
                  trackedOrder.subtotal ??
                  trackedOrder.items.reduce((s, it) => s + it.price * it.qty, 0);
                const trackShipping = trackedOrder.shippingFee ?? 0;
                const deliveryText = isSellerDeliv
                  ? 'Antar oleh Penjual'
                  : trackedOrder.deliveryType === 'buyer_courier'
                    ? 'Kurir Diatur Pembeli'
                    : 'Ambil di Toko';
                const paymentText =
                  trackedOrder.paymentMethod === 'qris'
                    ? 'QRIS'
                    : trackedOrder.paymentMethod === 'transfer'
                      ? 'Transfer Bank'
                      : trackedOrder.paymentMethod === 'cash_pickup'
                        ? 'Cash di Toko'
                        : 'COD';
                const trackWaUrl = adminWa
                  ? `https://wa.me/${adminWa}?text=${encodeURIComponent(
                      `Halo ${config.storeName}, saya ingin menanyakan / konfirmasi pesanan #${trackedOrder.orderNumber} (Total ${formatRp(trackedOrder.total)}).`
                    )}`
                  : '';

                return (
                  <div className="space-y-4">
                    <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-2xl p-4 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-base font-bold text-[#231A16]">
                            #{trackedOrder.orderNumber}
                          </p>
                          <p className="text-[11px] text-[#6B5B53] mt-0.5 tabular-nums">
                            Dibuat: {formatDateTime(trackedOrder.createdAt)} · Update: {formatDateTime(trackedOrder.updatedAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#9C5312]">
                            {deliveryText} · {paymentText}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleRefreshTracker()}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#EAE0D2] hover:bg-[#F7F1E7] text-[11px] font-semibold text-[#231A16] cursor-pointer"
                            title="Segarkan status terbaru"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Refresh
                          </button>
                        </div>
                      </div>

                      {isCancelled ? (
                        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-[#9F1239]">
                          <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <div>
                            <p className="font-semibold">Pesanan Dibatalkan</p>
                            <p className="mt-0.5">
                              Silakan hubungi kami lewat WhatsApp jika ingin memesan ulang atau menanyakan detail pembatalan.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-4 gap-2 pt-1">
                          {TRACK_STEPS.map((step, idx) => {
                            const reached = currentStepIdx >= idx;
                            const isCurrent = currentStepIdx === idx;
                            return (
                              <div key={step.status} className="space-y-1.5 text-center">
                                <div
                                  className={`h-2 rounded-full transition-colors ${
                                    reached ? 'bg-emerald-600' : 'bg-[#EAE0D2]'
                                  }`}
                                />
                                <p
                                  className={`text-[11px] leading-tight ${
                                    isCurrent
                                      ? 'font-bold text-emerald-800'
                                      : reached
                                        ? 'font-semibold text-[#231A16]'
                                        : 'text-[#8E7D74]'
                                  }`}
                                >
                                  {step.label}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Rincian Item & Tagihan */}
                    <div className="bg-white border border-[#EAE0D2] rounded-2xl p-4 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#231A16]">
                        <PackageCheck className="w-4 h-4 text-[#C26D1F]" />
                        Rincian Pesanan
                      </div>
                      <div className="space-y-1.5 text-xs">
                        {trackedOrder.items.map((it, idx) => (
                          <div
                            key={`${trackedOrder.orderNumber}-${idx}`}
                            className="flex justify-between gap-2 tabular-nums"
                          >
                            <span className="text-[#231A16]">
                              {it.name} ({it.qty}x)
                            </span>
                            <span className="font-medium text-[#6B5B53] shrink-0">
                              {formatRp(it.price * it.qty)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="pt-2.5 border-t border-[#F3ECE1] space-y-1 text-xs tabular-nums">
                        {isSellerDeliv && (
                          <>
                            <div className="flex justify-between text-[#6B5B53]">
                              <span>Subtotal Produk</span>
                              <span>{formatRp(trackSubtotal)}</span>
                            </div>
                            <div className="flex justify-between text-[#6B5B53]">
                              <span>
                                Ongkos Kirim {trackedOrder.shippingConfirmed ? '(Final)' : '(Estimasi)'}
                              </span>
                              <span>{formatRp(trackShipping)}</span>
                            </div>
                          </>
                        )}
                        <div className="flex justify-between items-baseline pt-1">
                          <span className="font-semibold text-[#231A16]">Total Tagihan</span>
                          <span className="text-base font-bold text-[#9C5312]">
                            {formatRp(trackedOrder.total)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Alamat Toko untuk Ambil di Toko / Kurir Pembeli */}
                    {(trackedOrder.deliveryType === 'pickup' || trackedOrder.deliveryType === 'buyer_courier') && (
                      <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-2xl p-4 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#231A16]">
                            <MapPin className="w-4 h-4 text-[#C26D1F]" />
                            Alamat Toko (Ambil / Pickup Kurir)
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyAddress}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#EAE0D2] text-[11px] font-semibold cursor-pointer"
                          >
                            {copiedAddress ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                            {copiedAddress ? 'Tersalin' : 'Salin Alamat'}
                          </button>
                        </div>
                        <p className="text-[#4A3D36] leading-relaxed">{storeAddress}</p>
                      </div>
                    )}

                    {/* Pembayaran QRIS / Transfer Bank (Selalu dapat dicek ulang & diunduh di Lacak Pesanan) */}
                    {(() => {
                      const isActiveUnpaid =
                        trackedOrder.status !== 'completed' && trackedOrder.status !== 'cancelled';
                      const shouldShowPaymentPanel = isActiveUnpaid || showCompletedPayment;
                      const trackedDynamicQris =
                        trackedOrder.paymentMethod === 'qris'
                          ? buildDynamicQris(config.qrisPayload, trackedOrder.total)
                          : null;

                      if (trackedOrder.paymentMethod !== 'qris' && trackedOrder.paymentMethod !== 'transfer') {
                        return null;
                      }

                      return (
                        <div className="space-y-2">
                          {!isActiveUnpaid && (
                            <button
                              type="button"
                              onClick={() => setShowCompletedPayment((v) => !v)}
                              className="text-xs font-semibold text-[#9C5312] underline cursor-pointer"
                            >
                              {showCompletedPayment
                                ? 'Sembunyikan Info Pembayaran'
                                : trackedOrder.paymentMethod === 'qris'
                                  ? 'Lihat Ulang / Download QRIS Pembayaran'
                                  : 'Lihat Rekening Transfer'}
                            </button>
                          )}

                          {shouldShowPaymentPanel && trackedOrder.paymentMethod === 'qris' && (
                            <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-2xl p-4 flex flex-col items-center gap-3 text-center">
                              <p className="text-xs font-semibold text-[#231A16]">
                                {trackedDynamicQris
                                  ? `QRIS Dinamis · ${formatRp(trackedOrder.total)}`
                                  : `QRIS Pembayaran · ${formatRp(trackedOrder.total)}`}
                              </p>

                              <div ref={trackQrRef} className="inline-flex justify-center">
                                {trackedDynamicQris ? (
                                  <div className="bg-white p-3 rounded-xl border border-[#EAE0D2]">
                                    <QRCodeSVG value={trackedDynamicQris} size={180} level="M" />
                                  </div>
                                ) : config.qrisImageUrl ? (
                                  <img
                                    src={config.qrisImageUrl}
                                    alt={`QRIS ${config.storeName}`}
                                    className="w-48 h-auto max-h-60 object-contain rounded-xl bg-white p-2 border border-[#EAE0D2]"
                                  />
                                ) : (
                                  <QRCodeSVG
                                    value={`QRIS|${config.storeName.toUpperCase()}|ORD:${trackedOrder.orderNumber}|AMT:${trackedOrder.total}`}
                                    size={165}
                                    level="M"
                                  />
                                )}
                              </div>

                              <div className="flex flex-wrap items-center justify-center gap-2">
                                <button
                                  type="button"
                                  disabled={downloadingQris}
                                  onClick={() =>
                                    void handleDownloadQrisPng({
                                      container: trackQrRef.current,
                                      useStaticImg: Boolean(
                                        !trackedDynamicQris && config.qrisImageUrl
                                      ),
                                      orderNumber: trackedOrder.orderNumber,
                                      amount: trackedOrder.total,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#EAE0D2] hover:bg-[#F7F1E7] text-[11px] font-semibold text-[#231A16] cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5 text-[#C26D1F]" />
                                  {downloadingQris ? 'Menyiapkan...' : 'Download QRIS (PNG)'}
                                </button>
                              </div>
                            </div>
                          )}

                          {shouldShowPaymentPanel && trackedOrder.paymentMethod === 'transfer' && (
                            <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-2xl p-4 space-y-2 text-xs">
                              <div className="flex items-center gap-2 font-semibold text-[#231A16]">
                                <Landmark className="w-4 h-4 text-[#C26D1F]" />
                                Rekening Pembayaran · {formatRp(trackedOrder.total)}
                              </div>
                              {hasBankInfo && (
                                <div className="flex items-center justify-between gap-2 bg-white border border-[#EAE0D2] rounded-xl p-3">
                                  <div className="min-w-0">
                                    <p className="font-semibold text-[#231A16]">{config.bankName}</p>
                                    <p className="font-mono font-bold text-[#9C5312] tabular-nums">
                                      {config.bankAccountNumber}
                                    </p>
                                    {config.bankAccountHolder && (
                                      <p className="text-[11px] text-[#6B5B53]">
                                        a.n. {config.bankAccountHolder}
                                      </p>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={handleCopyBank}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#EAE0D2] text-[11px] font-semibold cursor-pointer shrink-0"
                                  >
                                    {copiedBank ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                                    {copiedBank ? 'Tersalin' : 'Salin'}
                                  </button>
                                </div>
                              )}
                              <p className="text-[#9C5312] font-medium">
                                Silahkan kirim bukti transfer dan konfirmasi via WhatsApp.
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {trackWaUrl && (
                      <a
                        href={trackWaUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                        Hubungi / Kirim Bukti via WhatsApp
                      </a>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
