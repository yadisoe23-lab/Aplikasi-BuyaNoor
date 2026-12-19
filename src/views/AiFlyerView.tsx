import { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Download,
  Upload,
  Copy,
  Check,
  Trash2,
  Loader2,
  AlertCircle,
  Wand2,
  Image as ImageIcon,
  Palette,
} from 'lucide-react';
import type { AiGeneratedContent, ProductCategory, PublicProduct } from '../types';
import { formatRp } from '../lib/format';
import { useToast } from '../components/ToastProvider';

interface AiFlyerViewProps {
  products: PublicProduct[];
  initialData: { name: string; category: ProductCategory; price: number } | null;
  storeName: string;
  contactLine: string;
}

type FlyerRatio = '1:1' | '4:5' | '9:16';
type FlyerTheme = 'caramel' | 'berry' | 'luxury' | 'matcha';
type SocialPlatform = 'instagram' | 'tiktok' | 'youtube' | 'whatsapp';
type CopyTone = 'hangat' | 'santai' | 'fomo' | 'elegan';

const THEMES: Record<
  FlyerTheme,
  { bg1: string; bg2: string; accent: string; badgeBg: string; badgeText: string; text: string; sub: string; card: string; label: string }
> = {
  caramel: {
    label: 'Caramel',
    bg1: '#FFFBF2',
    bg2: '#F8DFB4',
    accent: '#C26D1F',
    badgeBg: '#BE123C',
    badgeText: '#FFFFFF',
    text: '#2E1B11',
    sub: '#7C4A22',
    card: '#FFFFFF',
  },
  berry: {
    label: 'Berry',
    bg1: '#FFF1F2',
    bg2: '#FECDD3',
    accent: '#BE123C',
    badgeBg: '#881337',
    badgeText: '#FFFFFF',
    text: '#4C0519',
    sub: '#9F1239',
    card: '#FFFFFF',
  },
  luxury: {
    label: 'Espresso',
    bg1: '#231A16',
    bg2: '#3B2C24',
    accent: '#D98A3A',
    badgeBg: '#D98A3A',
    badgeText: '#231A16',
    text: '#FDFBF7',
    sub: '#E6D6C5',
    card: '#2E231D',
  },
  matcha: {
    label: 'Matcha',
    bg1: '#F0FDF4',
    bg2: '#BBF7D0',
    accent: '#047857',
    badgeBg: '#064E3B',
    badgeText: '#FFFFFF',
    text: '#064E3B',
    sub: '#047857',
    card: '#FFFFFF',
  },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 2
): number {
  const words = String(text || '').split(' ');
  let line = '';
  const lines: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const test = line + words[i] + ' ';
    if (ctx.measureText(test).width > maxWidth && i > 0) {
      lines.push(line.trim());
      line = words[i] + ' ';
      if (lines.length === maxLines - 1) break;
    } else {
      line = test;
    }
  }
  lines.push(line.trim());
  const finalLines = lines.slice(0, maxLines);
  finalLines.forEach((ln, idx) => ctx.fillText(ln, x, y + idx * lineHeight));
  return y + finalLines.length * lineHeight;
}

