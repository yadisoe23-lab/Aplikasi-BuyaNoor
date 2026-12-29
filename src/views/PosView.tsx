import { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  QrCode,
  Banknote,
  Receipt,
  CheckCircle2,
  X,
  Landmark,
  Copy,
  Check,
} from 'lucide-react';
import type {
  OrderItem,
  PaymentMethod,
  ProductCategory,
  PublicProduct,
  ReceiptData,
  TransactionRecord,
  UserRole,
} from '../types';
import { formatDateTime, formatRp, slugId } from '../lib/format';
import { buildDynamicQris } from '../lib/qris';
import { ProductImage } from '../components/ProductImage';
import {
  POS_SORT_OPTIONS,
  SORT_STORAGE_KEYS,
  matchesProductStockFilter,
  readStoredSort,
  sortProducts,
  writeStoredSort,
  type ProductSortKey,
  type StockStatusFilter,
} from '../lib/catalogSort';

interface PosViewProps {
  categories: string[];
  products: PublicProduct[];
  transactions: TransactionRecord[];
  sessionReceipts: ReceiptData[];
  userRole: UserRole;
  storeName: string;
  qrisImageUrl?: string;
  qrisPayload?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountHolder?: string;
  onConfirmPayment: (payload: {
    customerName: string;
    items: OrderItem[];
    total: number;
    paymentMethod: PaymentMethod;
    submissionKey?: string;
  }) => Promise<ReceiptData | null>;
  onOpenReceipt: (receipt: ReceiptData) => void;
}

