import jsQR from 'jsqr';

interface TlvTag {
  id: string;
  value: string;
}

/** Hitung CRC16-CCITT (polynomial 0x1021, init 0xFFFF) sesuai standar EMVCo QRIS */
export function computeCrc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Parse TLV EMVCo MPM QRIS secara aman agar tidak merusak isi Tag nama merchant */
export function parseEmvTlv(raw: string): TlvTag[] | null {
  const s = raw.trim();
  if (!s || !s.startsWith('000201')) return null;

  const tags: TlvTag[] = [];
  let i = 0;
  while (i < s.length) {
    if (i + 4 > s.length) return null;
    const id = s.slice(i, i + 2);
    const lenStr = s.slice(i + 2, i + 4);
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(lenStr)) return null;
    const len = parseInt(lenStr, 10);
    const startVal = i + 4;
    const endVal = startVal + len;
    if (endVal > s.length) return null;
    const value = s.slice(startVal, endVal);
    tags.push({ id, value });
    i = endVal;
  }

  return tags.length > 0 ? tags : null;
}

/** Validasi apakah string adalah QRIS EMVCo yang sah (memiliki header 000201 & tag dasar) */
export function isValidQrisPayload(raw: string | undefined | null): boolean {
  if (!raw) return false;
  const tags = parseEmvTlv(raw);
  if (!tags) return false;
  const hasFormat = tags.some((t) => t.id === '00' && t.value === '01');
  const hasCurrency = tags.some((t) => t.id === '53' && t.value === '360');
  const hasCountry = tags.some((t) => t.id === '58' && t.value.toUpperCase() === 'ID');
  return hasFormat && (hasCurrency || hasCountry);
}

/** Ambil nama merchant dari Tag 59 jika ada */
export function extractQrisMerchantName(raw: string | undefined | null): string {
  if (!raw) return '';
  const tags = parseEmvTlv(raw);
  if (!tags) return '';
  return tags.find((t) => t.id === '59')?.value?.trim() || '';
}

/**
 * Konversi payload QRIS Statis menjadi QRIS Dinamis resmi (Tag 01=12, Tag 54=nominal, CRC16 Tag 63).
 * Mengembalikan null jika payload sumber tidak valid.
 */
export function buildDynamicQris(staticPayload: string | undefined | null, amount: number): string | null {
  if (!staticPayload || !isValidQrisPayload(staticPayload)) return null;
  const roundedAmount = Math.round(amount);
  if (!Number.isFinite(roundedAmount) || roundedAmount <= 0) return null;

  const tags = parseEmvTlv(staticPayload);
  if (!tags) return null;

  // Buang CRC lama (Tag 63) dan Tag 54 lama
  const filtered = tags.filter((t) => t.id !== '63' && t.id !== '54');

  // Ubah Point of Initiation Method (Tag 01): 11 (statis) -> 12 (dinamis)
  const updated: TlvTag[] = [];
  let hasTag01 = false;
  let inserted54 = false;
  const amountTag: TlvTag = { id: '54', value: String(roundedAmount) };

  for (const tag of filtered) {
    if (tag.id === '01') {
      hasTag01 = true;
      updated.push({ id: '01', value: '12' });
      continue;
    }
    // Letakkan Tag 54 tepat setelah Tag 53 (Transaction Currency) atau sebelum Tag 55..62
    if (!inserted54 && Number(tag.id) > 54) {
      updated.push(amountTag);
      inserted54 = true;
    }
    updated.push(tag);
  }

  if (!hasTag01) {
    // Sisipkan setelah Tag 00
    updated.splice(1, 0, { id: '01', value: '12' });
  }
  if (!inserted54) {
    updated.push(amountTag);
  }

  const body = updated
    .map((t) => `${t.id}${String(t.value.length).padStart(2, '0')}${t.value}`)
    .join('');

  const withCrcPrefix = `${body}6304`;
  const crc = computeCrc16Ccitt(withCrcPrefix);
  return `${withCrcPrefix}${crc}`;
}

