import { Printer, X } from 'lucide-react';
import type { ReceiptData } from '../types';
import { formatRp } from '../lib/format';

interface ReceiptModalProps {
  receipt: ReceiptData | null;
  storeName: string;
  instagramHandle: string;
  onClose: () => void;
}

export function ReceiptModal({
  receipt,
  storeName,
  instagramHandle,
  onClose,
}: ReceiptModalProps) {
  if (!receipt) return null;

  const paymentLabel =
    receipt.paymentMethod === 'qris'
      ? 'QRIS'
      : receipt.paymentMethod === 'tunai'
        ? 'Tunai'
        : receipt.paymentMethod === 'cash_pickup'
          ? 'Cash di Toko'
          : receipt.paymentMethod === 'transfer'
            ? 'Transfer Bank'
            : 'COD (Lama)';

  const hasShipping = typeof receipt.shippingFee === 'number' && receipt.shippingFee > 0;
  const subtotalValue = receipt.subtotal ?? (hasShipping ? receipt.total - (receipt.shippingFee ?? 0) : receipt.total);

  return (
    <>
      {/* Modal preview layar */}
      <div className="fixed inset-0 z-[70] bg-[#231A16]/50 backdrop-blur-[2px] flex items-center justify-center p-4 print:hidden">
        <div className="bg-white border border-[#EAE0D2] rounded-2xl max-w-sm w-full p-6 space-y-5 shadow-xl">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-[#231A16]">
              Preview Struk
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#6B5B53] hover:text-[#231A16] hover:bg-[#F7F1E7] transition-colors cursor-pointer"
              aria-label="Tutup preview struk"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="bg-[#FDFBF7] border border-dashed border-[#D8CBB8] rounded-xl p-4 font-mono text-xs text-[#231A16] space-y-2.5">
            <div className="text-center border-b border-dashed border-[#D8CBB8] pb-2.5">
              <p className="font-bold text-sm">{storeName}</p>
              <p className="text-[11px] text-[#6B5B53]">Cookies &amp; Puding Homemade</p>
              <p className="mt-1 tabular-nums">#{receipt.orderNumber}</p>
              <p className="text-[11px] text-[#6B5B53]">{receipt.date}</p>
            </div>

            <div className="flex justify-between gap-2 text-[11px]">
              <span className="text-[#6B5B53]">Pelanggan</span>
              <span className="font-semibold text-right">{receipt.customerName}</span>
            </div>

            <div className="border-y border-dashed border-[#D8CBB8] py-2.5 space-y-1.5">
              {receipt.items.map((item, idx) => (
                <div key={`${item.productId}-${idx}`} className="flex justify-between gap-2 tabular-nums">
                  <span className="truncate">
                    {item.name} ({item.qty}x)
                  </span>
                  <span className="shrink-0 font-medium">{formatRp(item.price * item.qty)}</span>
                </div>
              ))}
            </div>

            {hasShipping && (
              <div className="space-y-1 text-[11px] tabular-nums border-b border-dashed border-[#D8CBB8] pb-2">
                <div className="flex justify-between text-[#6B5B53]">
                  <span>Subtotal Produk</span>
                  <span>{formatRp(subtotalValue)}</span>
                </div>
                <div className="flex justify-between text-[#6B5B53]">
                  <span>Ongkos Kirim</span>
                  <span>{formatRp(receipt.shippingFee)}</span>
                </div>
              </div>
            )}

            <div className="flex justify-between text-sm font-bold tabular-nums">
              <span>TOTAL</span>
              <span>{formatRp(receipt.total)}</span>
            </div>

            <div className="flex justify-between text-[11px] text-[#6B5B53]">
              <span>Metode: {paymentLabel}</span>
              <span className="font-semibold text-[#231A16]">{receipt.statusLabel}</span>
            </div>

            <p className="text-center text-[10px] text-[#6B5B53] border-t border-dashed border-[#D8CBB8] pt-2">
              Terima kasih telah berbelanja!
              {instagramHandle ? <><br />{instagramHandle}</> : null}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onClose}
              className="py-2.5 px-4 rounded-xl border border-[#EAE0D2] text-sm font-semibold text-[#231A16] hover:bg-[#F7F1E7] transition-colors cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="py-2.5 px-4 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Cetak / PDF
            </button>
          </div>
        </div>
      </div>

      {/* Area khusus cetak thermal 80mm */}
      <div id="printable-receipt" className="hidden print:block font-mono text-[11px] text-black leading-snug">
        <div className="text-center border-b border-dashed border-black pb-2 mb-2">
          <p className="font-bold text-sm">{storeName}</p>
          <p>Cookies &amp; Puding Homemade</p>
          <p className="mt-1">#{receipt.orderNumber}</p>
          <p>{receipt.date}</p>
        </div>
        <p className="mb-2">Pelanggan: {receipt.customerName}</p>
        <div className="border-y border-dashed border-black py-2 space-y-1 mb-2">
          {receipt.items.map((item, idx) => (
            <div key={`p-${item.productId}-${idx}`} className="flex justify-between gap-2">
              <span>
                {item.name} ({item.qty}x)
              </span>
              <span>{formatRp(item.price * item.qty)}</span>
            </div>
          ))}
        </div>
        {hasShipping && (
          <div className="border-b border-dashed border-black pb-1.5 mb-1.5 space-y-0.5 text-[10px]">
            <div className="flex justify-between">
              <span>Subtotal Produk</span>
              <span>{formatRp(subtotalValue)}</span>
            </div>
            <div className="flex justify-between">
              <span>Ongkos Kirim</span>
              <span>{formatRp(receipt.shippingFee)}</span>
            </div>
          </div>
        )}
        <div className="flex justify-between font-bold text-xs mb-1">
          <span>TOTAL</span>
          <span>{formatRp(receipt.total)}</span>
        </div>
        <div className="flex justify-between text-[10px] mb-3">
          <span>Metode: {paymentLabel}</span>
          <span>{receipt.statusLabel}</span>
        </div>
        <p className="text-center border-t border-dashed border-black pt-2 text-[10px]">
          Terima kasih telah berbelanja!
          {instagramHandle ? <><br />{instagramHandle}</> : null}
        </p>
      </div>
    </>
  );
}
