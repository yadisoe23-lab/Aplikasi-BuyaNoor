import { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Check,
  ExternalLink,
  Save,
  ChevronDown,
  ChevronUp,
  Globe,
  Smartphone,
  ShieldCheck,
  Rocket,
  QrCode,
  Upload,
  Trash2,
  FileSpreadsheet,
  Send,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import type { PrivateSettings, PublicStoreConfig } from '../types';
import { useToast } from '../components/ToastProvider';

const APPS_SCRIPT_CODE = `function doPost(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("Transaksi") || ss.insertSheet("Transaksi");
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(["No. Order", "Tanggal", "Sumber", "Pelanggan", "Rincian Item", "Metode", "Total (Rp)", "Estimasi Laba (Rp)", "Status"]);
  }
  var d = JSON.parse(e.postData.contents);
  sheet.appendRow([d.orderNumber, d.date, d.source, d.customerName, d.itemsSummary, d.paymentMethod, d.total, d.estimatedProfit, d.status]);
  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}`;

function compressQrisImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid.'));
      img.onload = () => {
        const maxDim = 520;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Gagal memproses gambar QRIS.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        if (dataUrl.length > 240000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        }
        if (dataUrl.length > 245000) {
          reject(new Error('Ukuran gambar masih terlalu besar. Silakan crop area kode QR saja lalu unggah ulang.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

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
  const qrisInputRef = useRef<HTMLInputElement>(null);

  const [storeName, setStoreName] = useState(publicConfig.storeName);
  const [whatsappNumber, setWhatsappNumber] = useState(publicConfig.whatsappNumber);
  const [instagramHandle, setInstagramHandle] = useState(publicConfig.instagramHandle);
  const [promoText, setPromoText] = useState(publicConfig.promoText);
  const [deliveryNote, setDeliveryNote] = useState(publicConfig.deliveryNote);
  const [isStoreOpen, setIsStoreOpen] = useState(publicConfig.isStoreOpen);
  const [qrisImageUrl, setQrisImageUrl] = useState(publicConfig.qrisImageUrl || '');

  const [defaultLowStock, setDefaultLowStock] = useState(privateSettings.defaultLowStock);
  const [soundEnabled, setSoundEnabled] = useState(privateSettings.soundEnabled);
  const [sheetsWebhookUrl, setSheetsWebhookUrl] = useState(privateSettings.sheetsWebhookUrl || '');
  const [sheetsAutoSync, setSheetsAutoSync] = useState(privateSettings.sheetsAutoSync ?? false);

  const [saving, setSaving] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedOwnerLink, setCopiedOwnerLink] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [testingSheets, setTestingSheets] = useState(false);
  const [sheetsTestMsg, setSheetsTestMsg] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(true);

  useEffect(() => {
    setStoreName(publicConfig.storeName);
    setWhatsappNumber(publicConfig.whatsappNumber);
    setInstagramHandle(publicConfig.instagramHandle);
    setPromoText(publicConfig.promoText);
    setDeliveryNote(publicConfig.deliveryNote);
    setIsStoreOpen(publicConfig.isStoreOpen);
    setQrisImageUrl(publicConfig.qrisImageUrl || '');
  }, [publicConfig]);

  useEffect(() => {
    setDefaultLowStock(privateSettings.defaultLowStock);
    setSoundEnabled(privateSettings.soundEnabled);
    setSheetsWebhookUrl(privateSettings.sheetsWebhookUrl || '');
    setSheetsAutoSync(privateSettings.sheetsAutoSync ?? false);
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

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_CODE);
      setCopiedScript(true);
      showToast('Kode Google Apps Script disalin.');
      window.setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      showToast('Gagal menyalin kode.', 'error');
    }
  };

  const handleUploadQris = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Pilih file gambar (JPG, PNG, atau WebP).', 'error');
      return;
    }
    try {
      const compressed = await compressQrisImage(file);
      setQrisImageUrl(compressed);
      showToast('Gambar QRIS dimuat. Klik "Simpan Pengaturan" agar aktif di POS & Toko Online.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses QRIS.', 'error');
    } finally {
      if (qrisInputRef.current) qrisInputRef.current.value = '';
    }
  };

  const handleTestSheets = async () => {
    const url = sheetsWebhookUrl.trim();
    if (!url) {
      setSheetsTestMsg({ type: 'error', text: 'Masukkan URL Web App Google Apps Script terlebih dahulu.' });
      return;
    }
    setTestingSheets(true);
    setSheetsTestMsg(null);
    try {
      const res = await fetch('/api/sheets/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookUrl: url,
          row: {
            orderNumber: 'TEST-BUYANOOR-01',
            date: new Date().toLocaleString('id-ID'),
            source: 'UJI COBA',
            customerName: 'Tes Koneksi BuyaNoor',
            itemsSummary: 'Soft Cookies Choco Chunk (1x)',
            paymentMethod: 'QRIS',
            total: 15000,
            estimatedProfit: 6000,
            status: 'TES',
          },
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Gagal mengirim data tes.');
      }
      setSheetsTestMsg({
        type: 'ok',
        text: 'Berhasil! Silakan periksa sheet "Transaksi" di Google Sheets Anda — 1 baris uji coba sudah masuk.',
      });
      showToast('Koneksi Google Sheets berhasil!');
    } catch (err: unknown) {
      setSheetsTestMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menguji koneksi Google Sheets.',
      });
    } finally {
      setTestingSheets(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedWebhook = sheetsWebhookUrl.trim();
    if (cleanedWebhook && !/^https:\/\/script\.google\.com\/macros\/s\//.test(cleanedWebhook)) {
      showToast('URL Webhook harus diawali https://script.google.com/macros/s/', 'error');
      return;
    }
    setSaving(true);
    try {
      await onSaveSettings(
        {
          storeName: storeName.trim() || 'BuyaNoor',
          whatsappNumber: whatsappNumber.trim() || '6281234567890',
          instagramHandle: instagramHandle.trim(),
          promoText: promoText.trim(),
          deliveryNote: deliveryNote.trim(),
          isStoreOpen,
          qrisImageUrl,
        },
        {
          defaultLowStock: Math.max(0, Number(defaultLowStock) || 0),
          soundEnabled,
          seededDemo: privateSettings.seededDemo,
          sheetsWebhookUrl: cleanedWebhook,
          sheetsAutoSync: sheetsAutoSync && Boolean(cleanedWebhook),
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
            Ikuti langkah ringkas berikut agar toko online dan panel pemilik BuyaNoor bisa dibuka dari HP, tablet, maupun laptop kapan saja.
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
                Jika kelak memakai domain sendiri (mis. <code>buyanoor.id</code>), tambahkan domain tersebut di <strong>Firebase Authentication → Authorized Domains</strong> agar login Google tetap berjalan.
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
            <input value={instagramHandle} onChange={(e) => setInstagramHandle(e.target.value)} placeholder="@buyanoor" className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2.5 text-sm outline-none focus:border-[#C26D1F]" />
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

        {/* Upload QRIS Statis Merchant */}
        <div className="pt-4 border-t border-[#F3ECE1] space-y-3">
          <div className="flex items-start gap-2.5">
            <QrCode className="w-4 h-4 text-[#C26D1F] shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-sm text-[#231A16]">QRIS Statis Asli Merchant</h4>
              <p className="text-xs text-[#6B5B53] mt-0.5">
                Unggah gambar QRIS resmi milik toko (dari GoPay Merchant, DANA Bisnis, ShopeePay Merchant, BCA, Livin&apos; Merchant, atau BRI). Otomatis tampil di kasir POS dan checkout Katalog Online.
              </p>
            </div>
          </div>

          <input
            ref={qrisInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadQris}
            className="hidden"
          />

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 bg-[#FDFBF7] border border-dashed border-[#D8CBB8] rounded-xl p-4">
            {qrisImageUrl ? (
              <img
                src={qrisImageUrl}
                alt="Preview QRIS Statis Merchant"
                className="w-28 h-28 object-contain rounded-lg bg-white border border-[#EAE0D2] p-1 shrink-0"
              />
            ) : (
              <div className="w-28 h-28 rounded-lg bg-white border border-[#EAE0D2] flex flex-col items-center justify-center text-[11px] text-[#8E7D74] shrink-0">
                <QrCode className="w-6 h-6 mb-1 opacity-60" />
                Belum ada
              </div>
            )}
            <div className="space-y-2 flex-1">
              <p className="text-xs text-[#4A3D36]">
                {qrisImageUrl
                  ? 'QRIS asli sudah dimuat. Pastikan klik "Simpan Pengaturan" agar tersimpan ke cloud.'
                  : 'Crop bagian kode QR & nama toko saja agar hasil scan oleh pelanggan tajam dan cepat.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => qrisInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] text-white text-xs font-semibold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {qrisImageUrl ? 'Ganti Gambar QRIS' : 'Unggah Gambar QRIS'}
                </button>
                {qrisImageUrl && (
                  <button
                    type="button"
                    onClick={() => setQrisImageUrl('')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[#9F1239] text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus QRIS
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Auto-Sync Google Sheets */}
        <div className="pt-4 border-t border-[#F3ECE1] space-y-3">
          <div className="flex items-start gap-2.5">
            <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-sm text-[#231A16]">Auto-Kirim Laporan ke Google Sheets</h4>
              <p className="text-xs text-[#6B5B53] mt-0.5">
                Setiap transaksi lunas (POS maupun Pesanan Online selesai) otomatis tercatat sebagai baris baru di Spreadsheet pribadi Anda. URL ini disimpan privat khusus pemilik.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={sheetsWebhookUrl}
              onChange={(e) => setSheetsWebhookUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/AKfycb.../exec"
              className="flex-1 rounded-xl border border-[#E2D6C5] bg-white px-3.5 py-2.5 text-xs font-mono outline-none focus:border-[#C26D1F]"
            />
            <button
              type="button"
              disabled={testingSheets}
              onClick={handleTestSheets}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] disabled:opacity-60 text-xs font-semibold text-[#231A16] cursor-pointer whitespace-nowrap"
            >
              {testingSheets ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Kirim Data Tes
            </button>
          </div>

          <label className="inline-flex items-center gap-2.5 text-sm text-[#231A16] cursor-pointer">
            <input
              type="checkbox"
              checked={sheetsAutoSync}
              onChange={(e) => setSheetsAutoSync(e.target.checked)}
              className="accent-[#C26D1F] w-4 h-4"
            />
            Aktifkan pengiriman otomatis setiap transaksi lunas
          </label>

          {sheetsTestMsg && (
            <div
              className={`flex items-start gap-2 rounded-xl p-3 text-xs border ${
                sheetsTestMsg.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-[#9F1239]'
              }`}
            >
              {sheetsTestMsg.type === 'ok' ? (
                <Check className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{sheetsTestMsg.text}</span>
            </div>
          )}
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

      {/* Panduan Lengkap QRIS Asli & Google Sheets */}
      <div className="bg-white border border-[#EAE0D2] rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#FDFBF7] cursor-pointer"
        >
          <div>
            <h3 className="font-semibold text-sm text-[#231A16]">
              Panduan Menghubungkan QRIS Asli &amp; Laporan Google Sheets
            </h3>
            <p className="text-xs text-[#6B5B53] mt-0.5">
              Langkah praktis tanpa biaya bulanan untuk menerima pembayaran asli dan pembukuan otomatis.
            </p>
          </div>
          {showAdvanced ? <ChevronUp className="w-4 h-4 text-[#6B5B53]" /> : <ChevronDown className="w-4 h-4 text-[#6B5B53]" />}
        </button>

        {showAdvanced && (
          <div className="px-5 pb-5 space-y-5 border-t border-[#F3ECE1] pt-4 text-xs text-[#4A3D36] leading-relaxed">
            <div className="space-y-2">
              <p className="font-semibold text-[#231A16]">A. Cara Mendapatkan QRIS Statis Asli (Gratis untuk UMKM)</p>
              <ol className="list-decimal pl-5 space-y-1">
                <li>Daftar merchant UMKM resmi lewat salah satu aplikasi: <strong>GoPay Merchant</strong>, <strong>DANA Bisnis</strong>, <strong>ShopeePay Merchant</strong>, <strong>Livin&apos; Merchant Mandiri</strong>, <strong>BRI Merchant</strong>, atau <strong>Merchant BCA</strong>.</li>
                <li>Setelah verifikasi KTP &amp; foto usaha selesai (biasanya 1–3 hari kerja), unduh gambar <strong>QRIS Statis</strong> Anda.</li>
                <li>Crop bagian kode QR beserta nama toko agar jelas, lalu unggah di kolom <strong>QRIS Statis Asli Merchant</strong> di atas dan klik <strong>Simpan Pengaturan</strong>.</li>
                <li><em>Catatan:</em> Untuk QRIS statis, pelanggan mengetik nominal sesuai total tagihan—selalu cek notifikasi masuk di aplikasi merchant sebelum klik <strong>Konfirmasi Lunas</strong>. Bila nanti omzet makin besar dan ingin verifikasi nominal otomatis (QRIS dinamis), Anda bisa mendaftar gateway resmi seperti Midtrans atau Xendit.</li>
              </ol>
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-[#231A16]">B. Cara Menghubungkan Laporan Otomatis ke Google Sheets</p>
              <ol className="list-decimal pl-5 space-y-1">
                <li>Buat file Google Sheets baru di Google Drive Anda (mis. beri nama <strong>Laporan BuyaNoor</strong>).</li>
                <li>Klik menu <strong>Extensions (Ekstensi) → Apps Script</strong>.</li>
                <li>Hapus kode bawaan, lalu salin &amp; tempel kode di bawah ini:</li>
              </ol>

              <div className="relative">
                <button
                  type="button"
                  onClick={handleCopyScript}
                  className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium cursor-pointer"
                >
                  {copiedScript ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedScript ? 'Tersalin' : 'Salin Kode'}
                </button>
                <pre className="p-3.5 pr-24 bg-[#231A16] text-emerald-300 rounded-xl text-[11px] font-mono overflow-x-auto leading-relaxed">
                  {APPS_SCRIPT_CODE}
                </pre>
              </div>

              <ol start={4} className="list-decimal pl-5 space-y-1">
                <li>Klik ikon <strong>Save</strong>, lalu klik tombol <strong>Deploy → New deployment</strong>.</li>
                <li>Pilih tipe <strong>Web app</strong>, atur <em>Execute as:</em> <strong>Me</strong> dan <em>Who has access:</em> <strong>Anyone</strong> (wajib agar server bisa mengirim baris laporan).</li>
                <li>Klik <strong>Deploy</strong>, setujui izin akses Google Drive Anda, lalu salin <strong>Web app URL</strong> yang berakhiran <code>/exec</code>.</li>
                <li>Tempel URL tersebut di kolom <strong>Auto-Kirim Laporan ke Google Sheets</strong> di atas, klik <strong>Kirim Data Tes</strong>, centang <strong>Aktifkan pengiriman otomatis</strong>, lalu klik <strong>Simpan Pengaturan</strong>.</li>
              </ol>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