/** Decode string QRIS langsung dari file gambar (PNG/JPG/WebP) menggunakan jsQR */
export async function decodeQrisFromFile(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(null);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(null);
      img.onload = () => {
        // Coba beberapa ukuran canvas agar QRIS resolusi tinggi maupun kecil tetap mudah terbaca
        const targetWidths = [Math.min(1200, img.width), Math.min(800, img.width), Math.min(500, img.width)];
        for (const maxW of targetWidths) {
          const scale = maxW / Math.max(1, img.width);
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) continue;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const imageData = ctx.getImageData(0, 0, w, h);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'attemptBoth',
          });
          if (code?.data && isValidQrisPayload(code.data)) {
            resolve(code.data.trim());
            return;
          }
        }
        resolve(null);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string, crossOrigin?: 'anonymous' | 'use-credentials'): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar QRIS.'));
    img.src = src;
  });
}

/** Unduh kartu pembayaran QRIS (nama toko, nomor order, nominal, kode QR) sebagai file PNG */
export async function downloadQrisCardPng(options: {
  svgElement?: SVGSVGElement | null;
  staticImageUrl?: string | null;
  storeName: string;
  orderNumber: string;
  amount: number;
}): Promise<boolean> {
  const width = 640;
  const height = 820;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // Background krem hangat
  ctx.fillStyle = '#FDFBF7';
  ctx.fillRect(0, 0, width, height);

  // Border luar
  ctx.strokeStyle = '#EAE0D2';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  // Header brand
  ctx.textAlign = 'center';
  ctx.fillStyle = '#231A16';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText((options.storeName || 'BuyaNoor').slice(0, 32), width / 2, 82);

  ctx.fillStyle = '#9C5312';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('PEMBAYARAN QRIS RESMI', width / 2, 114);

  // Order & Nominal
  ctx.fillStyle = '#6B5B53';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(`#${options.orderNumber}`, width / 2, 158);

  const formattedRp = `Rp ${Math.round(options.amount).toLocaleString('id-ID')}`;
  ctx.fillStyle = '#C26D1F';
  ctx.font = 'bold 38px system-ui, sans-serif';
  ctx.fillText(formattedRp, width / 2, 208);

  // Kotak putih QR
  const boxX = 110;
  const boxY = 240;
  const boxSize = 420;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(boxX, boxY, boxSize, boxSize);
  ctx.strokeStyle = '#EAE0D2';
  ctx.lineWidth = 2;
  ctx.strokeRect(boxX, boxY, boxSize, boxSize);

  let qrImg: HTMLImageElement | null = null;
  let objectUrl: string | null = null;

  try {
    if (options.svgElement) {
      const cloned = options.svgElement.cloneNode(true) as SVGSVGElement;
      if (!cloned.getAttribute('xmlns')) {
        cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      }
      cloned.setAttribute('width', '380');
      cloned.setAttribute('height', '380');
      const svgText = new XMLSerializer().serializeToString(cloned);
      const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      objectUrl = URL.createObjectURL(blob);
      qrImg = await loadImage(objectUrl);
    } else if (options.staticImageUrl) {
      qrImg = await loadImage(
        options.staticImageUrl,
        options.staticImageUrl.startsWith('data:') ? undefined : 'anonymous'
      );
    }

    if (!qrImg) return false;

    const pad = 20;
    const maxDraw = boxSize - pad * 2;
    const ratio = Math.min(maxDraw / Math.max(1, qrImg.width), maxDraw / Math.max(1, qrImg.height));
    const drawW = qrImg.width * ratio;
    const drawH = qrImg.height * ratio;
    const drawX = boxX + (boxSize - drawW) / 2;
    const drawY = boxY + (boxSize - drawH) / 2;
    ctx.drawImage(qrImg, drawX, drawY, drawW, drawH);
  } catch {
    return false;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }

  // Footer instruksi
  ctx.fillStyle = '#4A3D36';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Scan kode di atas lewat aplikasi e-wallet atau m-banking', width / 2, 708);
  ctx.fillStyle = '#6B5B53';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Kirim bukti bayar & pantau status di menu Lacak Pesanan', width / 2, 738);

  const safeOrder = options.orderNumber.replace(/[^a-zA-Z0-9_-]/g, '');
  const pngUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = pngUrl;
  link.download = `QRIS-${safeOrder || 'BuyaNoor'}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}
