import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ShoppingBag,
  Plus,
  Minus,
  X,
  CheckCircle2,
  MessageCircle,
  Lock,
  Search,
} from 'lucide-react';
import type {
  DeliveryType,
  OrderItem,
  ProductCategory,
  PublicProduct,
  PublicStoreConfig,
} from '../types';
import { formatRp, sanitizeWaPhone } from '../lib/format';
import { BAKERY_ASSETS } from '../data/assets';
import { ProductImage } from '../components/ProductImage';

interface StorefrontViewProps {
  config: PublicStoreConfig;
  products: PublicProduct[];
  loading: boolean;
  onSubmitOrder: (payload: {
    customerName: string;
    customerPhone: string;
    deliveryType: DeliveryType;
    address: string;
    note: string;
    paymentMethod: 'qris' | 'transfer' | 'cod';
    items: OrderItem[];
    total: number;
  }) => Promise<{ orderNumber: string; total: number } | null>;
  onBackToAdmin: () => void;
}

export function StorefrontView({
  config,
  products,
  loading,
  onSubmitOrder,
  onBackToAdmin,
}: StorefrontViewProps) {
  const [filterCat, setFilterCat] = useState<'Semua' | ProductCategory>('Semua');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('pickup');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'qris' | 'transfer' | 'cod'>('qris');
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState<{ orderNumber: string; total: number; paymentMethod: 'qris' | 'transfer' | 'cod' } | null>(null);

  const q = search.trim().toLowerCase();
  const visibleProducts = products.filter((p) => {
    const matchCat = filterCat === 'Semua' || p.category === filterCat;
    const matchQ = !q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  const cartCount = cart.reduce((s, i) => s + i.qty, 0);
  const cartTotal = cart.reduce((s, i) => s + i.price * i.qty, 0);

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

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0 || !customerName.trim() || !customerPhone.trim()) return;
    setSubmitting(true);
    try {
      const res = await onSubmitOrder({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        deliveryType,
        address: deliveryType === 'delivery' ? address.trim() : '',
        note: note.trim(),
        paymentMethod,
        items: cart,
        total: cartTotal,
      });
      if (res) {
        setConfirmed({ ...res, paymentMethod });
        setCart([]);
        setCustomerName('');
        setCustomerPhone('');
        setAddress('');
        setNote('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const adminWa = sanitizeWaPhone(config.whatsappNumber);
  const waConfirmUrl = confirmed
    ? `https://wa.me/${adminWa}?text=${encodeURIComponent(
        `Halo ${config.storeName}, saya sudah memesan lewat katalog online.\nNo. Pesanan: #${confirmed.orderNumber}\nTotal: ${formatRp(confirmed.total)}\nMetode: ${confirmed.paymentMethod.toUpperCase()}`
      )}`
    : '';

  return (
    <div className="min-h-screen bg-[#FDFBF7] text-[#231A16] flex flex-col">
      {/* Header Top Bar Contract (3 Zona) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#EAE0D2]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <a href="#top" className="font-display text-xl font-bold text-[#231A16] whitespace-nowrap shrink-0">
            {config.storeName}
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#6B5B53]">
            <button type="button" onClick={() => setFilterCat('Semua')} className="hover:text-[#231A16] cursor-pointer whitespace-nowrap shrink-0">
              Semua Menu
            </button>
            <button type="button" onClick={() => setFilterCat('Cookies')} className="hover:text-[#231A16] cursor-pointer whitespace-nowrap shrink-0">
              Cookies
            </button>
            <button type="button" onClick={() => setFilterCat('Puding')} className="hover:text-[#231A16] cursor-pointer whitespace-nowrap shrink-0">
              Puding
            </button>
            <button type="button" onClick={() => setFilterCat('Hampers')} className="hover:text-[#231A16] cursor-pointer whitespace-nowrap shrink-0">
              Hampers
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
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-3xl overflow-hidden border border-[#EAE0D2] h-full min-h-[260px] lg:min-h-[380px]">
                <img
                  src={BAKERY_ASSETS.hero}
                  alt="Koleksi cookies dan puding BuyaNoor"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Katalog Grid */}
        <section id="katalog" className="max-w-6xl mx-auto px-4 sm:px-6 pb-16 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EAE0D2] pb-4">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(['Semua', 'Cookies', 'Puding', 'Hampers'] as const).map((cat) => (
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
            <div className="bg-white border border-[#EAE0D2] rounded-2xl p-12 text-center text-sm text-[#6B5B53]">
              Menu yang Anda cari belum tersedia saat ini.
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
          <p>{config.storeName} · Cookies &amp; Puding Homemade</p>
          <div className="flex items-center gap-4">
            {config.instagramHandle && <span>{config.instagramHandle}</span>}
            <button
              type="button"
              onClick={onBackToAdmin}
              className="inline-flex items-center gap-1 text-[11px] text-[#9A8A81] hover:text-[#6B5B53] transition-colors cursor-pointer"
              aria-label="Akses Admin"
            >
              <Lock className="w-3 h-3" />
              Akses Admin
            </button>
          </div>
        </div>
      </footer>

      {/* Slide-over Keranjang & Checkout */}
      {drawerOpen && (
        <div className="fixed inset-0 z-[70] bg-[#231A16]/50 backdrop-blur-[2px] flex justify-end">
          <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl">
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
                    Pesanan sudah masuk ke dapur kami. Total tagihan{' '}
                    <span className="font-bold text-[#9C5312] tabular-nums">{formatRp(confirmed.total)}</span>.
                  </p>
                </div>

                {confirmed.paymentMethod === 'qris' && (
                  <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-2xl p-4 flex flex-col items-center gap-3">
                    <p className="text-xs font-semibold text-[#231A16]">
                      Scan QRIS untuk Pembayaran
                    </p>
                    {config.qrisImageUrl ? (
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
                    <p className="text-[11px] text-[#6B5B53]">
                      Pastikan nominal transfer sesuai total{' '}
                      <span className="font-semibold text-[#231A16]">{formatRp(confirmed.total)}</span> lalu konfirmasi via WhatsApp.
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

                        <div className="grid grid-cols-2 gap-2">
                          {[
                            { id: 'pickup', label: 'Ambil di Toko' },
                            { id: 'delivery', label: 'Antar / Kurir' },
                          ].map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setDeliveryType(opt.id as DeliveryType)}
                              className={`py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                                deliveryType === opt.id
                                  ? 'bg-[#231A16] border-[#231A16] text-white'
                                  : 'bg-white border-[#EAE0D2] text-[#6B5B53]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>

                        {deliveryType === 'delivery' && (
                          <textarea
                            required
                            rows={2}
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                            placeholder="Alamat lengkap pengiriman *"
                            className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2.5 text-sm outline-none focus:border-[#C26D1F]"
                          />
                        )}

                        <input
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="Catatan pesanan (opsional)"
                          className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2.5 text-sm outline-none focus:border-[#C26D1F]"
                        />

                        <div>
                          <p className="text-xs font-medium text-[#6B5B53] mb-1.5">Metode Pembayaran</p>
                          <div className="grid grid-cols-3 gap-2">
                            {([
                              { id: 'qris', label: 'QRIS' },
                              { id: 'transfer', label: 'Transfer' },
                              { id: 'cod', label: 'COD' },
                            ] as const).map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => setPaymentMethod(m.id)}
                                className={`py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                                  paymentMethod === m.id
                                    ? 'bg-[#C26D1F] border-[#C26D1F] text-white'
                                    : 'bg-white border-[#EAE0D2] text-[#6B5B53]'
                                }`}
                              >
                                {m.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {cart.length > 0 && (
                  <div className="p-5 border-t border-[#EAE0D2] space-y-3 bg-[#FDFBF7]">
                    <div className="flex items-baseline justify-between">
                      <span className="text-sm text-[#6B5B53]">Total Pesanan</span>
                      <span className="text-xl font-bold text-[#9C5312] tabular-nums">{formatRp(cartTotal)}</span>
                    </div>
                    <button
                      type="submit"
                      disabled={submitting || !config.isStoreOpen}
                      className="w-full py-3 rounded-xl bg-[#C26D1F] hover:bg-[#9C5312] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                      {submitting ? 'Mengirim Pesanan...' : 'Kirim Pesanan Sekarang'}
                    </button>
                  </div>
                )}
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