export function PosView({
  categories,
  products,
  transactions,
  sessionReceipts,
  userRole,
  storeName,
  qrisImageUrl,
  qrisPayload,
  bankName,
  bankAccountNumber,
  bankAccountHolder,
  onConfirmPayment,
  onOpenReceipt,
}: PosViewProps) {
  const [filterCat, setFilterCat] = useState<'Semua' | ProductCategory>('Semua');
  const [stockFilter, setStockFilter] = useState<StockStatusFilter>('all');
  const [sortKey, setSortKey] = useState<ProductSortKey>(() =>
    readStoredSort(
      SORT_STORAGE_KEYS.pos,
      POS_SORT_OPTIONS.map((o) => o.value),
      'name_asc'
    )
  );
  const [search, setSearch] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [qrisOpen, setQrisOpen] = useState(false);
  const [cashOpen, setCashOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [cashReceived, setCashReceived] = useState('');
  const [paymentVerified, setPaymentVerified] = useState(false);
  const [copiedBank, setCopiedBank] = useState(false);
  const [showStaticQris, setShowStaticQris] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const checkoutLockRef = useRef(false);
  const submissionKeyRef = useRef('');

  const filterCategories = useMemo(
    () => ['Semua', ...(categories.length > 0 ? categories : ['Cookies', 'Puding', 'Hampers'])],
    [categories]
  );

  useEffect(() => {
    writeStoredSort(SORT_STORAGE_KEYS.pos, sortKey);
  }, [sortKey]);

  useEffect(() => {
    submissionKeyRef.current = '';
  }, [cart, customerName]);

  useEffect(() => {
    if (filterCat !== 'Semua' && !filterCategories.includes(filterCat)) {
      setFilterCat('Semua');
    }
  }, [filterCat, filterCategories]);

  const q = search.trim().toLowerCase();
  const filtered = sortProducts(
    products.filter((p) => {
      const matchCat = filterCat === 'Semua' || p.category === filterCat;
      const matchQ = !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
      return matchCat && matchQ && matchesProductStockFilter(p, stockFilter);
    }),
    sortKey
  );

  const cartTotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const cartCount = cart.reduce((s, i) => s + i.qty, 0);

  useEffect(() => {
    setPaymentVerified(false);
  }, [cart, cartTotal]);

  const parsedCashReceived = cashReceived.trim() === '' ? null : Number(cashReceived);
  const isCashInsufficient =
    parsedCashReceived !== null && Number.isFinite(parsedCashReceived) && parsedCashReceived < cartTotal;
  const cashChange =
    parsedCashReceived !== null && Number.isFinite(parsedCashReceived)
      ? parsedCashReceived - cartTotal
      : 0;

  const dynamicQrisString = useMemo(() => {
    if (!qrisOpen || cartTotal <= 0) return null;
    return buildDynamicQris(qrisPayload, cartTotal);
  }, [qrisOpen, qrisPayload, cartTotal]);

  const addToCart = (product: PublicProduct) => {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        if (existing.qty >= product.stock) return prev;
        return prev.map((i) =>
          i.productId === product.id ? { ...i, qty: i.qty + 1 } : i
        );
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

  const handleCheckout = async (method: PaymentMethod) => {
    if (cart.length === 0 || checkoutLockRef.current) return;
    checkoutLockRef.current = true;
    setSubmitting(true);
    if (!submissionKeyRef.current) {
      submissionKeyRef.current = slugId('pos');
    }
    try {
      const receipt = await onConfirmPayment({
        customerName: customerName.trim() || 'Pelanggan Umum',
        items: cart,
        total: cartTotal,
        paymentMethod: method,
        submissionKey: submissionKeyRef.current,
      });
      if (receipt) {
        submissionKeyRef.current = '';
        setCart([]);
        setCustomerName('');
        setQrisOpen(false);
        setCashOpen(false);
        setTransferOpen(false);
        setCashReceived('');
        setPaymentVerified(false);
        setShowStaticQris(false);
        onOpenReceipt(receipt);
      } else {
        submissionKeyRef.current = '';
      }
    } finally {
      checkoutLockRef.current = false;
      setSubmitting(false);
    }
  };

  const openDraftReceipt = (method: PaymentMethod = 'qris') => {
    if (cart.length === 0) return;
    onOpenReceipt({
      orderNumber: `DRAFT-${String(Date.now()).slice(-4)}`,
      date: new Date().toLocaleString('id-ID'),
      customerName: customerName.trim() || 'Pelanggan Umum',
      items: cart,
      total: cartTotal,
      paymentMethod: method,
      statusLabel: 'BELUM LUNAS',
      source: 'pos',
    });
  };

  const handleCopyBank = async () => {
    if (!bankAccountNumber) return;
    try {
      await navigator.clipboard.writeText(bankAccountNumber);
      setCopiedBank(true);
      window.setTimeout(() => setCopiedBank(false), 2000);
    } catch {
      // Abaikan jika clipboard diblokir browser
    }
  };

  const hasBankInfo = Boolean(bankName && bankAccountNumber);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-[#9C5312]">Kasir &amp; Pembayaran Langsung</p>
        <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#231A16] tracking-tight mt-0.5">
          Katalog &amp; POS QRIS
        </h2>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-5">
          {/* Filter bar */}
          <div className="bg-white border border-[#EAE0D2] rounded-2xl p-3.5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {filterCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFilterCat(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      filterCat === cat
                        ? 'bg-[#231A16] text-white'
                        : 'text-[#6B5B53] hover:bg-[#F7F1E7] hover:text-[#231A16]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="relative sm:w-56">
                <Search className="w-4 h-4 text-[#8E7D74] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari produk kasir..."
                  className="w-full rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] pl-9 pr-3 py-1.5 text-sm outline-none focus:border-[#C26D1F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-2 border-t border-[#F3ECE1]">
              <select
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value as StockStatusFilter)}
                aria-label="Filter ketersediaan stok kasir"
                className="rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] px-3 py-1.5 text-xs font-semibold text-[#231A16] outline-none focus:border-[#C26D1F] cursor-pointer whitespace-nowrap"
              >
                <option value="all">Semua Stok</option>
                <option value="in_stock">Tersedia</option>
                <option value="low">Menipis</option>
                <option value="out">Habis</option>
              </select>
              <select
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value as ProductSortKey)}
                aria-label="Urutkan produk kasir"
                className="rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] px-3 py-1.5 text-xs font-semibold text-[#231A16] outline-none focus:border-[#C26D1F] cursor-pointer whitespace-nowrap"
              >
                {POS_SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    Urut: {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Grid produk */}
          {filtered.length === 0 ? (
            <div className="bg-white border border-[#EAE0D2] rounded-2xl p-10 text-center text-sm text-[#6B5B53] space-y-3">
              <p>Tidak ada produk yang cocok dengan pencarian atau filter stok Anda.</p>
              {(search.trim() || filterCat !== 'Semua' || stockFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setFilterCat('Semua');
                    setStockFilter('all');
                  }}
                  className="inline-flex px-3.5 py-1.5 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer"
                >
                  Reset Filter
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((p) => {
                const isOut = p.stock <= 0;
                const inCart = cart.find((i) => i.productId === p.id);
                return (
                  <div
                    key={p.id}
                    className={`bg-white border border-[#EAE0D2] rounded-2xl overflow-hidden flex flex-col ${
                      isOut ? 'opacity-60' : ''
                    }`}
                  >
                    <ProductImage
                      src={p.imageUrl}
                      alt={p.name}
                      category={p.category}
                      className="w-full aspect-[4/3]"
                    />
                    <div className="p-4 flex-1 flex flex-col gap-2.5">
                      <div>
                        <p className="text-[11px] text-[#6B5B53]">
                          {p.category} ·{' '}
                          <span className={isOut ? 'text-[#B91C1C] font-semibold' : p.stock <= p.lowStockThreshold ? 'text-[#C26D1F] font-semibold' : ''}>
                            {isOut ? 'Habis' : `Stok ${p.stock}`}
                          </span>
                        </p>
                        <h3 className="font-semibold text-sm text-[#231A16] mt-0.5 leading-snug">
                          {p.name}
                        </h3>
                      </div>

                      <div className="mt-auto pt-2.5 border-t border-[#F3ECE1] flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-[#9C5312] tabular-nums">
                          {formatRp(p.price)}
                        </span>
                        <button
                          type="button"
                          disabled={isOut || (inCart ? inCart.qty >= p.stock : false)}
                          onClick={() => addToCart(p)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#231A16] hover:bg-[#C26D1F] disabled:bg-[#EAE0D2] disabled:text-[#8E7D74] text-white text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          {inCart ? `(${inCart.qty})` : 'Tambah'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Riwayat Transaksi (Khusus Kasir: tampilkan struk harian tanpa data laba privat, reset besok) */}
          <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5">
            <h3 className="font-semibold text-sm text-[#231A16] mb-3">
              {userRole === 'kasir'
                ? 'Struk Transaksi Hari Ini (Reset Otomatis Besok)'
                : 'Riwayat Transaksi Terakhir'}
            </h3>

            {userRole === 'kasir' ? (
              sessionReceipts.length === 0 ? (
                <p className="text-xs text-[#6B5B53] py-4 text-center">
                  Transaksi yang Anda selesaikan hari ini akan tersimpan di sini untuk cetak ulang struk, dan otomatis kosong kembali besok.
                </p>
              ) : (
                <div className="divide-y divide-[#F3ECE1]">
                  {sessionReceipts.map((r) => (
                    <div key={r.orderNumber} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#231A16] truncate">
                          #{r.orderNumber} · {r.customerName}
                        </p>
                        <p className="text-[#6B5B53] mt-0.5 tabular-nums truncate">
                          {r.date} · {r.paymentMethod.toUpperCase()}
                          {r.staffName ? ` · Kasir: ${r.staffName}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-bold text-emerald-800 tabular-nums">
                          {formatRp(r.total)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(r)}
                          className="px-2.5 py-1 rounded-lg border border-[#EAE0D2] hover:bg-[#F7F1E7] text-[#231A16] font-medium cursor-pointer"
                        >
                          Struk
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : transactions.length === 0 ? (
              <p className="text-xs text-[#6B5B53] py-4 text-center">
                Belum ada transaksi yang dikonfirmasi lunas.
              </p>
            ) : (
              <div className="divide-y divide-[#F3ECE1]">
                {transactions.slice(0, 8).map((tx) => (
                  <div key={tx.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#231A16] truncate">
                        #{tx.orderNumber} · {tx.customerName}
                      </p>
                      <p className="text-[#6B5B53] mt-0.5 tabular-nums truncate">
                        {formatDateTime(tx.createdAt)} · {tx.source === 'online' ? 'Online' : 'POS'} · {tx.paymentMethod.toUpperCase()}
                        {tx.staffName ? ` · Petugas: ${tx.staffName}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-bold text-emerald-800 tabular-nums">
                        {formatRp(tx.total)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenReceipt({
                            orderNumber: tx.orderNumber,
                            date: formatDateTime(tx.createdAt),
                            customerName: tx.customerName,
                            items: tx.items,
                            total: tx.total,
                            paymentMethod: tx.paymentMethod,
                            statusLabel: 'LUNAS',
                            source: tx.source,
                            staffName: tx.staffName,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg border border-[#EAE0D2] hover:bg-[#F7F1E7] text-[#231A16] font-medium cursor-pointer"
                      >
                        Struk
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Panel Keranjang Kasir */}
        <div className="xl:col-span-4 xl:sticky xl:top-20 bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#F3ECE1] pb-3">
            <div>
              <h3 className="font-semibold text-base text-[#231A16]">Keranjang Kasir</h3>
              <p className="text-xs text-[#6B5B53] tabular-nums">{cartCount} item dipilih</p>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs font-semibold text-[#BE123C] hover:underline cursor-pointer"
              >
                Kosongkan
              </button>
            )}
          </div>

          <div>
            <label htmlFor="pos-cust" className="block text-xs font-medium text-[#6B5B53] mb-1">
              Nama Pelanggan
            </label>
            <input
              id="pos-cust"
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Contoh: Kak Rina (Umum)"
              className="w-full rounded-xl border border-[#E2D6C5] bg-[#FDFBF7] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]"
            />
          </div>

          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {cart.length === 0 ? (
              <p className="text-xs text-[#8E7D74] text-center py-8">
                Pilih produk di samping untuk mulai transaksi.
              </p>
            ) : (
              cart.map((item) => (
                <div
                  key={item.productId}
                  className="bg-[#FDFBF7] border border-[#F0E8DC] rounded-xl p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#231A16] truncate">{item.name}</p>
                    <p className="text-[11px] text-[#6B5B53] tabular-nums">
                      {formatRp(item.price)} / pcs
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateQty(item.productId, -1)}
                      className="w-6 h-6 rounded-md bg-white border border-[#EAE0D2] flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-6 text-center text-xs font-bold tabular-nums">{item.qty}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.productId, 1)}
                      className="w-6 h-6 rounded-md bg-white border border-[#EAE0D2] flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCart((prev) => prev.filter((i) => i.productId !== item.productId))}
                      className="p-1 text-[#8E7D74] hover:text-[#BE123C] cursor-pointer ml-0.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="pt-3 border-t border-[#F3ECE1] flex items-baseline justify-between">
            <span className="text-sm font-medium text-[#6B5B53]">Total Tagihan</span>
            <span className="text-2xl font-bold text-[#9C5312] tabular-nums">
              {formatRp(cartTotal)}
            </span>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={cart.length === 0 || submitting}
              onClick={() => {
                setShowStaticQris(false);
                setPaymentVerified(false);
                setQrisOpen(true);
              }}
              className="w-full py-3 px-4 rounded-xl bg-[#C26D1F] hover:bg-[#9C5312] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              Bayar via QRIS
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={cart.length === 0 || submitting}
                onClick={() => {
                  setCashReceived('');
                  setPaymentVerified(false);
                  setCashOpen(true);
                }}
                className="py-2.5 px-3 rounded-xl border border-[#EAE0D2] hover:bg-[#F7F1E7] disabled:opacity-50 text-[#231A16] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Banknote className="w-3.5 h-3.5" />
                Cash / Tunai
              </button>
              <button
                type="button"
                disabled={cart.length === 0 || submitting}
                onClick={() => {
                  setPaymentVerified(false);
                  setTransferOpen(true);
                }}
                className="py-2.5 px-3 rounded-xl border border-[#EAE0D2] hover:bg-[#F7F1E7] disabled:opacity-50 text-[#231A16] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Landmark className="w-3.5 h-3.5" />
                Transfer
              </button>
            </div>

            <button
              type="button"
              disabled={cart.length === 0}
              onClick={() => openDraftReceipt('qris')}
              className="w-full py-2.5 px-3 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5" />
              Draft Struk
            </button>
          </div>
        </div>
      </div>

      {/* Modal QRIS Dinamis & Statis */}
      {qrisOpen && (
        <div className="fixed inset-0 z-[70] bg-[#231A16]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#EAE0D2] rounded-2xl max-w-sm w-full p-6 text-center space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#231A16]">
                Pembayaran QRIS
              </h3>
              <button
                type="button"
                onClick={() => {
                  setQrisOpen(false);
                  setPaymentVerified(false);
                }}
                className="text-[#6B5B53] hover:text-[#231A16] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-3">
              <p className="text-xs text-[#6B5B53] tabular-nums">
                Total Pembayaran ({cartCount} item)
              </p>
              <p className="text-2xl font-bold text-[#9C5312] tabular-nums mt-0.5">
                {formatRp(cartTotal)}
              </p>
              <p className="text-[11px] text-[#6B5B53] truncate mt-1">
                {customerName.trim() || 'Pelanggan Umum'} · {cart.map((i) => `${i.name} (${i.qty}x)`).join(', ')}
              </p>
            </div>

            <div className="flex flex-col items-center gap-2 py-1">
              <div className="p-3 bg-white border border-[#EAE0D2] rounded-xl flex items-center justify-center">
                {dynamicQrisString && !showStaticQris ? (
                  <QRCodeSVG value={dynamicQrisString} size={196} level="M" />
                ) : qrisImageUrl ? (
                  <img
                    src={qrisImageUrl}
                    alt={`QRIS resmi ${storeName}`}
                    className="w-52 h-auto max-h-64 object-contain rounded-lg"
                  />
                ) : (
                  <QRCodeSVG
                    value={`QRIS|${storeName.toUpperCase()}|AMT:${cartTotal}|TS:${Date.now()}`}
                    size={188}
                    level="M"
                  />
                )}
              </div>

              {dynamicQrisString && !showStaticQris ? (
                <span className="text-[11px] font-semibold text-emerald-800">
                  QRIS Dinamis · Nominal otomatis terisi: {formatRp(cartTotal)}
                </span>
              ) : qrisImageUrl ? (
                <span className="text-[11px] font-semibold text-amber-800">
                  QRIS Statis Merchant Aktif
                </span>
              ) : null}

              {dynamicQrisString && qrisImageUrl && (
                <button
                  type="button"
                  onClick={() => setShowStaticQris((v) => !v)}
                  className="text-[11px] font-semibold text-[#9C5312] underline cursor-pointer"
                >
                  {showStaticQris ? 'Kembali ke QRIS Dinamis Otomatis' : 'Tampilkan Gambar QRIS Statis'}
                </button>
              )}
            </div>

            <p className="text-xs text-[#6B5B53]">
              {dynamicQrisString && !showStaticQris
                ? 'Saat pelanggan memindai kode di atas, nominal pembayaran otomatis sesuai tagihan. Cek notifikasi merchant sebelum konfirmasi lunas.'
                : qrisImageUrl
                  ? 'Pelanggan dapat scan dari GoPay, OVO, DANA, ShopeePay, atau Mobile Banking sesuai nominal di atas.'
                  : 'Unggah gambar QRIS asli merchant Anda di tab Pengaturan agar pembayaran masuk langsung ke rekening toko.'}
            </p>

            <label className="flex items-start gap-2.5 text-left bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 text-xs text-[#231A16] cursor-pointer">
              <input
                type="checkbox"
                checked={paymentVerified}
                onChange={(e) => setPaymentVerified(e.target.checked)}
                className="w-4 h-4 accent-emerald-700 rounded mt-0.5 shrink-0 cursor-pointer"
              />
              <span className="leading-relaxed">
                Saya sudah memverifikasi dana QRIS masuk sebesar{' '}
                <strong className="font-semibold tabular-nums">{formatRp(cartTotal)}</strong>.
              </span>
            </label>

            <div className="space-y-2">
              <button
                type="button"
                disabled={submitting || !paymentVerified}
                onClick={() => handleCheckout('qris')}
                className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submitting ? 'Memproses...' : 'Ya, Selesaikan & Cetak Struk'}
              </button>
              <button
                type="button"
                onClick={() => openDraftReceipt('qris')}
                className="w-full py-2.5 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-[#231A16] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5" />
                Cetak / Preview Draft Struk
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Transfer Bank */}
      {transferOpen && (
        <div className="fixed inset-0 z-[70] bg-[#231A16]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#EAE0D2] rounded-2xl max-w-sm w-full p-6 text-center space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#231A16] inline-flex items-center gap-2">
                <Landmark className="w-4 h-4 text-[#C26D1F]" />
                Pembayaran Transfer Bank
              </h3>
              <button
                type="button"
                onClick={() => {
                  setTransferOpen(false);
                  setPaymentVerified(false);
                }}
                className="text-[#6B5B53] hover:text-[#231A16] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-3">
              <p className="text-xs text-[#6B5B53] tabular-nums">
                Nominal Transfer ({cartCount} item)
              </p>
              <p className="text-2xl font-bold text-[#9C5312] tabular-nums mt-0.5">
                {formatRp(cartTotal)}
              </p>
              <p className="text-[11px] text-[#6B5B53] truncate mt-1">
                {customerName.trim() || 'Pelanggan Umum'} · {cart.map((i) => `${i.name} (${i.qty}x)`).join(', ')}
              </p>
            </div>

            <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-4 text-left space-y-2">
              <p className="text-xs font-semibold text-[#231A16]">Rekening Tujuan</p>
              {hasBankInfo ? (
                <div className="flex items-center justify-between gap-3 bg-white border border-[#EAE0D2] rounded-xl p-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#231A16]">{bankName}</p>
                    <p className="font-mono text-base font-bold text-[#9C5312] tabular-nums mt-0.5">
                      {bankAccountNumber}
                    </p>
                    {bankAccountHolder && (
                      <p className="text-[11px] text-[#6B5B53] mt-0.5">
                        a.n. {bankAccountHolder}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyBank}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#EAE0D2] bg-[#FDFBF7] hover:bg-[#F7F1E7] text-[11px] font-semibold text-[#231A16] cursor-pointer shrink-0"
                  >
                    {copiedBank ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedBank ? 'Tersalin' : 'Salin'}
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[#6B5B53] bg-white border border-[#EAE0D2] rounded-xl p-3">
                  Nomor rekening belum diatur. Pemilik dapat mengisi nama bank &amp; nomor rekening di menu Pengaturan agar muncul di kasir.
                </p>
              )}
            </div>

            <label className="flex items-start gap-2.5 text-left bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 text-xs text-[#231A16] cursor-pointer">
              <input
                type="checkbox"
                checked={paymentVerified}
                onChange={(e) => setPaymentVerified(e.target.checked)}
                className="w-4 h-4 accent-emerald-700 rounded mt-0.5 shrink-0 cursor-pointer"
              />
              <span className="leading-relaxed">
                Saya sudah memverifikasi bukti transfer masuk sebesar{' '}
                <strong className="font-semibold tabular-nums">{formatRp(cartTotal)}</strong>.
              </span>
            </label>

            <div className="space-y-2">
              <button
                type="button"
                disabled={submitting || !paymentVerified}
                onClick={() => handleCheckout('transfer')}
                className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submitting ? 'Memproses...' : 'Ya, Selesaikan & Cetak Struk'}
              </button>
              <button
                type="button"
                onClick={() => openDraftReceipt('transfer')}
                className="w-full py-2.5 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-[#231A16] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5" />
                Cetak / Preview Draft Struk
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Cash / Tunai */}
      {cashOpen && (
        <div className="fixed inset-0 z-[70] bg-[#231A16]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#EAE0D2] rounded-2xl max-w-sm w-full p-6 text-center space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#231A16] inline-flex items-center gap-2">
                <Banknote className="w-4 h-4 text-[#C26D1F]" />
                Pembayaran Cash / Tunai
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCashOpen(false);
                  setCashReceived('');
                  setPaymentVerified(false);
                }}
                className="text-[#6B5B53] hover:text-[#231A16] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-3">
              <p className="text-xs text-[#6B5B53] tabular-nums">
                Total Tagihan ({cartCount} item)
              </p>
              <p className="text-2xl font-bold text-[#9C5312] tabular-nums mt-0.5">
                {formatRp(cartTotal)}
              </p>
              <p className="text-[11px] text-[#6B5B53] truncate mt-1">
                {customerName.trim() || 'Pelanggan Umum'} · {cart.map((i) => `${i.name} (${i.qty}x)`).join(', ')}
              </p>
            </div>

            <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-3.5 text-left space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="pos-cash-received" className="text-xs font-semibold text-[#231A16]">
                  Uang Diterima (opsional)
                </label>
                <button
                  type="button"
                  onClick={() => setCashReceived(String(cartTotal))}
                  className="text-[11px] font-semibold text-[#9C5312] hover:underline cursor-pointer"
                >
                  Uang Pas
                </button>
              </div>
              <input
                id="pos-cash-received"
                type="number"
                min={0}
                step={500}
                inputMode="numeric"
                value={cashReceived}
                onChange={(e) => setCashReceived(e.target.value)}
                placeholder={`Contoh: ${cartTotal}`}
                className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3 py-2 text-sm font-semibold tabular-nums outline-none focus:border-[#C26D1F]"
              />
              {parsedCashReceived !== null && Number.isFinite(parsedCashReceived) && (
                <div
                  className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold tabular-nums ${
                    isCashInsufficient
                      ? 'bg-rose-50 text-[#B91C1C] border border-rose-200'
                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  }`}
                >
                  <span>{isCashInsufficient ? 'Uang kurang' : 'Kembalian'}</span>
                  <span>{formatRp(Math.abs(cashChange))}</span>
                </div>
              )}
            </div>

            <label className="flex items-start gap-2.5 text-left bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 text-xs text-[#231A16] cursor-pointer">
              <input
                type="checkbox"
                checked={paymentVerified}
                onChange={(e) => setPaymentVerified(e.target.checked)}
                className="w-4 h-4 accent-emerald-700 rounded mt-0.5 shrink-0 cursor-pointer"
              />
              <span className="leading-relaxed">
                Saya sudah menerima uang tunai sesuai nominal tagihan sebesar{' '}
                <strong className="font-semibold tabular-nums">{formatRp(cartTotal)}</strong>.
              </span>
            </label>

            <div className="space-y-2">
              <button
                type="button"
                disabled={submitting || !paymentVerified || isCashInsufficient}
                onClick={() => handleCheckout('tunai')}
                className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submitting ? 'Memproses...' : 'Ya, Selesaikan & Cetak Struk'}
              </button>
              <button
                type="button"
                onClick={() => openDraftReceipt('tunai')}
                className="w-full py-2.5 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-[#231A16] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5" />
                Cetak / Preview Draft Struk
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
