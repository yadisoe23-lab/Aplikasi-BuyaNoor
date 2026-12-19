import { useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Download, MessageCircle, Printer, X } from 'lucide-react';
import type { ReceiptData } from '../types';
import { formatRp, sanitizeWaPhone } from '../lib/format';
import { buildDynamicQris, downloadQrisCardPng } from '../lib/qris';

interface ReceiptModalProps {
  receipt: ReceiptData | null;
  storeName: string;
  instagramHandle: string;
  qrisImageUrl?: string;
  qrisPayload?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountHolder?: string;
  onClose: () => void;
}

export function ReceiptModal({
  receipt,
  storeName,
  instagramHandle,
  qrisImageUrl,
  qrisPayload,
  bankName,
  bankAccountNumber,
  bankAccountHolder,
  onClose,
}: ReceiptModalProps) {
  const [copiedBank, setCopiedBank] = useState(false);
  const [downloadingQris, setDownloadingQris] = useState(false);
  const qrContainerRef = useRef<HTMLDivElement | null>(null);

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
  const subtotalValue =
    receipt.subtotal ?? (hasShipping ? receipt.total - (receipt.shippingFee ?? 0) : receipt.total);

  const isQris = receipt.paymentMethod === 'qris';
  const isTransfer = receipt.paymentMethod === 'transfer';
  const dynamicQris = isQris ? buildDynamicQris(qrisPayload, receipt.total) : null;
  const fallbackQrisVal = `QRIS|${storeName.toUpperCase()}|ORD:${receipt.orderNumber}|AMT:${receipt.total}`;
  const hasBankInfo = Boolean(bankName && bankAccountNumber);

  const handleCopyBank = async () => {
    if (!bankAccountNumber) return;
    try {
      await navigator.clipboard.writeText(bankAccountNumber);
      setCopiedBank(true);
      window.setTimeout(() => setCopiedBank(false), 2000);
    } catch {
      // Abaikan jika clipboard ditolak
    }
  };

  const handleDownloadQris = async () => {
    setDownloadingQris(true);
    try {
      const useStaticImg = Boolean(!dynamicQris && qrisImageUrl);
      const svgEl = useStaticImg ? null : qrContainerRef.current?.querySelector('svg') ?? null;
      await downloadQrisCardPng({
        svgElement: svgEl,
        staticImageUrl: useStaticImg ? qrisImageUrl : null,
        storeName,
        orderNumber: receipt.orderNumber,
        amount: receipt.total,
      });
    } finally {
      setDownloadingQris(false);
    }
  };

  const customerWa = sanitizeWaPhone(receipt.customerPhone || '');
  const receiptWaLines = [
    `*STRUK PESANAN ${storeName.toUpperCase()}*`,
    `No. Order: #${receipt.orderNumber}`,
    `Tanggal: ${receipt.date}`,
    `Pelanggan: ${receipt.customerName}`,
    ...(receipt.staffName ? [`Petugas: ${receipt.staffName}`] : []),
    '',
    ...receipt.items.map(
      (item) => `• ${item.name} (${item.qty}x) = ${formatRp(item.price * item.qty)}`
    ),
    '',
  ];
  if (hasShipping) {
    receiptWaLines.push(`Subtotal Produk: ${formatRp(subtotalValue)}`);
    receiptWaLines.push(`Ongkos Kirim: ${formatRp(receipt.shippingFee)}`);
  }
  receiptWaLines.push(`*TOTAL: ${formatRp(receipt.total)}*`);
  receiptWaLines.push(`Metode: ${paymentLabel} · Status: ${receipt.statusLabel}`);
  if (isTransfer && hasBankInfo) {
    receiptWaLines.push(
      `Rekening: ${bankName} ${bankAccountNumber}${bankAccountHolder ? ` a.n. ${bankAccountHolder}` : ''}`
    );
  }
  receiptWaLines.push('');
  receiptWaLines.push('Terima kasih telah berbelanja!');

  const waHref = customerWa
    ? `https://wa.me/${customerWa}?text=${encodeURIComponent(receiptWaLines.join('\n'))}`
    : `https://wa.me/?text=${encodeURIComponent(receiptWaLines.join('\n'))}`;

  return (
    <>
      {/* Modal preview layar */}
      <div className="fixed inset-0 z-[70] bg-[#231A16]/50 backdrop-blur-[2px] flex items-center justify-center p-4 print:hidden">
        <div className="bg-white border border-[#EAE0D2] rounded-2xl max-w-sm w-full max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
          <div className="px-6 pt-5 pb-3 flex items-center justify-between border-b border-[#F3ECE1]">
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

          <div className="p-5 overflow-y-auto space-y-4">
            <div className="bg-[#FDFBF7] border border-dashed border-[#D8CBB8] rounded-xl p-4 font-mono text-xs text-[#231A16] space-y-2.5">
              <div className="text-center border-b border-dashed border-[#D8CBB8] pb-2.5">
                <p className="font-bold text-sm">{storeName}</p>
                <p className="text-[11px] text-[#6B5B53]">Cookies &amp; Puding Homemade</p>
                <p className="mt-1 tabular-nums">#{receipt.orderNumber}</p>
                <p className="text-[11px] text-[#6B5B53]">{receipt.date}</p>
              </div>

              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B5B53]">Pelanggan</span>
                  <span className="font-semibold text-right">{receipt.customerName}</span>
                </div>
                {receipt.staffName && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#6B5B53]">Petugas</span>
                    <span className="font-medium text-right">{receipt.staffName}</span>
                  </div>
                )}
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

              {/* QRIS pada Preview Struk */}
              {isQris && (
                <div className="pt-2.5 border-t border-dashed border-[#D8CBB8] flex flex-col items-center gap-2 text-center font-sans">
                  <p className="text-[11px] font-semibold text-[#231A16]">
                    QRIS Pembayaran · {formatRp(receipt.total)}
                  </p>
                  <div ref={qrContainerRef} className="bg-white p-2 rounded-lg border border-[#EAE0D2]">
                    {dynamicQris ? (
                      <QRCodeSVG value={dynamicQris} size={136} level="M" />
                    ) : qrisImageUrl ? (
                      <img
                        src={qrisImageUrl}
                        alt={`QRIS ${storeName}`}
                        className="w-36 h-36 object-contain"
                      />
                    ) : (
                      <QRCodeSVG value={fallbackQrisVal} size={132} level="M" />
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={downloadingQris}
                    onClick={() => void handleDownloadQris()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#EAE0D2] hover:bg-[#F7F1E7] text-[11px] font-semibold text-[#231A16] cursor-pointer"
                  >
                    <Download className="w-3 h-3 text-[#C26D1F]" />
                    {downloadingQris ? 'Menyiapkan...' : 'Download QRIS (PNG)'}
                  </button>
                </div>
              )}

              {/* Rekening Transfer Bank pada Preview Struk */}
              {isTransfer && (
                <div className="pt-2.5 border-t border-dashed border-[#D8CBB8] font-sans space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#231A16]">
                    Transfer Bank · {formatRp(receipt.total)}
                  </p>
                  {hasBankInfo ? (
                    <div className="flex items-center justify-between gap-2 bg-white border border-[#EAE0D2] rounded-lg px-2.5 py-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[#231A16]">{bankName}</p>
                        <p className="font-mono text-xs font-bold text-[#9C5312] tabular-nums">
                          {bankAccountNumber}
                        </p>
                        {bankAccountHolder && (
                          <p className="text-[10px] text-[#6B5B53]">a.n. {bankAccountHolder}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyBank}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#EAE0D2] text-[10px] font-semibold cursor-pointer shrink-0"
                      >
                        {copiedBank ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                        {copiedBank ? 'Tersalin' : 'Salin'}
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#6B5B53]">
                      Rekening tujuan dikonfirmasi via WhatsApp admin.
                    </p>
                  )}
                </div>
              )}

              <p className="text-center text-[10px] text-[#6B5B53] border-t border-dashed border-[#D8CBB8] pt-2">
                Terima kasih telah berbelanja!
                {instagramHandle ? <><br />{instagramHandle}</> : null}
              </p>
            </div>

            <div className="space-y-2.5">
              <a
                href={waHref}
                target="_blank"
                rel="noreferrer"
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Kirim Struk via WhatsApp
              </a>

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
        <p className={receipt.staffName ? 'mb-0.5' : 'mb-2'}>Pelanggan: {receipt.customerName}</p>
        {receipt.staffName && <p className="mb-2">Petugas: {receipt.staffName}</p>}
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
        <div className="flex justify-between text-[10px] mb-2">
          <span>Metode: {paymentLabel}</span>
          <span>{receipt.statusLabel}</span>
        </div>

        {isQris && (
          <div className="border-t border-dashed border-black pt-2 mb-2 text-center space-y-1">
            <p className="text-[10px] font-bold">QRIS: {formatRp(receipt.total)}</p>
            <div className="inline-block bg-white p-1">
              {dynamicQris ? (
                <QRCodeSVG value={dynamicQris} size={118} level="M" />
              ) : qrisImageUrl ? (
                <img src={qrisImageUrl} alt="QRIS" className="w-28 h-28 object-contain mx-auto" />
              ) : (
                <QRCodeSVG value={fallbackQrisVal} size={118} level="M" />
              )}
            </div>
          </div>
        )}

        {isTransfer && hasBankInfo && (
          <div className="border-t border-dashed border-black pt-2 mb-2 text-[10px] space-y-0.5">
            <p className="font-bold">Transfer: {formatRp(receipt.total)}</p>
            <p>{bankName} · {bankAccountNumber}</p>
            {bankAccountHolder && <p>a.n. {bankAccountHolder}</p>}
          </div>
        )}

        <p className="text-center border-t border-dashed border-black pt-2 text-[10px]">
          Terima kasih telah berbelanja!
          {instagramHandle ? <><br />{instagramHandle}</> : null}
        </p>
      </div>
    </>
  );
}