export function AiFlyerView({ products, initialData, storeName, contactLine }: AiFlyerViewProps) {
  const { showToast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [flyerMode, setFlyerMode] = useState<'free' | 'ai'>('free');
  const [selectedProductId, setSelectedProductId] = useState<string>('');

  const [name, setName] = useState('Soft Cookies Choco Chunk');
  const [category, setCategory] = useState<ProductCategory>('Cookies');
  const [priceText, setPriceText] = useState('Rp 15.000 / pcs');
  const [promo, setPromo] = useState('FRESH FROM OVEN');
  const [orderInfo, setOrderInfo] = useState('Ready Stock & Open PO · Bisa QRIS');
  const [contact, setContact] = useState(contactLine || '@maniskala.id');
  const [sellingPoints, setSellingPoints] = useState('');
  const [ratio, setRatio] = useState<FlyerRatio>('4:5');
  const [theme, setTheme] = useState<FlyerTheme>('caramel');
  const [platform, setPlatform] = useState<SocialPlatform>('instagram');
  const [tone, setTone] = useState<CopyTone>('hangat');

  const [photoImg, setPhotoImg] = useState<HTMLImageElement | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [refBase64, setRefBase64] = useState<string | null>(null);
  const [refMime, setRefMime] = useState<string | null>(null);

  const [autoDesigning, setAutoDesigning] = useState(false);
  const [generatingFlyer, setGeneratingFlyer] = useState(false);
  const [aiFlyerUrl, setAiFlyerUrl] = useState<string | null>(null);
  const [aiFlyerError, setAiFlyerError] = useState<string | null>(null);

  const [generating, setGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiGeneratedContent | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (initialData) {
      setName(initialData.name);
      setCategory(initialData.category);
      setPriceText(`${formatRp(initialData.price)} / pcs`);
    }
  }, [initialData]);

  useEffect(() => {
    if (contactLine) setContact(contactLine);
  }, [contactLine]);

  useEffect(() => {
    if (flyerMode !== 'free') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dims =
      ratio === '1:1'
        ? { w: 720, h: 720 }
        : ratio === '9:16'
          ? { w: 720, h: 1280 }
          : { w: 720, h: 900 };

    canvas.width = dims.w;
    canvas.height = dims.h;

    const t = THEMES[theme];
    const grad = ctx.createLinearGradient(0, 0, dims.w, dims.h);
    grad.addColorStop(0, t.bg1);
    grad.addColorStop(1, t.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, dims.w, dims.h);

    ctx.fillStyle = theme === 'luxury' ? 'rgba(217,138,58,0.1)' : 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(dims.w - 40, 90, 145, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(50, dims.h - 70, 120, 0, Math.PI * 2);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.fillStyle = t.accent;
    ctx.font = '700 28px Georgia, serif';
    ctx.fillText(storeName.toUpperCase(), dims.w / 2, 58);

    if (promo.trim()) {
      ctx.font = '700 18px sans-serif';
      const label = promo.trim().toUpperCase();
      const bw = Math.min(dims.w - 100, ctx.measureText(label).width + 48);
      drawRoundedRect(ctx, (dims.w - bw) / 2, 78, bw, 40, 20);
      ctx.fillStyle = t.badgeBg;
      ctx.fill();
      ctx.fillStyle = t.badgeText;
      ctx.fillText(label, dims.w / 2, 105);
    }

    const photoSize = ratio === '1:1' ? 305 : ratio === '9:16' ? 530 : 400;
    const px = (dims.w - photoSize) / 2;
    const py = 148;

    ctx.save();
    drawRoundedRect(ctx, px - 8, py - 8, photoSize + 16, photoSize + 16, 34);
    ctx.fillStyle = t.card;
    ctx.shadowColor = 'rgba(0,0,0,0.12)';
    ctx.shadowBlur = 22;
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, px, py, photoSize, photoSize, 26);
    ctx.clip();
    if (photoImg) {
      const scale = Math.max(photoSize / photoImg.width, photoSize / photoImg.height);
      const sw = photoSize / scale;
      const sh = photoSize / scale;
      const sx = (photoImg.width - sw) / 2;
      const sy = (photoImg.height - sh) / 2;
      ctx.drawImage(photoImg, sx, sy, sw, sh, px, py, photoSize, photoSize);
    } else {
      ctx.fillStyle = theme === 'luxury' ? '#3B2C24' : '#F6E7D1';
      ctx.fillRect(px, py, photoSize, photoSize);
      const cx = px + photoSize / 2;
      const cy = py + photoSize / 2;
      ctx.fillStyle = '#9C5312';
      ctx.beginPath();
      ctx.arc(cx, cy - 10, photoSize * 0.27, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#C26D1F';
      ctx.beginPath();
      ctx.arc(cx - 5, cy - 15, photoSize * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2E1B11';
      [
        [-0.09, -0.09, 0.04],
        [0.08, -0.06, 0.036],
        [-0.02, 0.05, 0.042],
        [0.11, 0.07, 0.03],
        [-0.12, 0.04, 0.028],
      ].forEach(([ox, oy, rr]) => {
        ctx.beginPath();
        ctx.arc(cx + ox * photoSize, cy + oy * photoSize - 10, rr * photoSize, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = theme === 'luxury' ? '#E6D6C5' : '#6B5B53';
      ctx.font = '600 18px sans-serif';
      ctx.fillText('Upload foto produk asli Anda', cx, py + photoSize - 26);
    }
    ctx.restore();

    let cursorY = py + photoSize + 60;
    ctx.fillStyle = t.text;
    ctx.font = '700 40px Georgia, serif';
    cursorY = drawWrappedText(ctx, name || 'Soft Cookies', dims.w / 2, cursorY, dims.w - 84, 48, 2);

    cursorY += 14;
    ctx.font = '700 32px sans-serif';
    const pw = Math.min(dims.w - 100, ctx.measureText(priceText || 'Rp 15.000').width + 64);
    drawRoundedRect(ctx, (dims.w - pw) / 2, cursorY, pw, 60, 30);
    ctx.fillStyle = t.accent;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(priceText || 'Rp 15.000', dims.w / 2, cursorY + 41);

    const footerY = dims.h - 118;
    drawRoundedRect(ctx, 42, footerY, dims.w - 84, 86, 22);
    ctx.fillStyle = t.card;
    ctx.fill();
    ctx.fillStyle = t.sub;
    ctx.font = '600 19px sans-serif';
    ctx.fillText(orderInfo || 'Ready Stock & Open PO', dims.w / 2, footerY + 34);
    ctx.fillStyle = t.text;
    ctx.font = '700 21px sans-serif';
    ctx.fillText(contact || '@maniskala.id', dims.w / 2, footerY + 66);
  }, [flyerMode, name, priceText, promo, orderInfo, contact, ratio, theme, photoImg, storeName]);

  const loadImageAsReference = async (src: string, fallbackMime = 'image/jpeg') => {
    try {
      const response = await fetch(src);
      if (!response.ok) return;
      const blob = await response.blob();
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result);
        const commaIdx = dataUrl.indexOf(',');
        if (commaIdx > -1) {
          setRefBase64(dataUrl.slice(commaIdx + 1));
          setRefMime(blob.type || fallbackMime);
        }
      };
      reader.readAsDataURL(blob);
    } catch {
      setRefBase64(null);
      setRefMime(null);
    }
  };

  const handleSelectProduct = (prodId: string) => {
    setSelectedProductId(prodId);
    const prod = products.find((p) => p.id === prodId);
    if (!prod) return;
    setName(prod.name);
    setCategory(prod.category);
    setPriceText(`${formatRp(prod.price)} / pcs`);

    const lowerName = prod.name.toLowerCase();
    if (lowerName.includes('matcha')) setTheme('matcha');
    else if (prod.category === 'Puding') setTheme('berry');
    else if (prod.category === 'Hampers') setTheme('luxury');
    else setTheme('caramel');

    if (prod.imageUrl) {
      setPhotoPreviewUrl(prod.imageUrl);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => setPhotoImg(img);
      img.onerror = () => setPhotoImg(null);
      img.src = prod.imageUrl;
      void loadImageAsReference(prod.imageUrl);
    }
    showToast(`Produk "${prod.name}" dimuat ke flyer.`);
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedProductId('');
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      setPhotoPreviewUrl(dataUrl);
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx > -1) {
        setRefBase64(dataUrl.slice(commaIdx + 1));
        setRefMime(file.type || 'image/jpeg');
      }
      const img = new Image();
      img.onload = () => setPhotoImg(img);
      img.src = dataUrl;
      showToast('Foto produk dimuat ke flyer.');
    };
    reader.readAsDataURL(file);
  };

  const handleAutoDesign = async () => {
    if (!name.trim()) return;
    setAutoDesigning(true);
    try {
      const lower = name.toLowerCase();
      if (lower.includes('matcha')) setTheme('matcha');
      else if (category === 'Puding') setTheme('berry');
      else if (category === 'Hampers') setTheme('luxury');
      else setTheme('caramel');

      const res = await fetch('/api/ai/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productName: name,
          category,
          price: priceText,
          promo,
          orderInfo,
          contact,
          platform,
          tone,
          sellingPoints,
        }),
      });
      const json = (await res.json()) as { data?: AiGeneratedContent; error?: string };
      if (!res.ok || !json.data) {
        throw new Error(json.error || 'Gagal merancang flyer otomatis.');
      }

      const shortPromo = json.data.hook
        .replace(/[.!?]+$/, '')
        .split(' ')
        .slice(0, 5)
        .join(' ')
        .toUpperCase();
      if (shortPromo) setPromo(shortPromo);
      if (json.data.cta) setOrderInfo(json.data.cta.slice(0, 62));
      setAiResult(json.data);
      showToast('Headline promo, info order & tema flyer dirancang otomatis!');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal merancang otomatis.';
      showToast(msg, 'error');
    } finally {
      setAutoDesigning(false);
    }
  };

  const handleGenerateAiFlyer = async () => {
    if (!name.trim()) return;
    setGeneratingFlyer(true);
    setAiFlyerError(null);
    try {
      const res = await fetch('/api/ai/flyer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productName: name,
          category,
          price: priceText,
          promo,
          orderInfo,
          contact,
          style: theme,
          ratio,
          referenceImageBase64: refBase64 ?? undefined,
          referenceImageMime: refMime ?? undefined,
        }),
      });
      const json = (await res.json()) as { imageUrl?: string; error?: string };
      if (!res.ok || !json.imageUrl) {
        throw new Error(
          json.error ||
            'Gagal membuat flyer AI penuh. Pastikan API key berbayar sudah aktif pada server atau gunakan Mode Gratis.'
        );
      }
      setAiFlyerUrl(json.imageUrl);
      showToast('Flyer AI penuh berhasil dibuat!');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal menghubungi layanan flyer AI.';
      setAiFlyerError(message);
    } finally {
      setGeneratingFlyer(false);
    }
  };

  const handleDownloadPng = () => {
    const slug = (name.trim() || 'flyer-maniskala').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const link = document.createElement('a');
    if (flyerMode === 'ai') {
      if (!aiFlyerUrl) return;
      link.download = `${slug}-ai-${ratio.replace(':', 'x')}.png`;
      link.href = aiFlyerUrl;
      link.click();
      showToast('Flyer AI PNG berhasil diunduh.');
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    link.download = `${slug}-${ratio.replace(':', 'x')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('Flyer PNG berhasil diunduh.');
  };

  const handleGenerateAi = async () => {
    setGenerating(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productName: name,
          category,
          price: priceText,
          promo,
          orderInfo,
          contact,
          platform,
          tone,
          sellingPoints,
        }),
      });
      const json = (await res.json()) as { data?: AiGeneratedContent; error?: string };
      if (!res.ok || !json.data) {
        throw new Error(json.error || 'Gagal menghasilkan konten AI.');
      }
      setAiResult(json.data);
      showToast('Konten promosi AI berhasil dibuat.');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal menghubungi layanan AI.';
      setAiError(message);
    } finally {
      setGenerating(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast('Teks disalin ke clipboard.');
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      showToast('Gagal menyalin otomatis. Silakan salin manual.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#9C5312]">Editor Visual &amp; Copywriting AI</p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#231A16] tracking-tight mt-0.5">
            AI Flyer &amp; Konten
          </h2>
        </div>

        {/* Mode Switcher: Gratis vs AI Penuh */}
        <div className="inline-flex p-1 bg-[#F3ECE1] rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setFlyerMode('free')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              flyerMode === 'free'
                ? 'bg-white text-[#231A16] shadow-xs'
                : 'text-[#6B5B53] hover:text-[#231A16]'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            Auto-Flyer Gratis
          </button>
          <button
            type="button"
            onClick={() => setFlyerMode('ai')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              flyerMode === 'ai'
                ? 'bg-[#231A16] text-white shadow-xs'
                : 'text-[#6B5B53] hover:text-[#231A16]'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            AI Flyer Penuh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Form Kiri */}
        <div className="xl:col-span-5 bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="font-semibold text-sm text-[#231A16]">
              {flyerMode === 'free' ? 'Detail Auto-Flyer Gratis (Canvas)' : 'Detail Poster AI Flyer Penuh'}
            </h3>
            <p className="text-xs text-[#6B5B53] mt-0.5">
              {flyerMode === 'free'
                ? 'Pilih foto dari katalog atau unggah foto sendiri. Tanpa biaya API gambar.'
                : 'Gemini merancang poster promosi utuh (layout + tipografi + visual). Memerlukan API key berbayar di server.'}
            </p>
          </div>

          {products.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Ambil dari Katalog Produk</label>
              <select
                value={selectedProductId}
                onChange={(e) => handleSelectProduct(e.target.value)}
                className="w-full rounded-xl border border-[#E2D6C5] bg-[#FDFBF7] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]"
              >
                <option value="">— Pilih produk tersimpan (opsional) —</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatRp(p.price)})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="border border-dashed border-[#D8CBB8] bg-[#FDFBF7] rounded-xl p-3.5">
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleUpload} className="hidden" />
            {photoPreviewUrl ? (
              <div className="flex items-center gap-3">
                <img src={photoPreviewUrl} alt="Preview produk" className="w-14 h-14 rounded-lg object-cover border border-[#EAE0D2]" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-[#231A16]">
                    {flyerMode === 'ai' ? 'Foto referensi AI aktif' : 'Foto produk aktif'}
                  </p>
                  <p className="text-[11px] text-[#6B5B53]">
                    {flyerMode === 'ai' ? 'Dikirim sebagai acuan visual produk' : 'Otomatis dipotong proporsional'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPhotoImg(null);
                    setPhotoPreviewUrl(null);
                    setRefBase64(null);
                    setRefMime(null);
                    setSelectedProductId('');
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="p-2 rounded-lg text-[#BE123C] hover:bg-rose-50 cursor-pointer"
                  aria-label="Hapus foto produk"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-3 flex flex-col items-center gap-1.5 text-xs font-semibold text-[#9C5312] cursor-pointer"
              >
                <Upload className="w-5 h-5" />
                {flyerMode === 'ai' ? 'Unggah Foto Referensi (Opsional)' : 'Unggah Foto Produk Asli'}
              </button>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Nama Produk</label>
              <input value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#6B5B53] mb-1">Kategori</label>
                <select value={category} onChange={(e) => setCategory(e.target.value as ProductCategory)} className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3 py-2 text-sm outline-none focus:border-[#C26D1F]">
                  <option value="Cookies">Cookies</option>
                  <option value="Puding">Puding</option>
                  <option value="Hampers">Hampers</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B5B53] mb-1">Harga Tampil</label>
                <input value={priceText} onChange={(e) => setPriceText(e.target.value)} className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm font-semibold text-[#9C5312] outline-none focus:border-[#C26D1F]" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#6B5B53] mb-1">Headline Promo</label>
                <input value={promo} onChange={(e) => setPromo(e.target.value)} className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B5B53] mb-1">Platform Target</label>
                <select value={platform} onChange={(e) => setPlatform(e.target.value as SocialPlatform)} className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3 py-2 text-sm outline-none focus:border-[#C26D1F]">
                  <option value="instagram">Instagram</option>
                  <option value="tiktok">TikTok</option>
                  <option value="youtube">YouTube Shorts</option>
                  <option value="whatsapp">WhatsApp</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Gaya Bahasa AI</label>
              <select value={tone} onChange={(e) => setTone(e.target.value as CopyTone)} className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3 py-2 text-sm outline-none focus:border-[#C26D1F]">
                <option value="hangat">Hangat &amp; Homemade</option>
                <option value="santai">Santai &amp; Ramah</option>
                <option value="fomo">Enerjik &amp; Kuota Terbatas</option>
                <option value="elegan">Elegan (Hampers / Kado)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Keunggulan Produk (Opsional)</label>
              <input value={sellingPoints} onChange={(e) => setSellingPoints(e.target.value)} placeholder="Contoh: pakai butter asli, tanpa pengawet, manis pas" className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Info Pemesanan</label>
              <input value={orderInfo} onChange={(e) => setOrderInfo(e.target.value)} className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Kontak / Akun</label>
              <input value={contact} onChange={(e) => setContact(e.target.value)} className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]" />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#6B5B53]">Rasio Flyer</p>
            <div className="grid grid-cols-3 gap-2">
              {(['1:1', '4:5', '9:16'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRatio(r)}
                  className={`py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                    ratio === r
                      ? 'bg-[#231A16] border-[#231A16] text-white'
                      : 'bg-white border-[#EAE0D2] text-[#6B5B53] hover:text-[#231A16]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#6B5B53]">Tema Warna</p>
            <div className="grid grid-cols-4 gap-2">
              {(Object.keys(THEMES) as FlyerTheme[]).map((tKey) => (
                <button
                  key={tKey}
                  type="button"
                  onClick={() => setTheme(tKey)}
                  className={`py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                    theme === tKey
                      ? 'border-[#C26D1F] bg-amber-50 text-[#9C5312]'
                      : 'border-[#EAE0D2] bg-white text-[#6B5B53]'
                  }`}
                >
                  {THEMES[tKey].label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            {flyerMode === 'free' ? (
              <button
                type="button"
                disabled={autoDesigning || !name.trim()}
                onClick={handleAutoDesign}
                className="w-full py-3 px-4 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {autoDesigning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                {autoDesigning ? 'Merancang Flyer...' : 'Rancang Flyer Otomatis (Gratis)'}
              </button>
            ) : (
              <button
                type="button"
                disabled={generatingFlyer || !name.trim()}
                onClick={handleGenerateAiFlyer}
                className="w-full py-3 px-4 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {generatingFlyer ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
                {generatingFlyer ? 'Membuat Poster AI...' : 'Generate Flyer AI Penuh'}
              </button>
            )}

            <button
              type="button"
              disabled={generating || !name.trim()}
              onClick={handleGenerateAi}
              className="w-full py-2.5 px-4 rounded-xl bg-[#C26D1F] hover:bg-[#9C5312] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {generating ? 'Menyusun Copywriting AI...' : 'Generate Caption, SEO & Prompt AI'}
            </button>
          </div>
        </div>

        {/* Kolom Kanan: Preview Flyer + Hasil AI */}
        <div className="xl:col-span-7 space-y-5">
          <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-sm text-[#231A16]">
                {flyerMode === 'free' ? 'Live Preview Auto-Flyer (Gratis)' : 'Hasil Poster AI Flyer Penuh'}
              </h3>
              <button
                type="button"
                disabled={flyerMode === 'ai' && !aiFlyerUrl}
                onClick={handleDownloadPng}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer disabled:cursor-not-allowed"
              >
                <Download className="w-3.5 h-3.5" />
                Download PNG
              </button>
            </div>

            {flyerMode === 'free' ? (
              <div className="bg-[#F7F1E7] rounded-2xl p-4 flex items-center justify-center">
                <canvas ref={canvasRef} className="w-full h-auto max-w-[330px] rounded-xl shadow-md bg-white" />
              </div>
            ) : (
              <div className="bg-[#F7F1E7] rounded-2xl p-4 min-h-[340px] flex flex-col items-center justify-center gap-3">
                {generatingFlyer ? (
                  <div className="text-center space-y-3 py-10">
                    <Loader2 className="w-8 h-8 text-[#C26D1F] animate-spin mx-auto" />
                    <p className="text-sm font-medium text-[#231A16]">Sedang merancang poster promosi dengan AI...</p>
                    <p className="text-xs text-[#6B5B53]">Proses biasanya memakan waktu beberapa detik.</p>
                  </div>
                ) : aiFlyerError ? (
                  <div className="max-w-md w-full bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-[#9F1239] space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-semibold">Pembuatan Flyer AI Belum Berhasil</p>
                        <p className="leading-relaxed">{aiFlyerError}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFlyerMode('free')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-[#9F1239] font-semibold cursor-pointer hover:bg-rose-100"
                    >
                      Beralih ke Auto-Flyer Gratis
                    </button>
                  </div>
                ) : aiFlyerUrl ? (
                  <img
                    src={aiFlyerUrl}
                    alt={`Poster promosi AI ${name}`}
                    className="w-full h-auto max-w-[380px] rounded-xl shadow-md bg-white"
                  />
                ) : (
                  <div className="text-center space-y-2 py-10 px-4 max-w-sm">
                    <ImageIcon className="w-10 h-10 text-[#C26D1F]/70 mx-auto" />
                    <p className="text-sm font-semibold text-[#231A16]">Siap membuat poster promosi utuh</p>
                    <p className="text-xs text-[#6B5B53] leading-relaxed">
                      Klik tombol <strong>Generate Flyer AI Penuh</strong> di panel kiri untuk menghasilkan desain poster lengkap dengan tipografi &amp; pencahayaan bakery.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
            <h3 className="font-semibold text-sm text-[#231A16]">Hasil Copywriting AI</h3>

            {aiError && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-[#9F1239]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{aiError}</span>
              </div>
            )}

            {!aiResult && !generating && !aiError && (
              <div className="py-8 text-center text-sm text-[#6B5B53] bg-[#FDFBF7] border border-dashed border-[#EAE0D2] rounded-xl px-4">
                Klik tombol <strong>Generate Caption, SEO &amp; Prompt AI</strong> untuk menyusun hook, caption lengkap, kata kunci SEO, tagar, serta prompt foto &amp; video otomatis.
              </div>
            )}

            {generating && (
              <div className="space-y-3 animate-pulse">
                <div className="h-16 bg-[#F7F1E7] rounded-xl" />
                <div className="h-28 bg-[#F7F1E7] rounded-xl" />
                <div className="h-20 bg-[#F7F1E7] rounded-xl" />
              </div>
            )}

            {aiResult && !generating && (
              <div className="space-y-3">
                {[
                  { key: 'caption', title: 'Caption Lengkap (Hook + Isi + CTA)', text: aiResult.caption },
                  { key: 'seo', title: 'Kata Kunci SEO', text: aiResult.seoKeywords.join(', ') },
                  { key: 'tags', title: 'Tagar Siap Copy', text: aiResult.hashtags.join(' ') },
                  { key: 'img', title: 'Prompt Foto Produk AI', text: aiResult.imagePrompt },
                  { key: 'vid', title: 'Prompt Storyboard Video Pendek', text: aiResult.videoPrompt },
                ].map((block) => (
                  <div key={block.key} className="border border-[#EAE0D2] bg-[#FDFBF7] rounded-xl p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#231A16]">{block.title}</span>
                      <button
                        type="button"
                        onClick={() => copyText(block.key, block.text)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2D6C5] bg-white hover:bg-[#F7F1E7] text-[11px] font-medium text-[#231A16] cursor-pointer"
                      >
                        {copiedKey === block.key ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                        {copiedKey === block.key ? 'Tersalin' : 'Salin'}
                      </button>
                    </div>
                    <p className="text-xs text-[#4A3D36] whitespace-pre-line leading-relaxed">
                      {block.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
