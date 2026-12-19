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
  Users,
  UserPlus,
  Landmark,
  MapPin,
  Plus,
  Image as ImageIcon,
  LayoutTemplate,
  RotateCcw,
  Lock,
} from 'lucide-react';
import { DEFAULT_STORE_ADDRESS, type PrivateSettings, type PublicStoreConfig, type ShippingZone, type TeamMember } from '../types';
import { useToast } from '../components/ToastProvider';
import { DeliveryMapPicker } from '../components/DeliveryMapPicker';
import {
  decodeQrisFromFile,
  extractQrisMerchantName,
  isValidQrisPayload,
} from '../lib/qris';
import { DEFAULT_SHIPPING_ZONES } from '../lib/shipping';
import { auth, OWNER_EMAIL } from '../lib/firebase';
import { slugId } from '../lib/format';
import { BAKERY_ASSETS } from '../data/assets';
import { StoreLogo } from '../components/StoreLogo';

const APPS_SCRIPT_CODE = `function setupSheetsManual() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tSheet = ss.getSheetByName("Transaksi") || ss.insertSheet("Transaksi");
  if (tSheet.getLastRow() === 0) {
    tSheet.appendRow(["No. Order", "Tanggal", "Sumber", "Pelanggan", "Rincian Item", "Metode", "Total (Rp)", "Estimasi Laba (Rp)", "Status", "Petugas / Kasir"]);
  }
  var bSheet = ss.getSheetByName("Riwayat BMHP") || ss.insertSheet("Riwayat BMHP");
  if (bSheet.getLastRow() === 0) {
    bSheet.appendRow(["ID Log", "Tanggal", "Nama Bahan / Kemasan", "Jenis", "Alasan", "Perubahan", "Satuan", "Stok Akhir", "Petugas", "Catatan"]);
  }
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return ContentService.createTextOutput(JSON.stringify({
        ok: false,
        error: "Jangan klik Jalankan pada doPost. Pilih fungsi setupSheetsManual untuk membuat tab awal, atau kirim data dari aplikasi BuyaNoor."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var d = JSON.parse(e.postData.contents);

    if (d.target === "bmhp") {
      var bSheet = ss.getSheetByName("Riwayat BMHP") || ss.insertSheet("Riwayat BMHP");
      if (bSheet.getLastRow() === 0) {
        bSheet.appendRow(["ID Log", "Tanggal", "Nama Bahan / Kemasan", "Jenis", "Alasan", "Perubahan", "Satuan", "Stok Akhir", "Petugas", "Catatan"]);
      }
      var bLast = bSheet.getLastRow();
      if (d.movementId && bLast > 1) {
        var bIds = bSheet.getRange(2, 1, bLast - 1, 1).getValues();
        for (var j = bIds.length - 1; j >= 0; j--) {
          if (String(bIds[j][0]) === String(d.movementId)) {
            return ContentService.createTextOutput(JSON.stringify({ ok: true, updated: true, sheet: "Riwayat BMHP" }))
              .setMimeType(ContentService.MimeType.JSON);
          }
        }
      }
      var stockAfterVal = (d.stockAfter === undefined || d.stockAfter === null) ? "" : d.stockAfter;
      bSheet.appendRow([d.movementId || "", d.date || "", d.bmhpName || "", d.bmhpType || "", d.reason || "", d.delta, d.unit || "", stockAfterVal, d.staffName || "", d.note || ""]);
      return ContentService.createTextOutput(JSON.stringify({ ok: true, sheet: "Riwayat BMHP" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var sheet = ss.getSheetByName("Transaksi") || ss.insertSheet("Transaksi");
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(["No. Order", "Tanggal", "Sumber", "Pelanggan", "Rincian Item", "Metode", "Total (Rp)", "Estimasi Laba (Rp)", "Status", "Petugas / Kasir"]);
    }
    var lastRow = sheet.getLastRow();
    if (d.orderNumber && lastRow > 1) {
      var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var i = ids.length - 1; i >= 0; i--) {
        if (String(ids[i][0]) === String(d.orderNumber)) {
          var rowIdx = i + 2;
          sheet.getRange(rowIdx, 8).setValue(d.estimatedProfit);
          sheet.getRange(rowIdx, 9).setValue(d.status);
          if (d.staffName) {
            sheet.getRange(rowIdx, 10).setValue(d.staffName);
          }
          return ContentService.createTextOutput(JSON.stringify({ ok: true, updated: true, sheet: "Transaksi" }))
            .setMimeType(ContentService.MimeType.JSON);
        }
      }
    }
    sheet.appendRow([d.orderNumber, d.date, d.source, d.customerName, d.itemsSummary, d.paymentMethod, d.total, d.estimatedProfit, d.status, d.staffName || ""]);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, sheet: "Transaksi" }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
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

function compressStoreImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid.'));
      img.onload = () => {
        const maxDim = 1200;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Gagal memproses gambar toko.'));
          return;
        }
        ctx.fillStyle = '#FDFBF7';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        if (dataUrl.length > 440000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.68);
        }
        if (dataUrl.length > 455000) {
          const smallScale = Math.min(1, 860 / Math.max(img.width, img.height));
          canvas.width = Math.max(1, Math.round(img.width * smallScale));
          canvas.height = Math.max(1, Math.round(img.height * smallScale));
          ctx.fillStyle = '#FDFBF7';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        }
        if (dataUrl.length > 465000) {
          reject(new Error('Ukuran gambar masih terlalu besar. Pilih foto dengan resolusi lebih kecil.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function compressLogoImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file logo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar logo tidak valid.'));
      img.onload = () => {
        const size = 320;
        const scale = Math.min(1, size / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Gagal memproses gambar logo.'));
          return;
        }
        ctx.fillStyle = '#FDFBF7';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/png');
        if (dataUrl.length > 140000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        }
        if (dataUrl.length > 145000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        }
        if (dataUrl.length > 148000) {
          reject(new Error('Ukuran logo terlalu besar. Pilih gambar logo persegi yang lebih ringan.'));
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
  teamMembers: TeamMember[];
  onSaveSettings: (
    pub: Omit<PublicStoreConfig, 'updatedAt'>,
    priv: Omit<PrivateSettings, 'updatedAt'>
  ) => Promise<void>;
  onSaveTeamMember: (payload: {
    name: string;
    email: string;
    role: 'admin_kasir' | 'kasir';
    isActive: boolean;
  }) => Promise<void>;
  onDeleteTeamMember: (memberId: string) => Promise<void>;
  onOpenStorefront: () => void;
}

export function SettingsView({
  publicConfig,
  privateSettings,
  teamMembers,
  onSaveSettings,
  onSaveTeamMember,
  onDeleteTeamMember,
  onOpenStorefront,
}: SettingsViewProps) {
  const { showToast } = useToast();
  const qrisInputRef = useRef<HTMLInputElement>(null);
  const storeLogoInputRef = useRef<HTMLInputElement>(null);
  const storeImageInputRef = useRef<HTMLInputElement>(null);

  // Profil Toko
  const [storeName, setStoreName] = useState(publicConfig.storeName);
  const [whatsappNumber, setWhatsappNumber] = useState(publicConfig.whatsappNumber);
  const [instagramHandle, setInstagramHandle] = useState(publicConfig.instagramHandle);
  const [promoText, setPromoText] = useState(publicConfig.promoText);
  const [deliveryNote, setDeliveryNote] = useState(publicConfig.deliveryNote);
  const [isStoreOpen, setIsStoreOpen] = useState(publicConfig.isStoreOpen);
  const [storeLogoUrl, setStoreLogoUrl] = useState(publicConfig.storeLogoUrl || '');
  const [storeImageUrl, setStoreImageUrl] = useState(publicConfig.storeImageUrl || '');
  const [footerText, setFooterText] = useState(publicConfig.footerText ?? 'Cookies & Puding Homemade');
  const [showFooterInstagram, setShowFooterInstagram] = useState(publicConfig.showFooterInstagram ?? true);
  const [showFooterContact, setShowFooterContact] = useState(publicConfig.showFooterContact ?? false);

  // Rekening Bank Transfer
  const [bankName, setBankName] = useState(publicConfig.bankName || '');
  const [bankAccountNumber, setBankAccountNumber] = useState(publicConfig.bankAccountNumber || '');
  const [bankAccountHolder, setBankAccountHolder] = useState(publicConfig.bankAccountHolder || '');

  // QRIS Statis & Dinamis EMVCo
  const [qrisImageUrl, setQrisImageUrl] = useState(publicConfig.qrisImageUrl || '');
  const [qrisPayload, setQrisPayload] = useState(publicConfig.qrisPayload || '');
  const [showManualPayload, setShowManualPayload] = useState(false);

  // Lokasi Toko & Ongkos Kirim Peta
  const [storeLat, setStoreLat] = useState<number | undefined>(publicConfig.storeLat);
  const [storeLng, setStoreLng] = useState<number | undefined>(publicConfig.storeLng);
  const [storeAddressLabel, setStoreAddressLabel] = useState(
    publicConfig.storeAddressLabel || DEFAULT_STORE_ADDRESS
  );
  const [shippingBaseFee, setShippingBaseFee] = useState(publicConfig.shippingBaseFee ?? 8000);
  const [shippingBaseKm, setShippingBaseKm] = useState(publicConfig.shippingBaseKm ?? 2);
  const [shippingPerKm, setShippingPerKm] = useState(publicConfig.shippingPerKm ?? 3000);
  const [shippingMaxKm, setShippingMaxKm] = useState(publicConfig.shippingMaxKm ?? 20);
  const [shippingZones, setShippingZones] = useState<ShippingZone[]>(
    publicConfig.shippingZones && publicConfig.shippingZones.length > 0
      ? publicConfig.shippingZones
      : DEFAULT_SHIPPING_ZONES
  );
  const [newZoneName, setNewZoneName] = useState('');
  const [newZoneFee, setNewZoneFee] = useState(10000);

  // Pengaturan Privat
  const [ownerName, setOwnerName] = useState(privateSettings.ownerName || '');
  const [defaultLowStock, setDefaultLowStock] = useState(privateSettings.defaultLowStock);
  const [soundEnabled, setSoundEnabled] = useState(privateSettings.soundEnabled);
  const [sheetsWebhookUrl, setSheetsWebhookUrl] = useState(privateSettings.sheetsWebhookUrl || '');
  const [sheetsAutoSync, setSheetsAutoSync] = useState(privateSettings.sheetsAutoSync ?? false);

  // Tim & Role
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<'admin_kasir' | 'kasir'>('kasir');
  const [addingMember, setAddingMember] = useState(false);

  // UI Status
  const [saving, setSaving] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedOwnerLink, setCopiedOwnerLink] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [testingSheets, setTestingSheets] = useState(false);
  const [sheetsTestMsg, setSheetsTestMsg] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    setStoreName(publicConfig.storeName);
    setWhatsappNumber(publicConfig.whatsappNumber);
    setInstagramHandle(publicConfig.instagramHandle);
    setPromoText(publicConfig.promoText);
    setDeliveryNote(publicConfig.deliveryNote);
    setIsStoreOpen(publicConfig.isStoreOpen);
    setStoreLogoUrl(publicConfig.storeLogoUrl || '');
    setStoreImageUrl(publicConfig.storeImageUrl || '');
    setFooterText(publicConfig.footerText ?? 'Cookies & Puding Homemade');
    setShowFooterInstagram(publicConfig.showFooterInstagram ?? true);
    setShowFooterContact(publicConfig.showFooterContact ?? false);
    setQrisImageUrl(publicConfig.qrisImageUrl || '');
    setQrisPayload(publicConfig.qrisPayload || '');
    setBankName(publicConfig.bankName || '');
    setBankAccountNumber(publicConfig.bankAccountNumber || '');
    setBankAccountHolder(publicConfig.bankAccountHolder || '');
    setStoreLat(publicConfig.storeLat);
    setStoreLng(publicConfig.storeLng);
    setStoreAddressLabel(publicConfig.storeAddressLabel || DEFAULT_STORE_ADDRESS);
    setShippingBaseFee(publicConfig.shippingBaseFee ?? 8000);
    setShippingBaseKm(publicConfig.shippingBaseKm ?? 2);
    setShippingPerKm(publicConfig.shippingPerKm ?? 3000);
    setShippingMaxKm(publicConfig.shippingMaxKm ?? 20);
    setShippingZones(
      publicConfig.shippingZones && publicConfig.shippingZones.length > 0
        ? publicConfig.shippingZones
        : DEFAULT_SHIPPING_ZONES
    );
  }, [publicConfig]);

  useEffect(() => {
    setOwnerName(privateSettings.ownerName || '');
    setDefaultLowStock(privateSettings.defaultLowStock);
    setSoundEnabled(privateSettings.soundEnabled);
    setSheetsWebhookUrl(privateSettings.sheetsWebhookUrl || '');
    setSheetsAutoSync(privateSettings.sheetsAutoSync ?? false);
  }, [privateSettings]);

  const ownerUrl = `${window.location.origin}${window.location.pathname}`;
  const storefrontUrl = `${ownerUrl}?store=1`;
  const qrisPayloadValid = isValidQrisPayload(qrisPayload);
  const qrisMerchantName = extractQrisMerchantName(qrisPayload);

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
      showToast('Tautan panel pemilik & tim disalin.');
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
      const [compressed, decoded] = await Promise.all([
        compressQrisImage(file),
        decodeQrisFromFile(file),
      ]);
      setQrisImageUrl(compressed);
      if (decoded) {
        setQrisPayload(decoded);
        const merchant = extractQrisMerchantName(decoded);
        showToast(
          `QRIS Dinamis otomatis siap${merchant ? ` (${merchant})` : ''}! Klik "Simpan Pengaturan" agar aktif.`
        );
      } else {
        setShowManualPayload(true);
        showToast(
          'Gambar QRIS dimuat, namun teks QRIS belum terbaca otomatis. Anda bisa tempel manual agar QRIS Dinamis aktif.',
          'info'
        );
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses QRIS.', 'error');
    } finally {
      if (qrisInputRef.current) qrisInputRef.current.value = '';
    }
  };

  const handleUploadStoreImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Pilih file gambar (JPG, PNG, atau WebP).', 'error');
      return;
    }
    try {
      const compressed = await compressStoreImage(file);
      setStoreImageUrl(compressed);
      showToast('Gambar toko siap! Klik "Simpan Pengaturan" agar tampil di Dashboard & Katalog.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses gambar toko.', 'error');
    } finally {
      if (storeImageInputRef.current) storeImageInputRef.current.value = '';
    }
  };

  const handleUploadStoreLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Pilih file gambar (PNG, JPG, atau WebP).', 'error');
      return;
    }
    try {
      const compressed = await compressLogoImage(file);
      setStoreLogoUrl(compressed);
      showToast('Logo toko siap! Klik "Simpan Pengaturan" agar tampil di Admin, Kasir & Katalog.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses logo toko.', 'error');
    } finally {
      if (storeLogoInputRef.current) storeLogoInputRef.current.value = '';
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailClean = memberEmail.trim().toLowerCase();
    if (!memberName.trim() || !emailClean.includes('@')) {
      showToast('Isi nama dan email Google yang valid.', 'error');
      return;
    }
    if (emailClean === OWNER_EMAIL.toLowerCase()) {
      showToast('Email tersebut sudah menjadi Admin (Pemilik utama).', 'info');
      return;
    }
    setAddingMember(true);
    try {
      await onSaveTeamMember({
        name: memberName.trim(),
        email: emailClean,
        role: memberRole,
        isActive: true,
      });
      setMemberName('');
      setMemberEmail('');
      setMemberRole('kasir');
    } finally {
      setAddingMember(false);
    }
  };

  const handleAddZone = () => {
    if (!newZoneName.trim()) {
      showToast('Masukkan nama zona ongkir terlebih dahulu.', 'error');
      return;
    }
    if (shippingZones.length >= 15) {
      showToast('Maksimal 15 zona ongkir.', 'error');
      return;
    }
    setShippingZones((prev) => [
      ...prev,
      { id: slugId('zona'), name: newZoneName.trim(), fee: Math.max(0, Number(newZoneFee) || 0) },
    ]);
    setNewZoneName('');
    setNewZoneFee(10000);
  };

  const postSheetsTest = async (url: string, body: Record<string, unknown>) => {
    const send = async (forceRefresh: boolean) => {
      const token = auth.currentUser ? await auth.currentUser.getIdToken(forceRefresh) : '';
      return fetch('/api/sheets/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ webhookUrl: url, ...body }),
      });
    };
    let res = await send(false);
    if ((res.status === 401 || res.status === 403) && auth.currentUser) {
      res = await send(true);
    }
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      sheet?: string;
      updated?: boolean;
      error?: string;
    };
    return { res, json };
  };

  const handleTestSheets = async (mode: 'both' | 'transaksi' | 'bmhp' = 'both') => {
    const url = sheetsWebhookUrl.trim();
    if (!url) {
      setSheetsTestMsg({ type: 'error', text: 'Masukkan URL Web App Google Apps Script terlebih dahulu.' });
      return;
    }
    setTestingSheets(true);
    setSheetsTestMsg(null);
    const results: string[] = [];
    try {
      if (mode === 'both' || mode === 'transaksi') {
        const { res, json } = await postSheetsTest(url, {
          target: 'transaksi',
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
            staffName: ownerName.trim() || 'Pemilik Toko',
          },
        });
        if (!res.ok || !json.ok) {
          throw new Error(json.error || `Gagal mengirim tes Transaksi (HTTP ${res.status}).`);
        }
        results.push('Tab "Transaksi" berhasil terhubung.');
      }

      if (mode === 'both' || mode === 'bmhp') {
        const { res, json } = await postSheetsTest(url, {
          target: 'bmhp',
          bmhpRow: {
            movementId: 'TEST-BMHP-BUYANOOR-01',
            date: new Date().toLocaleString('id-ID'),
            bmhpName: 'Tes Koneksi BMHP',
            bmhpType: 'Bahan Baku',
            reason: 'Uji Coba',
            delta: 0,
            unit: 'gr',
            stockAfter: 1000,
            note: 'Baris uji coba koneksi tab Riwayat BMHP',
            staffName: ownerName.trim() || 'Pemilik Toko',
          },
        });
        if (!res.ok || !json.ok) {
          throw new Error(json.error || `Gagal mengirim tes Riwayat BMHP (HTTP ${res.status}).`);
        }
        if (json.sheet !== 'Riwayat BMHP') {
          throw new Error(
            'Koneksi tercapai, tetapi URL Web App masih menjalankan Apps Script versi lama sehingga tab "Riwayat BMHP" belum dikenali. Salin ulang kode terbaru ke Kode.gs, lalu pilih Deploy → Kelola deployment → Edit → Versi Baru → Terapkan.'
          );
        }
        results.push('Tab "Riwayat BMHP" berhasil dibuat & terhubung.');
      }

      setSheetsTestMsg({
        type: 'ok',
        text: `Berhasil! ${results.join(' ')} Silakan periksa Google Sheets Anda.`,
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
    const cleanedPayload = qrisPayload.trim();
    if (cleanedPayload && !isValidQrisPayload(cleanedPayload)) {
      showToast('String QRIS tidak sesuai standar EMVCo (harus diawali 000201 dan berisi mata uang IDR).', 'error');
      return;
    }
    setSaving(true);
    try {
      const pubPayload: Omit<PublicStoreConfig, 'updatedAt'> = {
        storeName: storeName.trim() || 'BuyaNoor',
        whatsappNumber: whatsappNumber.trim() || '6281234567890',
        instagramHandle: instagramHandle.trim(),
        promoText: promoText.trim(),
        deliveryNote: deliveryNote.trim(),
        isStoreOpen,
        storeLogoUrl,
        storeImageUrl,
        footerText: footerText.trim(),
        showFooterInstagram,
        showFooterContact,
        qrisImageUrl,
        qrisPayload: cleanedPayload,
        bankName: bankName.trim(),
        bankAccountNumber: bankAccountNumber.trim(),
        bankAccountHolder: bankAccountHolder.trim(),
        storeAddressLabel: storeAddressLabel.trim(),
        shippingBaseFee: Math.max(0, Number(shippingBaseFee) || 0),
        shippingBaseKm: Math.max(0, Number(shippingBaseKm) || 0),
        shippingPerKm: Math.max(0, Number(shippingPerKm) || 0),
        shippingMaxKm: Math.max(0, Number(shippingMaxKm) || 0),
        shippingZones,
        categories:
          publicConfig.categories && publicConfig.categories.length > 0
            ? publicConfig.categories
            : ['Cookies', 'Puding', 'Hampers'],
        ...(typeof storeLat === 'number' && Number.isFinite(storeLat) ? { storeLat } : {}),
        ...(typeof storeLng === 'number' && Number.isFinite(storeLng) ? { storeLng } : {}),
      };

      await onSaveSettings(pubPayload, {
        ownerName: ownerName.trim(),
        defaultLowStock: Math.max(0, Number(defaultLowStock) || 0),
        soundEnabled,
        seededDemo: privateSettings.seededDemo,
        sheetsWebhookUrl: cleanedWebhook,
        sheetsAutoSync: sheetsAutoSync && Boolean(cleanedWebhook),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <p className="text-xs font-medium text-[#9C5312]">Konfigurasi Toko, Tim &amp; Pembayaran</p>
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

      {/* Kelola Tim & Hak Akses (3 Peran) */}
      <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
        <div className="flex items-start gap-2.5">
          <Users className="w-5 h-5 text-[#C26D1F] shrink-0 mt-0.5" />
          <div>
            <h3 className="font-semibold text-sm text-[#231A16]">Kelola Tim &amp; Hak Akses</h3>
            <p className="text-xs text-[#6B5B53] mt-0.5">
              Tambahkan email Google istri/pasangan atau kasir agar dapat masuk ke tautan panel tim sesuai batasan menu masing-masing.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
          <div className="rounded-xl border border-[#F0E8DC] bg-[#FDFBF7] p-3">
            <p className="font-semibold text-[#231A16]">Admin (Pemilik)</p>
            <p className="text-[#6B5B53] mt-0.5">Akses penuh termasuk Pengaturan &amp; Kelola Tim.</p>
          </div>
          <div className="rounded-xl border border-[#F0E8DC] bg-[#FDFBF7] p-3">
            <p className="font-semibold text-[#231A16]">Admin Kasir</p>
            <p className="text-[#6B5B53] mt-0.5">Semua menu operasional kecuali Pengaturan &amp; Tim.</p>
          </div>
          <div className="rounded-xl border border-[#F0E8DC] bg-[#FDFBF7] p-3">
            <p className="font-semibold text-[#231A16]">Kasir</p>
            <p className="text-[#6B5B53] mt-0.5">Hanya Katalog &amp; POS serta Pesanan Online (tanpa HPP/KPI).</p>
          </div>
        </div>

        <form onSubmit={handleAddMember} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
          <input
            required
            value={memberName}
            onChange={(e) => setMemberName(e.target.value)}
            placeholder="Nama (mis. Istri / Sari)"
            className="sm:col-span-3 rounded-xl border border-[#E2D6C5] px-3 py-2 text-xs outline-none focus:border-[#C26D1F]"
          />
          <input
            required
            type="email"
            value={memberEmail}
            onChange={(e) => setMemberEmail(e.target.value)}
            placeholder="Email Google aktif"
            className="sm:col-span-4 rounded-xl border border-[#E2D6C5] px-3 py-2 text-xs outline-none focus:border-[#C26D1F]"
          />
          <select
            value={memberRole}
            onChange={(e) => setMemberRole(e.target.value as 'admin_kasir' | 'kasir')}
            className="sm:col-span-3 rounded-xl border border-[#E2D6C5] bg-white px-3 py-2 text-xs outline-none focus:border-[#C26D1F]"
          >
            <option value="admin_kasir">Admin Kasir</option>
            <option value="kasir">Kasir</option>
          </select>
          <button
            type="submit"
            disabled={addingMember}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#231A16] hover:bg-[#C26D1F] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Tambah
          </button>
        </form>

        <div className="divide-y divide-[#F3ECE1] border border-[#EAE0D2] rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-[#FDFBF7] flex items-center justify-between gap-3 text-xs">
            <div className="min-w-0">
              <p className="font-semibold text-[#231A16] truncate">
                {ownerName.trim() ? `${ownerName.trim()} (Pemilik Utama)` : 'Pemilik Utama'}
              </p>
              <p className="text-[#6B5B53] font-mono text-[11px] truncate">{OWNER_EMAIL}</p>
            </div>
            <span className="text-[11px] font-semibold text-[#9C5312] shrink-0">Admin</span>
          </div>

          {teamMembers.length === 0 ? (
            <div className="px-4 py-4 text-xs text-[#6B5B53] text-center">
              Belum ada anggota tim tambahan. Tambahkan email istri atau kasir di form di atas.
            </div>
          ) : (
            teamMembers.map((member) => (
              <div key={member.id} className="px-4 py-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className={`font-semibold truncate ${member.isActive ? 'text-[#231A16]' : 'text-[#8E7D74] line-through'}`}>
                    {member.name}
                  </p>
                  <p className="text-[#6B5B53] font-mono text-[11px] truncate">{member.email}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={member.role}
                    onChange={(e) =>
                      void onSaveTeamMember({
                        name: member.name,
                        email: member.email,
                        role: e.target.value as 'admin_kasir' | 'kasir',
                        isActive: member.isActive,
                      })
                    }
                    className="rounded-lg border border-[#E2D6C5] bg-white px-2 py-1 text-[11px] font-medium outline-none"
                  >
                    <option value="admin_kasir">Admin Kasir</option>
                    <option value="kasir">Kasir</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      void onSaveTeamMember({
                        name: member.name,
                        email: member.email,
                        role: member.role,
                        isActive: !member.isActive,
                      })
                    }
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      member.isActive
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-[#EAE0D2] bg-[#FDFBF7] text-[#6B5B53]'
                    }`}
                  >
                    {member.isActive ? 'Aktif' : 'Nonaktif'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteTeamMember(member.id)}
                    className="p-1.5 rounded-lg text-[#8E7D74] hover:text-[#BE123C] hover:bg-rose-50 cursor-pointer"
                    aria-label={`Hapus ${member.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Form Pengaturan Utama */}
      <form onSubmit={handleSubmit} className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-6">
        {/* Profil Dasar */}
        <div className="space-y-4">
          <h3 className="font-semibold text-sm text-[#231A16]">Profil &amp; Operasional Toko</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Nama Toko</label>
              <input required value={storeName} onChange={(e) => setStoreName(e.target.value)} className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2.5 text-sm outline-none focus:border-[#C26D1F]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Nama Tampilan Pemilik (Admin)</label>
              <input
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Mis. Pak Yadi / Bunda Noor"
                className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2.5 text-sm outline-none focus:border-[#C26D1F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Nomor WhatsApp Admin</label>
              <input required value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} placeholder="6281234567890" className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2.5 text-sm tabular-nums outline-none focus:border-[#C26D1F]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Instagram / Media Sosial</label>
              <input value={instagramHandle} onChange={(e) => setInstagramHandle(e.target.value)} placeholder="@buyanoor" className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2.5 text-sm outline-none focus:border-[#C26D1F]" />
            </div>
            <div className="sm:col-span-2">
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

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2.5 text-sm text-[#231A16] cursor-pointer">
              <input type="checkbox" checked={isStoreOpen} onChange={(e) => setIsStoreOpen(e.target.checked)} className="accent-[#C26D1F] w-4 h-4" />
              Terima pesanan di Katalog Online
            </label>
            <label className="inline-flex items-center gap-2.5 text-sm text-[#231A16] cursor-pointer">
              <input type="checkbox" checked={soundEnabled} onChange={(e) => setSoundEnabled(e.target.checked)} className="accent-[#C26D1F] w-4 h-4" />
              Bunyi lonceng halus saat pesanan baru masuk
            </label>
          </div>
        </div>

        {/* Logo Toko */}
        <div className="pt-5 border-t border-[#F3ECE1] space-y-3">
          <div className="flex items-start gap-2.5">
            <ImageIcon className="w-4 h-4 text-[#C26D1F] shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-sm text-[#231A16]">Logo Toko</h4>
              <p className="text-xs text-[#6B5B53] mt-0.5">
                Ditampilkan pada <strong>Dashboard Admin</strong>, <strong>Kasir</strong>, halaman login tim, serta header &amp; footer <strong>Katalog Online Pembeli</strong>.
              </p>
            </div>
          </div>

          <input
            ref={storeLogoInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadStoreLogo}
            className="hidden"
          />

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 bg-[#FDFBF7] border border-dashed border-[#D8CBB8] rounded-xl p-4">
            <StoreLogo
              src={storeLogoUrl}
              alt={storeName.trim() || 'BuyaNoor'}
              className="w-20 h-20 rounded-2xl shrink-0"
            />
            <div className="space-y-2 flex-1">
              <p className="text-xs text-[#4A3D36]">
                {storeLogoUrl
                  ? 'Menggunakan logo kustom toko Anda. Klik "Simpan Pengaturan" setelah mengganti logo.'
                  : 'Saat ini menggunakan logo resmi default BuyaNoor. Disarankan gambar persegi (rasio 1:1).'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => storeLogoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] text-white text-xs font-semibold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {storeLogoUrl ? 'Ganti Logo Toko' : 'Unggah Logo Kustom'}
                </button>
                {storeLogoUrl && (
                  <button
                    type="button"
                    onClick={() => setStoreLogoUrl('')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-[#231A16] text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Gunakan Logo Default
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Gambar / Banner Toko */}
        <div className="pt-5 border-t border-[#F3ECE1] space-y-3">
          <div className="flex items-start gap-2.5">
            <ImageIcon className="w-4 h-4 text-[#C26D1F] shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-sm text-[#231A16]">Gambar / Banner Toko</h4>
              <p className="text-xs text-[#6B5B53] mt-0.5">
                Ditampilkan sebagai foto utama pada <strong>Dashboard KPI</strong>, halaman login tim, dan <strong>Landing Page Katalog Online</strong> pembeli.
              </p>
            </div>
          </div>

          <input
            ref={storeImageInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadStoreImage}
            className="hidden"
          />

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 bg-[#FDFBF7] border border-dashed border-[#D8CBB8] rounded-xl p-4">
            <div className="w-full sm:w-48 aspect-[16/10] rounded-lg overflow-hidden bg-white border border-[#EAE0D2] shrink-0">
              <img
                src={storeImageUrl || BAKERY_ASSETS.hero}
                alt="Preview banner toko"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-2 flex-1">
              <p className="text-xs text-[#4A3D36]">
                {storeImageUrl
                  ? 'Menggunakan foto kustom toko Anda. Klik "Simpan Pengaturan" setelah mengganti gambar.'
                  : 'Saat ini menggunakan gambar default bawaan. Disarankan foto mendatar (rasio 16:10 atau 3:2).'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => storeImageInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] text-white text-xs font-semibold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {storeImageUrl ? 'Ganti Gambar Toko' : 'Unggah Gambar Toko'}
                </button>
                {storeImageUrl && (
                  <button
                    type="button"
                    onClick={() => setStoreImageUrl('')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-[#231A16] text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Kembali ke Default
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Tampilan Footer Katalog Online */}
        <div className="pt-5 border-t border-[#F3ECE1] space-y-3">
          <div className="flex items-start gap-2.5">
            <LayoutTemplate className="w-4 h-4 text-[#C26D1F] shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-sm text-[#231A16]">Tampilan Footer Katalog Online</h4>
              <p className="text-xs text-[#6B5B53] mt-0.5">
                Atur teks di bagian bawah landing page pembeli. Tulisan &ldquo;Akses Admin&rdquo; disembunyikan otomatis dan diganti hanya ikon kunci kecil untuk membuka login admin.
              </p>
            </div>
          </div>

          <div className="space-y-3 bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-4">
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Teks Singkat Footer</label>
              <input
                value={footerText}
                onChange={(e) => setFooterText(e.target.value)}
                maxLength={140}
                placeholder="Cookies & Puding Homemade"
                className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#C26D1F]"
              />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#231A16] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showFooterInstagram}
                  onChange={(e) => setShowFooterInstagram(e.target.checked)}
                  className="accent-[#C26D1F] w-4 h-4"
                />
                Tampilkan Instagram di footer
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#231A16] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showFooterContact}
                  onChange={(e) => setShowFooterContact(e.target.checked)}
                  className="accent-[#C26D1F] w-4 h-4"
                />
                Tampilkan link kontak WhatsApp admin/penjual
              </label>
            </div>
            <div className="pt-2 border-t border-[#EAE0D2] flex items-center justify-between text-[11px] text-[#6B5B53]">
              <span className="truncate">
                {storeName.trim() || 'BuyaNoor'}
                {footerText.trim() ? ` · ${footerText.trim()}` : ''}
              </span>
              <span className="flex items-center gap-3 shrink-0">
                {showFooterInstagram && instagramHandle.trim() && <span>{instagramHandle.trim()}</span>}
                {showFooterContact && whatsappNumber.trim() && (
                  <span className="underline">Kontak WA</span>
                )}
                <Lock className="w-3.5 h-3.5 text-[#9A8A81]" aria-label="Hanya ikon kunci" />
              </span>
            </div>
          </div>
        </div>

        {/* Info Rekening Transfer Bank */}
        <div className="pt-5 border-t border-[#F3ECE1] space-y-3">
          <div className="flex items-start gap-2.5">
            <Landmark className="w-4 h-4 text-[#C26D1F] shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-sm text-[#231A16]">Rekening Transfer Bank</h4>
              <p className="text-xs text-[#6B5B53] mt-0.5">
                Ditampilkan saat pelanggan memilih metode <strong>Transfer Bank</strong> dan otomatis dicantumkan pada pesan konfirmasi WhatsApp.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Nama Bank</label>
              <input value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="Mis. BCA / Mandiri / BRI" className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Nomor Rekening</label>
              <input value={bankAccountNumber} onChange={(e) => setBankAccountNumber(e.target.value)} placeholder="Mis. 1234567890" className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm font-mono tabular-nums outline-none focus:border-[#C26D1F]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Atas Nama</label>
              <input value={bankAccountHolder} onChange={(e) => setBankAccountHolder(e.target.value)} placeholder="Nama pemilik rekening" className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]" />
            </div>
          </div>
        </div>

        {/* Lokasi Toko & Rumus Ongkos Kirim Peta */}
        <div className="pt-5 border-t border-[#F3ECE1] space-y-4">
          <div className="flex items-start gap-2.5">
            <MapPin className="w-4 h-4 text-[#C26D1F] shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-sm text-[#231A16]">Lokasi Toko &amp; Tarif Ongkos Kirim Otomatis</h4>
              <p className="text-xs text-[#6B5B53] mt-0.5">
                Tentukan titik dapur/toko Anda di peta agar checkout <strong>Antar oleh Penjual</strong> otomatis menghitung jarak berkendara dan estimasi ongkir.
              </p>
            </div>
          </div>

          <DeliveryMapPicker
            mode="store"
            value={
              typeof storeLat === 'number' && typeof storeLng === 'number'
                ? { lat: storeLat, lng: storeLng, label: storeAddressLabel }
                : null
            }
            onChange={(loc) => {
              setStoreLat(loc.lat);
              setStoreLng(loc.lng);
              if (loc.label) setStoreAddressLabel(loc.label);
            }}
            heightClassName="h-64"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Label Alamat Toko (tampil untuk referensi pickup/kurir)</label>
              <input
                value={storeAddressLabel}
                onChange={(e) => setStoreAddressLabel(e.target.value)}
                placeholder="Contoh: Jl. Melati No. 12, Kec. Sukmajaya"
                className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2 text-sm outline-none focus:border-[#C26D1F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Tarif Dasar Ongkir (Rp)</label>
              <input
                type="number"
                min={0}
                step={1000}
                value={shippingBaseFee}
                onChange={(e) => setShippingBaseFee(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2 text-sm tabular-nums outline-none focus:border-[#C26D1F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Jarak Dasar Termasuk (km)</label>
              <input
                type="number"
                min={0}
                step={0.5}
                value={shippingBaseKm}
                onChange={(e) => setShippingBaseKm(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2 text-sm tabular-nums outline-none focus:border-[#C26D1F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Tarif per km Berikutnya (Rp)</label>
              <input
                type="number"
                min={0}
                step={500}
                value={shippingPerKm}
                onChange={(e) => setShippingPerKm(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2 text-sm tabular-nums outline-none focus:border-[#C26D1F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Batas Jarak Maksimal (km, 0 = tanpa batas)</label>
              <input
                type="number"
                min={0}
                value={shippingMaxKm}
                onChange={(e) => setShippingMaxKm(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[#E2D6C5] px-3.5 py-2 text-sm tabular-nums outline-none focus:border-[#C26D1F]"
              />
            </div>
          </div>

          {/* Zona Ongkir Cadangan */}
          <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-4 space-y-3">
            <div>
              <p className="text-xs font-semibold text-[#231A16]">Zona Ongkir Cadangan (tanpa peta)</p>
              <p className="text-[11px] text-[#6B5B53] mt-0.5">
                Dipakai bila pelanggan memilih estimasi zona manual atau saat peta sedang tidak tersedia.
              </p>
            </div>
            <div className="space-y-1.5">
              {shippingZones.map((zone) => (
                <div key={zone.id} className="flex items-center justify-between gap-2 bg-white border border-[#EAE0D2] rounded-lg px-3 py-2 text-xs">
                  <span className="font-medium text-[#231A16] truncate">{zone.name}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-semibold text-[#9C5312] tabular-nums">
                      Rp {zone.fee.toLocaleString('id-ID')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShippingZones((prev) => prev.filter((z) => z.id !== zone.id))}
                      className="text-[#8E7D74] hover:text-[#BE123C] cursor-pointer"
                      aria-label={`Hapus zona ${zone.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={newZoneName}
                onChange={(e) => setNewZoneName(e.target.value)}
                placeholder="Nama area/zona baru"
                className="flex-1 rounded-lg border border-[#E2D6C5] bg-white px-3 py-2 text-xs outline-none"
              />
              <input
                type="number"
                min={0}
                step={1000}
                value={newZoneFee}
                onChange={(e) => setNewZoneFee(Number(e.target.value) || 0)}
                placeholder="Tarif (Rp)"
                className="sm:w-32 rounded-lg border border-[#E2D6C5] bg-white px-3 py-2 text-xs tabular-nums outline-none"
              />
              <button
                type="button"
                onClick={handleAddZone}
                className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[#231A16] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Zona
              </button>
            </div>
          </div>
        </div>

        {/* Upload QRIS Statis & Otomatis Dinamis EMVCo */}
        <div className="pt-5 border-t border-[#F3ECE1] space-y-3">
          <div className="flex items-start gap-2.5">
            <QrCode className="w-4 h-4 text-[#C26D1F] shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-sm text-[#231A16]">QRIS Statis &amp; Dinamis Otomatis (EMVCo)</h4>
              <p className="text-xs text-[#6B5B53] mt-0.5">
                Unggah gambar QRIS resmi milik toko. Aplikasi otomatis membaca isinya untuk menghasilkan <strong>QRIS Dinamis</strong> sehingga nominal total (termasuk ongkir) langsung terisi saat pelanggan scan.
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
              <div className="text-xs text-[#4A3D36] space-y-1">
                {qrisPayloadValid ? (
                  <p className="font-semibold text-emerald-800">
                    QRIS Dinamis Aktif{qrisMerchantName ? ` · Merchant: ${qrisMerchantName}` : ''}
                  </p>
                ) : qrisImageUrl ? (
                  <p className="font-medium text-amber-800">
                    Mode QRIS Statis aktif. Untuk nominal otomatis, pastikan teks QRIS terbaca atau tempel manual di bawah.
                  </p>
                ) : (
                  <p>Crop bagian kode QR &amp; nama toko saja agar pembacaan otomatis tajam dan akurat.</p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => qrisInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] text-white text-xs font-semibold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {qrisImageUrl ? 'Ganti Gambar QRIS' : 'Unggah Gambar QRIS'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowManualPayload((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-[#231A16] text-xs font-semibold cursor-pointer"
                >
                  {showManualPayload ? 'Sembunyikan Teks QRIS' : 'Tempel Teks QRIS Manual'}
                </button>
                {(qrisImageUrl || qrisPayload) && (
                  <button
                    type="button"
                    onClick={() => {
                      setQrisImageUrl('');
                      setQrisPayload('');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[#9F1239] text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus
                  </button>
                )}
              </div>
            </div>
          </div>

          {showManualPayload && (
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#6B5B53]">
                Payload String QRIS EMVCo (diawali <code>000201...</code>)
              </label>
              <textarea
                rows={3}
                value={qrisPayload}
                onChange={(e) => setQrisPayload(e.target.value)}
                placeholder="00020101021126..."
                className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3 py-2 text-[11px] font-mono outline-none focus:border-[#C26D1F]"
              />
            </div>
          )}
        </div>

        {/* Auto-Sync Google Sheets */}
        <div className="pt-5 border-t border-[#F3ECE1] space-y-3">
          <div className="flex items-start gap-2.5">
            <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-sm text-[#231A16]">Auto-Kirim Laporan ke Google Sheets</h4>
              <p className="text-xs text-[#6B5B53] mt-0.5">
                Setiap transaksi lunas (beserta nama petugas) masuk ke sheet <strong>Transaksi</strong> dan riwayat perubahan stok BMHP otomatis masuk ke sheet terpisah <strong>Riwayat BMHP</strong>. Pengaturan tersimpan permanen di Cloud.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <input
              type="url"
              value={sheetsWebhookUrl}
              onChange={(e) => setSheetsWebhookUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/AKfycb.../exec"
              className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3.5 py-2.5 text-xs font-mono outline-none focus:border-[#C26D1F]"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={testingSheets}
                onClick={() => void handleTestSheets('both')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
              >
                {testingSheets ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Tes Transaksi &amp; BMHP
              </button>
              <button
                type="button"
                disabled={testingSheets}
                onClick={() => void handleTestSheets('transaksi')}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] disabled:opacity-60 text-xs font-semibold text-[#231A16] cursor-pointer whitespace-nowrap"
              >
                Tes Transaksi
              </button>
              <button
                type="button"
                disabled={testingSheets}
                onClick={() => void handleTestSheets('bmhp')}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] disabled:opacity-60 text-xs font-semibold text-[#231A16] cursor-pointer whitespace-nowrap"
              >
                Tes Riwayat BMHP
              </button>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-sm text-[#231A16] cursor-pointer">
            <input
              type="checkbox"
              checked={sheetsAutoSync}
              onChange={(e) => setSheetsAutoSync(e.target.checked)}
              className="accent-[#C26D1F] w-4 h-4"
            />
            Aktifkan pengiriman otomatis transaksi &amp; riwayat BMHP ke Google Sheets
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

        <div className="flex justify-end pt-2">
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

      {/* Panduan Akses Online di Mana Saja */}
      <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
        <div>
          <h3 className="font-semibold text-sm text-[#231A16]">Panduan Akses Online &amp; Login Tim</h3>
          <p className="text-xs text-[#6B5B53] mt-0.5">
            Bagikan tautan panel tim di bawah ini kepada istri atau kasir setelah email Google mereka didaftarkan di bagian <strong>Kelola Tim &amp; Hak Akses</strong>.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="border border-[#F0E8DC] bg-[#FDFBF7] rounded-xl p-3.5 flex gap-3">
            <Rocket className="w-4 h-4 text-[#C26D1F] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#231A16]">1. Publish Setiap Pembaruan</p>
              <p className="text-[11px] text-[#6B5B53] leading-relaxed">
                Klik tombol <strong>Publish</strong> agar versi terbaru langsung aktif di URL publik 24 jam.
              </p>
            </div>
          </div>

          <div className="border border-[#F0E8DC] bg-[#FDFBF7] rounded-xl p-3.5 flex gap-3">
            <Globe className="w-4 h-4 text-[#C26D1F] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#231A16]">2. Bedakan Link Toko &amp; Tim</p>
              <p className="text-[11px] text-[#6B5B53] leading-relaxed">
                Link berakhiran <code>?store=1</code> khusus pelanggan. Link utama membuka Panel Pemilik/Tim (login Google).
              </p>
            </div>
          </div>

          <div className="border border-[#F0E8DC] bg-[#FDFBF7] rounded-xl p-3.5 flex gap-3">
            <Smartphone className="w-4 h-4 text-[#C26D1F] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#231A16]">3. Simpan di Layar Utama HP</p>
              <p className="text-[11px] text-[#6B5B53] leading-relaxed">
                Pilih <strong>Add to Home Screen</strong> di browser HP/tablet agar siap dipakai seperti aplikasi kasir.
              </p>
            </div>
          </div>

          <div className="border border-[#F0E8DC] bg-[#FDFBF7] rounded-xl p-3.5 flex gap-3">
            <ShieldCheck className="w-4 h-4 text-[#C26D1F] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#231A16]">4. Custom Domain (Opsional)</p>
              <p className="text-[11px] text-[#6B5B53] leading-relaxed">
                Tambahkan domain sendiri di <strong>Firebase Authentication → Authorized Domains</strong> agar login Google lancar.
              </p>
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-[#F3ECE1] flex flex-col sm:flex-row gap-2">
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
            {copiedOwnerLink ? 'Tersalin' : 'Salin Link Panel Tim'}
          </button>
        </div>
      </div>

      {/* Panduan Lanjutan QRIS Dinamis, Midtrans & Google Sheets */}
      <div className="bg-white border border-[#EAE0D2] rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#FDFBF7] cursor-pointer"
        >
          <div>
            <h3 className="font-semibold text-sm text-[#231A16]">
              Panduan QRIS Dinamis, Midtrans (Opsional) &amp; Google Sheets
            </h3>
            <p className="text-xs text-[#6B5B53] mt-0.5">
              Langkah menghubungkan QRIS dinamis gratis, opsi verifikasi otomatis Midtrans, dan pembukuan Sheets.
            </p>
          </div>
          {showAdvanced ? <ChevronUp className="w-4 h-4 text-[#6B5B53]" /> : <ChevronDown className="w-4 h-4 text-[#6B5B53]" />}
        </button>

        {showAdvanced && (
          <div className="px-5 pb-5 space-y-5 border-t border-[#F3ECE1] pt-4 text-xs text-[#4A3D36] leading-relaxed">
            <div className="space-y-2">
              <p className="font-semibold text-[#231A16]">A. Cara Kerja QRIS Dinamis Gratis (EMVCo)</p>
              <ol className="list-decimal pl-5 space-y-1">
                <li>Unggah gambar QRIS statis resmi toko (GoPay Merchant, DANA Bisnis, ShopeePay Merchant, Livin&apos; Merchant, BRI, atau BCA) di kolom QRIS di atas.</li>
                <li>Aplikasi otomatis mengekstrak teks QRIS standar EMVCo lalu menambahkan nominal tagihan (termasuk ongkir) ke dalam kode QR baru setiap kali transaksi dibuka.</li>
                <li>Saat discan pelanggan, nominal rupiah otomatis terisi tanpa perlu mengetik manual. Verifikasi dana masuk tetap dicek di notifikasi aplikasi merchant sebelum klik <strong>Konfirmasi Lunas</strong>.</li>
              </ol>
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-[#231A16]">B. Panduan Opsi Lanjutan: Midtrans / Xendit (Verifikasi Otomatis)</p>
              <ol className="list-decimal pl-5 space-y-1">
                <li>Jika volume pesanan sudah sangat tinggi dan Anda ingin status <em>Lunas</em> berubah otomatis tanpa cek mutasi manual, daftar akun usaha di <strong>midtrans.com</strong> atau <strong>xendit.co</strong>.</li>
                <li>Siapkan foto KTP, NPWP (bila ada), buku rekening, dan foto katalog/toko online BuyaNoor untuk proses verifikasi KYC (sekitar 3–7 hari kerja).</li>
                <li>Setelah disetujui, aktifkan metode <strong>QRIS &amp; Virtual Account</strong> (biaya MDR standar sekitar 0,7% untuk QRIS).</li>
                <li>Pada tahap integrasi berikutnya, hubungkan API server Midtrans agar pembayaran terkonfirmasi otomatis melalui webhook resmi.</li>
              </ol>
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-[#231A16]">C. Cara Menghubungkan Laporan Otomatis ke Google Sheets</p>
              <ol className="list-decimal pl-5 space-y-1">
                <li>Buat Google Sheets baru, lalu buka <strong>Extensions → Apps Script</strong>.</li>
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
                <li><strong>Penting:</strong> Jangan klik <em>Jalankan</em> pada fungsi <code>doPost</code> (karena hanya berjalan otomatis saat dipanggil aplikasi). Jika ingin membuat header tab secara manual dari editor, pilih fungsi <strong><code>setupSheetsManual</code></strong> lalu klik <strong>Jalankan</strong>.</li>
                <li>Klik <strong>Save → Deploy → New deployment → Web app</strong> (jika memperbarui skrip lama: pilih <strong>Deploy → Kelola deployment / Manage deployments → Edit → Versi: Versi Baru / New version → Terapkan / Deploy</strong>).</li>
                <li>Pilih <em>Execute as:</em> <strong>Me</strong> dan <em>Who has access:</em> <strong>Anyone</strong>.</li>
                <li>Skrip otomatis membuat dua tab sheet terpisah: <strong>Transaksi</strong> (dengan kolom <em>Petugas / Kasir</em>) dan <strong>Riwayat BMHP</strong>.</li>
                <li>Salin URL <code>/exec</code> ke kolom di atas, klik <strong>Tes Transaksi &amp; BMHP</strong>, aktifkan centang auto-kirim, lalu simpan.</li>
              </ol>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
