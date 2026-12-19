import { useState } from 'react';
import {
  MessageCircle,
  Printer,
  CheckCircle2,
  ExternalLink,
  Clock,
  PackageCheck,
  XCircle,
  MapPin,
  Edit3,
  Check,
  X,
  FileSpreadsheet,
  Loader2,
} from 'lucide-react';
import {
  DEFAULT_STORE_ADDRESS,
  type OnlineOrder,
  type OrderStatus,
  type PublicStoreConfig,
  type ReceiptData,
} from '../types';
import { formatDateTime, formatRp, sanitizeWaPhone } from '../lib/format';
import { buildGoogleMapsPinUrl } from '../lib/shipping';

interface OnlineOrdersViewProps {
  orders: OnlineOrder[];
  storeConfig: PublicStoreConfig;
  onUpdateStatus: (order: OnlineOrder, nextStatus: OrderStatus) => Promise<void>;
  onUpdateShippingFee: (order: OnlineOrder, realShippingFee: number) => Promise<void>;
  onSyncToSheets?: (order: OnlineOrder) => Promise<void>;
  onOpenReceipt: (receipt: ReceiptData) => void;
  onOpenStorefront: () => void;
}

const STATUS_META: Record<OrderStatus, { label: string; color: string }> = {
  pending: { label: 'Menunggu', color: 'text-[#BE123C]' },
  processing: { label: 'Diproses', color: 'text-[#C26D1F]' },
  ready: { label: 'Siap Ambil/Kirim', color: 'text-sky-800' },
  completed: { label: 'Selesai', color: 'text-emerald-700' },
  cancelled: { label: 'Dibatalkan', color: 'text-[#6B5B53]' },
};

const WA_STAGE_LABEL: Record<OrderStatus, string> = {
  pending: 'Baru',
  processing: 'Diproses',
  ready: 'Siap',
  completed: 'Selesai',
  cancelled: 'Batal',
};

