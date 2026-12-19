import { useEffect, useState } from 'react';
import { Copy, Check, ExternalLink, Save, ChevronDown, ChevronUp, Globe, Smartphone, ShieldCheck, Rocket } from 'lucide-react';
import type { PrivateSettings, PublicStoreConfig } from '../types';
import { useToast } from '../components/ToastProvider';

interface SettingsViewProps {
  publicConfig: PublicStoreConfig;
  privateSettings: PrivateSettings;
  onSaveSettings: (
    pub: Omit<PublicStoreConfig, 'updatedAt'>,
    priv: Omit<PrivateSettings, 'updatedAt'>
  ) => Promise<void>;
  onOpenStorefront: () => void;
}

export function SettingsView({
  publicConfig,
  privateSettings,
  onSaveSettings,
  onOpenStorefront,
}: SettingsViewProps) {
  const { showToast } = useToast();
  const [storeName, setStoreName] = useState(publicConfig.storeName);
  const [whatsappNumber, setWhatsappNumber] = useState(publicConfig.whatsappNumber);
  const [instagramHandle, setInstagramHandle] = useState(publicConfig.instagramHandle);
  const [promoText, setPromoText] = useState(publicConfig.promoText);
  const [deliveryNote, setDeliveryNote] = useState(publicConfig.deliveryNote);
  const [isStoreOpen, setIsStoreOpen] = useState(publicConfig.isStoreOpen);
  const [defaultLowStock, setDefaultLowStock] = useState(privateSettings.defaultLowStock);
  const [soundEnabled, setSoundEnabled] = useState(privateSettings.soundEnabled);
  const [saving, setSaving] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedOwnerLink, setCopiedOwnerLink] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    setStoreName(publicConfig.storeName);
    setWhatsappNumber(publicConfig.whatsappNumber);
    setInstagramHandle(publicConfig.instagramHandle);
    setPromoText(publicConfig.promoText);
    setDeliveryNote(publicConfig.deliveryNote);
    setIsStoreOpen(publicConfig.isStoreOpen);
  }, [publicConfig]);

  useEffect(() => {
    setDefaultLowStock(privateSettings.defaultLowStock);
    setSoundEnabled(privateSettings.soundEnabled);
  }, [privateSettings]);

  const ownerUrl = `${window.location.origin}${window.location.pathname}`;
  const storefrontUrl = `${ownerUrl}?store=1`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(storefrontUrl);
      setCopiedLink(true);
      showToast('Tautan katalog online disalin.');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      showToast('Gagal menyalin tautan.', 'error');
    }
  };

  const handleCopyOwnerLink = async () => {
    try {
      await navigator.clipboard.writeText(ownerUrl);
      setCopiedOwnerLink(true);
      showToast('Tautan panel pemilik disalin.');
      window.setTimeout(() => setCopiedOwnerLink(false), 2000);
    } catch {
      showToast('Gagal menyalin tautan.', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings(
        {
          storeName: storeName.trim() || 'ManisKala.id',
          whatsappNumber: whatsappNumber.trim() || '6281234567890',
          instagramHandle: instagramHandle.trim(),
          promoText: promoText.trim(),
          deliveryNote: deliveryNote.trim(),
          isStoreOpen,
        },
        {
          defaultLowStock: Math.max(0, Number(defaultLowStock) || 0),
          soundEnabled,
          seededDemo: privateSettings.seededDemo,
        }
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <p className="text-xs font-medium text-[#9C5312]">Konfigurasi Toko &amp; Notifikasi</p>
        <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#231A16] tracking-tight mt-0.5">
          Pengaturan
        </h2>
      </div>

      {/* Share Link Katalog Online */}
      <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-3">
        <div>
          <h3 className="font-semibold text-sm text-[#231A16]">Tautan Katalog Online Publik</h3>
          <p className="text-xs text-[#6B5B53] mt-0.5">
            Bagikan tautan ini ke WhatsApp atau bio Instagram agar pelanggan bisa memesan langsung tanpa melihat modal HPP Anda.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            readOnly
            value={storefrontUrl}
            className="flex-1 rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] px-3.5 py-2.5 text-xs font-mono text-[#4A3D36] outline-none"
          />
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer whitespace-nowrap"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedLink ? 'Tersalin' : 'Salin Tautan'}
          </button>
          <button
            type="button"
            onClick={onOpenStorefront}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Buka Toko
          </button>
        </div>
      </div>

      {/* Panduan Akses Online di Mana Saja */}
      <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
        <div>
          <h3 className="font-semibold text-sm text-[#231A16]">Panduan Akses Online di Mana Saja</h3>
          <p className="text-xs text-[#6B5B53] mt-0.5">
            Ikuti langkah ringkas berikut agar toko online dan panel pemilik ManisKala.id bisa dibuka dari HP, tablet, maupun laptop kapan saja.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="border border-[#F0E8DC] bg-[#FDFBF7] rounded-xl p-3.5 flex gap-3">
            <Rocket className="w-4 h-4 text-[#C26D1F] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#231A16]">1. Publish ke Cloud URL</p>
              <p className="text-[11px] text-[#6B5B53] leading-relaxed">
                Klik tombol <strong>Publish</strong> di AI Studio (atau dari tombol chat setelah pembaruan ini) agar aplikasi mendapat URL publik yang aktif 24 jam tanpa harus menyalakan laptop.
              </p>
            </div>
          </div>

          <div className="border border-[#F0E8DC] bg-[#FDFBF7] rounded-xl p-3.5 flex gap-3">
            <Globe className="w-4 h-4 text-[#C26D1F] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#231A16]">2. Bedakan Link Toko &amp; Pemilik</p>
              <p className="text-[11px] text-[#6B5B53] leading-relaxed">
                Link berakhiran <code>?store=1</code> khusus untuk pelanggan. Link utama tanpa <code>?store=1</code> membuka Panel Pemilik yang wajib login Google pemilik.
              </p>
            </div>
          </div>

          <div className="border border-[#F0E8DC] bg-[#FDFBF7] rounded-xl p-3.5 flex gap-3">
            <Smartphone className="w-4 h-4 text-[#C26D1F] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#231A16]">3. Simpan di Layar Utama HP/Tablet</p>
              <p className="text-[11px] text-[#6B5B53] leading-relaxed">
                Buka link Panel Pemilik di Chrome (Android) atau Safari (iPhone/iPad), pilih menu <strong>Add to Home Screen</strong> agar siap dipakai seperti aplikasi kasir.
              </p>
            </div>
          </div>

          <div className="border border-[#F0E8DC] bg-[#FDFBF7] rounded-xl p-3.5 flex gap-3">
            <ShieldCheck className="w-4 h-4 text-[#C26D1F] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#231A16]">4. Custom Domain (Opsional)</p>
              <p className="text-[11px] text-[#6B5B53] leading-relaxed">
                Jika kelak memakai domain sendiri (mis. <code>maniskala.id</code>), tambahkan domain tersebut di <strong>Firebase Authentication → Authorized Domains</strong> agar login Google tetap berjalan.
              </p>
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-[#F3ECE1] space-y-2">
          <p className="text-xs font-medium text-[#6B5B53]">Tautan Panel Pemilik (Simpan Pribadi)</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              readOnly
              value={ownerUrl}
              className="flex-1 rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] px-3.5 py-2 text-xs font-mono text-[#4A3D36] outline-none"
            />
            <button
              type="button"
              onClick={handleCopyOwnerLink}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer whitespace-nowrap"
            >
              {copiedOwnerLink ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedOwnerLink ? 'Tersalin' : 'Salin Link Pemilik'}
            </button>
          </div>
        </div>
      </div>

      {/* Form Pengaturan */}
      <form onSubmit={handleSubmit} className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#6B5B53] mb-1">Nama Toko</label>
            <input required value={storeName} onChange={(e) => setStoreName(e.target.value)} className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2.5 text-sm outline-none focus:border-[#C26D1F]" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6B5B53] mb-1">Nomor WhatsApp Admin</label>
            <input required value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} placeholder="6281234567890" className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2.5 text-sm tabular-nums outline-none focus:border-[#C26D1F]" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6B5B53] mb-1">Instagram / Media Sosial</label>
            <input value={instagramHandle} onChange={(e) => setInstagramHandle(e.target.value)} placeholder="@maniskala.id" className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2.5 text-sm outline-none focus:border-[#C26D1F]" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6B5B53] mb-1">Default Batas Stok Menipis (pcs)</label>
            <input type="number" min={0} value={defaultLowStock} onChange={(e) => setDefaultLowStock(Number(e.target.value) || 0)} className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2.5 text-sm tabular-nums outline-none focus:border-[#C26D1F]" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#6B5B53] mb-1">Teks Promo Header Katalog Online</label>
            <input value={promoText} onChange={(e) => setPromoText(e.target.value)} className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2.5 text-sm outline-none focus:border-[#C26D1F]" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#6B5B53] mb-1">Catatan Pengiriman / Pengambilan</label>
            <input value={deliveryNote} onChange={(e) => setDeliveryNote(e.target.value)} className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2.5 text-sm outline-none focus:border-[#C26D1F]" />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-2 border-t border-[#F3ECE1]">
          <label className="inline-flex items-center gap-2.5 text-sm text-[#231A16] cursor-pointer">
            <input type="checkbox" checked={isStoreOpen} onChange={(e) => setIsStoreOpen(e.target.checked)} className="accent-[#C26D1F] w-4 h-4" />
            Terima pesanan di Katalog Online
          </label>
          <label className="inline-flex items-center gap-2.5 text-sm text-[#231A16] cursor-pointer">
            <input type="checkbox" checked={soundEnabled} onChange={(e) => setSoundEnabled(e.target.checked)} className="accent-[#C26D1F] w-4 h-4" />
            Bunyi lonceng halus saat pesanan baru masuk
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C26D1F] hover:bg-[#9C5312] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>

      {/* Dokumentasi Integrasi Lanjutan */}
      <div className="bg-white border border-[#EAE0D2] rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#FDFBF7] cursor-pointer"
        >
          <div>
            <h3 className="font-semibold text-sm text-[#231A16]">
              Referensi Integrasi Lanjutan (Opsional)
            </h3>
            <p className="text-xs text-[#6B5B53] mt-0.5">
              Snippet Google Apps Script &amp; Midtrans QRIS bila ingin dihubungkan ke layanan eksternal di masa mendatang.
            </p>
          </div>
          {showAdvanced ? <ChevronUp className="w-4 h-4 text-[#6B5B53]" /> : <ChevronDown className="w-4 h-4 text-[#6B5B53]" />}
        </button>

        {showAdvanced && (
          <div className="px-5 pb-5 space-y-4 border-t border-[#F3ECE1] pt-4">
            <div>
              <p className="text-xs font-semibold text-[#231A16] mb-1.5">1. Google Sheets Webhook (Apps Script)</p>
              <pre className="p-3.5 bg-[#231A16] text-emerald-300 rounded-xl text-[11px] font-mono overflow-x-auto leading-relaxed">
{`function doPost(e) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Transaksi");
  const data = JSON.parse(e.postData.contents);
  sheet.appendRow([new Date(), data.orderId, data.customer, JSON.stringify(data.items), data.total, data.status]);
  return ContentService.createTextOutput(JSON.stringify({ success: true }))
    .setMimeType(ContentService.MimeType.JSON);
}`}
              </pre>
            </div>
            <div>
              <p className="text-xs font-semibold text-[#231A16] mb-1.5">2. Midtrans QRIS Core API (Node.js)</p>
              <pre className="p-3.5 bg-[#231A16] text-amber-200 rounded-xl text-[11px] font-mono overflow-x-auto leading-relaxed">
{`app.post("/api/create-qris", async (req, res) => {
  const { orderId, grossAmount } = req.body;
  const charge = await coreApi.charge({
    payment_type: "qris",
    transaction_details: { order_id: orderId, gross_amount: grossAmount },
    qris: { acquirer: "gopay" }
  });
  res.json({ qr_url: charge.actions[0].url, status: charge.transaction_status });
});`}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
