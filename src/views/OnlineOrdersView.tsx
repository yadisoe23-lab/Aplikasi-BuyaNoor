import { useState } from 'react';
import { MessageCircle, Printer, CheckCircle2, ExternalLink, Clock, PackageCheck, XCircle } from 'lucide-react';
import type { OnlineOrder, OrderStatus, ReceiptData } from '../types';
import { formatDateTime, formatRp, sanitizeWaPhone } from '../lib/format';

interface OnlineOrdersViewProps {
  orders: OnlineOrder[];
  onUpdateStatus: (order: OnlineOrder, nextStatus: OrderStatus) => Promise<void>;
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

export function OnlineOrdersView({
  orders,
  onUpdateStatus,
  onOpenReceipt,
  onOpenStorefront,
}: OnlineOrdersViewProps) {
  const [filter, setFilter] = useState<'all' | OrderStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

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
            const waNumber = sanitizeWaPhone(order.customerPhone);
            const waMessage = encodeURIComponent(
              `Halo ${order.customerName}, kami dari ManisKala.id mengonfirmasi pesanan #${order.orderNumber} sebesar ${formatRp(order.total)}.`
            );
            const isBusy = busyId === order.id;

            return (
              <div
                key={order.id}
                className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#F3ECE1] pb-3.5">
                  <div>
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
                    <h3 className="font-semibold text-base text-[#231A16] mt-1">
                      {order.customerName}{' '}
                      <span className="font-normal text-sm text-[#6B5B53]">
                        ({order.customerPhone})
                      </span>
                    </h3>
                    <p className="text-xs text-[#6B5B53] mt-0.5">
                      {order.deliveryType === 'delivery'
                        ? `Antar ke: ${order.address || '-'}`
                        : 'Ambil di toko'}
                      {order.note ? ` · Catatan: ${order.note}` : ''}
                    </p>
                  </div>

                  <div className="sm:text-right shrink-0">
                    <p className="text-xl font-bold text-[#9C5312] tabular-nums">
                      {formatRp(order.total)}
                    </p>
                    <p className="text-xs text-[#6B5B53]">
                      {order.paymentMethod.toUpperCase()}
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

                    {(order.status === 'pending' || order.status === 'processing') && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => changeStatus(order, 'cancelled')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE0D2] hover:bg-rose-50 text-[#B91C1C] text-xs font-semibold cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Batalkan
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {waNumber && (
                      <a
                        href={`https://wa.me/${waNumber}?text=${waMessage}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-emerald-50 text-emerald-800 text-xs font-semibold transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onOpenReceipt({
                          orderNumber: order.orderNumber,
                          date: formatDateTime(order.createdAt),
                          customerName: order.customerName,
                          items: order.items,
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