export function OnlineOrdersView({
  orders,
  storeConfig,
  onUpdateStatus,
  onUpdateShippingFee,
  onSyncToSheets,
  onOpenReceipt,
  onOpenStorefront,
}: OnlineOrdersViewProps) {
  const [filter, setFilter] = useState<'all' | OrderStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [editingShippingId, setEditingShippingId] = useState<string | null>(null);
  const [shippingInput, setShippingInput] = useState<number>(0);

  const storeAddress = (storeConfig.storeAddressLabel || '').trim() || DEFAULT_STORE_ADDRESS;

  const filtered = orders.filter((o) => filter === 'all' || o.status === filter);
  const countBy = (st: OrderStatus) => orders.filter((o) => o.status === st).length;

  const changeStatus = async (order: OnlineOrder, next: OrderStatus) => {
    setBusyId(order.id);
    try {
      await onUpdateStatus(order, next);
    } finally {
      setBusyId(null);
    }
  };

  const startEditShipping = (order: OnlineOrder) => {
    setEditingShippingId(order.id);
    setShippingInput(order.shippingFee ?? 0);
  };

  const saveShipping = async (order: OnlineOrder) => {
    setBusyId(order.id);
    try {
      await onUpdateShippingFee(order, Math.max(0, Math.round(Number(shippingInput) || 0)));
      setEditingShippingId(null);
    } finally {
      setBusyId(null);
    }
  };

  const hasBankInfo = Boolean(storeConfig.bankName && storeConfig.bankAccountNumber);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#9C5312]">Antrean Katalog Online Real-Time</p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#231A16] tracking-tight mt-0.5">
            Pesanan Online
          </h2>
        </div>

        <button
          type="button"
          onClick={onOpenStorefront}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] text-white text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          Buka Halaman Katalog Online
        </button>
      </div>

      {/* Filter status */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'all', label: `Semua (${orders.length})` },
          { id: 'pending', label: `Baru (${countBy('pending')})` },
          { id: 'processing', label: `Diproses (${countBy('processing')})` },
          { id: 'ready', label: `Siap (${countBy('ready')})` },
          { id: 'completed', label: `Selesai (${countBy('completed')})` },
          { id: 'cancelled', label: `Batal (${countBy('cancelled')})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id as 'all' | OrderStatus)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors tabular-nums ${
              filter === tab.id
                ? 'bg-[#231A16] text-white'
                : 'bg-white border border-[#EAE0D2] text-[#6B5B53] hover:text-[#231A16]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#EAE0D2] rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-medium text-[#231A16]">
            Belum ada pesanan pada kategori ini.
          </p>
          <p className="text-xs text-[#6B5B53]">
            Bagikan tautan Katalog Online ke pelanggan. Pesanan baru akan langsung masuk di sini dan membunyikan lonceng notifikasi.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((order) => {
            const meta = STATUS_META[order.status];
            const isSellerDelivery = order.deliveryType === 'seller_delivery' || order.deliveryType === 'delivery';
            const isBuyerCourier = order.deliveryType === 'buyer_courier';
            const itemSubtotal =
              order.subtotal ??
              order.items.reduce((s, it) => s + it.price * it.qty, 0);
            const shippingFee = order.shippingFee ?? 0;
            const hasPin = typeof order.deliveryLat === 'number' && typeof order.deliveryLng === 'number';
            const mapsUrl = hasPin
              ? buildGoogleMapsPinUrl(order.deliveryLat as number, order.deliveryLng as number)
              : '';
            const paymentLabel =
              order.paymentMethod === 'cash_pickup'
                ? 'Cash di Toko'
                : order.paymentMethod === 'transfer'
                  ? 'Transfer Bank'
                  : order.paymentMethod === 'cod'
                    ? 'COD (Lama)'
                    : 'QRIS';

            const waNumber = sanitizeWaPhone(order.customerPhone);
            const itemsSummary = order.items.map((it) => `${it.name} (${it.qty}x)`).join(', ');
            const trackUrl =
              typeof window !== 'undefined'
                ? `${window.location.origin}/?store=1&track=${encodeURIComponent(order.orderNumber)}`
                : '';
            const bankLine = hasBankInfo
              ? `Transfer ke: ${storeConfig.bankName} ${storeConfig.bankAccountNumber}${storeConfig.bankAccountHolder ? ` a.n. ${storeConfig.bankAccountHolder}` : ''}`
              : '';

            const waLines: string[] = [];
            if (order.status === 'pending') {
              waLines.push(
                `Halo ${order.customerName}, kami dari ${storeConfig.storeName} mengonfirmasi pesanan #${order.orderNumber} sudah kami terima.`
              );
              waLines.push(`Menu: ${itemsSummary}`);
              if (isSellerDelivery) {
                waLines.push(`Subtotal Produk: ${formatRp(itemSubtotal)}`);
                waLines.push(
                  `Ongkos Kirim${order.distanceKm ? ` (${order.distanceKm} km)` : ''}: ${formatRp(shippingFee)}${order.shippingConfirmed ? ' (Final)' : ' (Estimasi)'}`
                );
              }
              waLines.push(`Total Tagihan: ${formatRp(order.total)}`);
              waLines.push(`Metode Bayar: ${paymentLabel}`);
              if (order.paymentMethod === 'transfer') {
                if (bankLine) waLines.push(bankLine);
                waLines.push('Silahkan kirim bukti transfer dan konfirmasi via WhatsApp ini ya.');
              }
              if (mapsUrl) {
                waLines.push(`Titik Pengantaran: ${mapsUrl}`);
              }
              if (trackUrl) {
                waLines.push(`Lacak status pesanan: ${trackUrl}`);
              }
            } else if (order.status === 'processing') {
              waLines.push(
                `Halo ${order.customerName}, update pesanan #${order.orderNumber} dari ${storeConfig.storeName}:`
              );
              waLines.push(`Pesanan Anda (${itemsSummary}) sedang kami proses/buat di dapur.`);
              waLines.push(`Total Tagihan: ${formatRp(order.total)} (${paymentLabel})`);
              if (order.paymentMethod === 'transfer' && bankLine) {
                waLines.push(bankLine);
              }
              if (trackUrl) {
                waLines.push(`Pantau status pesanan: ${trackUrl}`);
              }
            } else if (order.status === 'ready') {
              waLines.push(
                `Halo ${order.customerName}, kabar gembira dari ${storeConfig.storeName}!`
              );
              waLines.push(`Pesanan #${order.orderNumber} (${itemsSummary}) sudah SIAP:`);
              if (isSellerDelivery) {
                waLines.push(
                  `Status: Pesanan SIAP DIANTAR ke alamat Anda (${order.address || '-'}${mapsUrl ? ` · ${mapsUrl}` : ''}).`
                );
              } else if (isBuyerCourier) {
                waLines.push(
                  `Status: Pesanan SIAP DI-PICKUP KURIR DI TOKO kami.`
                );
                waLines.push(`Alamat Pickup Toko: ${storeAddress}`);
              } else {
                waLines.push(
                  `Status: Pesanan SIAP DIAMBIL DI TOKO kami.`
                );
                waLines.push(`Alamat Toko: ${storeAddress}`);
              }
              waLines.push(`Total Tagihan: ${formatRp(order.total)} (${paymentLabel})`);
              if (order.paymentMethod === 'transfer') {
                if (bankLine) waLines.push(bankLine);
                waLines.push('Jika belum mengirim bukti transfer, silahkan kirimkan via WhatsApp ini ya.');
              }
              if (trackUrl) {
                waLines.push(`Cek status pesanan: ${trackUrl}`);
              }
            } else if (order.status === 'completed') {
              waLines.push(
                `Halo ${order.customerName}, pesanan #${order.orderNumber} dari ${storeConfig.storeName} telah SELESAI & LUNAS (${formatRp(order.total)}).`
              );
              waLines.push(
                'Terima kasih sudah berbelanja di toko kami! Semoga suka dan ditunggu pesanan berikutnya ya.'
              );
            } else {
              waLines.push(
                `Halo ${order.customerName}, kami informasikan bahwa pesanan #${order.orderNumber} di ${storeConfig.storeName} dibatalkan.`
              );
              waLines.push(
                'Jika ada kekeliruan atau ingin memesan menu lain, silakan balas chat WhatsApp ini ya.'
              );
            }

            const waMessage = encodeURIComponent(waLines.join('\n'));
            const waStageLabel = WA_STAGE_LABEL[order.status];
            const isBusy = busyId === order.id;

            return (
              <div
                key={order.id}
                className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#F3ECE1] pb-3.5">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[#231A16]">
                        #{order.orderNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${meta.color}`}>{meta.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#6B5B53] tabular-nums">
                        {formatDateTime(order.createdAt)}
                      </span>
                    </div>
                    <h3 className="font-semibold text-base text-[#231A16]">
                      {order.customerName}{' '}
                      <span className="font-normal text-sm text-[#6B5B53]">
                        ({order.customerPhone})
                      </span>
                    </h3>
                    <p className="text-xs text-[#6B5B53]">
                      {isSellerDelivery
                        ? `Antar oleh Penjual: ${order.address || '-'}`
                        : isBuyerCourier
                          ? 'Kurir Diatur Pembeli (Pickup di Toko)'
                          : 'Ambil di Toko'}
                      {order.note ? ` · Catatan: ${order.note}` : ''}
                    </p>

                    {isSellerDelivery && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                        {order.distanceKm !== undefined && (
                          <span className="font-semibold text-[#9C5312] tabular-nums">
                            Jarak ±{order.distanceKm} km
                          </span>
                        )}
                        {order.shippingZone && !order.distanceKm && (
                          <span className="text-[#6B5B53]">{order.shippingZone}</span>
                        )}
                        <span
                          className={`font-semibold ${
                            order.shippingConfirmed ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {order.shippingConfirmed ? 'Ongkir final' : 'Ongkir estimasi'}
                        </span>
                        {mapsUrl && (
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-sky-800 hover:underline"
                          >
                            <MapPin className="w-3 h-3" />
                            Buka Titik di Maps
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="sm:text-right shrink-0">
                    <p className="text-xl font-bold text-[#9C5312] tabular-nums">
                      {formatRp(order.total)}
                    </p>
                    {isSellerDelivery && (
                      <p className="text-[11px] text-[#6B5B53] tabular-nums">
                        Produk {formatRp(itemSubtotal)} + Ongkir {formatRp(shippingFee)}
                      </p>
                    )}
                    <p className="text-xs text-[#6B5B53] mt-0.5">
                      {paymentLabel}
                      {order.stockDeducted ? ' · Stok terpotong' : ''}
                    </p>
                  </div>
                </div>

                {/* Daftar item */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {order.items.map((item, idx) => (
                    <div
                      key={`${order.id}-it-${idx}`}
                      className="flex justify-between gap-2 bg-[#FDFBF7] px-3 py-2 rounded-lg tabular-nums"
                    >
                      <span className="text-[#231A16] font-medium truncate">
                        {item.name} ({item.qty}x)
                      </span>
                      <span className="text-[#6B5B53] shrink-0">
                        {formatRp(item.price * item.qty)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Koreksi Ongkir Riil (khusus Antar oleh Penjual) */}
                {isSellerDelivery && order.status !== 'completed' && order.status !== 'cancelled' && (
                  <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    {editingShippingId === order.id ? (
                      <div className="flex flex-wrap items-center gap-2 w-full">
                        <span className="font-medium text-[#231A16]">Ongkir Riil (Rp):</span>
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          value={shippingInput}
                          onChange={(e) => setShippingInput(Number(e.target.value) || 0)}
                          className="w-32 rounded-lg border border-[#E2D6C5] bg-white px-2.5 py-1.5 text-xs font-semibold tabular-nums outline-none focus:border-[#C26D1F]"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => saveShipping(order)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Simpan Ongkir
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingShippingId(null)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#EAE0D2] bg-white text-[#6B5B53] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          Batal
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="text-[#6B5B53]">
                          Sesuaikan tarif kurir riil sebelum menagih total final via WhatsApp.
                        </span>
                        <button
                          type="button"
                          onClick={() => startEditShipping(order)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-[#231A16] font-semibold cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#C26D1F]" />
                          Atur / Koreksi Ongkir
                        </button>
                      </>
                    )}
                  </div>
                )}

                {/* Tombol aksi */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {order.status === 'pending' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => changeStatus(order, 'processing')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C26D1F] hover:bg-[#9C5312] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        Terima &amp; Proses
                      </button>
                    )}

                    {order.status === 'processing' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => changeStatus(order, 'ready')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        Tandai Siap
                      </button>
                    )}

                    {(order.status === 'processing' || order.status === 'ready') && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => changeStatus(order, 'completed')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Selesai &amp; Lunas
                      </button>
                    )}

                    {(order.status === 'pending' || order.status === 'processing' || order.status === 'ready') && (
                      <button
                        type="button"
                        disabled={isBusy}
                        title={
                          order.stockDeducted
                            ? 'Batalkan pesanan & kembalikan stok produk otomatis'
                            : 'Batalkan pesanan'
                        }
                        onClick={() => changeStatus(order, 'cancelled')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE0D2] hover:bg-rose-50 text-[#B91C1C] text-xs font-semibold cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Batalkan
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {order.status === 'completed' && onSyncToSheets && (
                      <button
                        type="button"
                        disabled={syncingId === order.id}
                        onClick={async () => {
                          setSyncingId(order.id);
                          try {
                            await onSyncToSheets(order);
                          } finally {
                            setSyncingId(null);
                          }
                        }}
                        title="Kirim / perbarui baris pesanan ini ke Google Sheets"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-emerald-50 text-emerald-800 text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {syncingId === order.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                        )}
                        Kirim ke Sheets
                      </button>
                    )}
                    {waNumber && (
                      <a
                        href={`https://wa.me/${waNumber}?text=${waMessage}`}
                        target="_blank"
                        rel="noreferrer"
                        title={`Kirim pesan WhatsApp tahap ${waStageLabel}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-emerald-50 text-emerald-800 text-xs font-semibold transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WA · {waStageLabel}
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onOpenReceipt({
                          orderNumber: order.orderNumber,
                          date: formatDateTime(order.createdAt),
                          customerName: order.customerName,
                          customerPhone: order.customerPhone,
                          items: order.items,
                          subtotal: itemSubtotal,
                          shippingFee: isSellerDelivery ? shippingFee : 0,
                          total: order.total,
                          paymentMethod: order.paymentMethod,
                          statusLabel: meta.label.toUpperCase(),
                          source: 'online',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-[#231A16] text-xs font-semibold cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Struk
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
