import { useEffect, useMemo, useRef, useState } from 'react';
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
  Plus,
  X,
} from 'lucide-react';
import type { AiGeneratedContent, ProductCategory, PublicProduct } from '../types';
import { formatRp } from '../lib/format';
import { compressProductImage } from '../lib/image';
import { useToast } from '../components/ToastProvider';

interface AiFlyerViewProps {
  categories: string[];
  products: PublicProduct[];
  initialData: { name: string; category: ProductCategory; price: number } | null;
  storeName: string;
  contactLine: string;
}

type FlyerRatio = '1:1' | '4:5' | '9:16';
type FlyerTheme = 'caramel' | 'berry' | 'luxury' | 'matcha';
type SocialPlatform = 'instagram' | 'tiktok' | 'youtube' | 'whatsapp';
type CopyTone = 'hangat' | 'santai' | 'fomo' | 'elegan';

interface FlyerItem {
  id: string;
  sourceProductId?: string;
  name: string;
  category: ProductCategory;
  priceText: string;
  photoPreviewUrl: string | null;
  imgEl: HTMLImageElement | null;
  refBase64: string | null;
  refMime: string | null;
}

const MAX_FLYER_ITEMS = 6;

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
  const words = String(text || '').trim().split(/\s+/);
  let line = '';
  const lines: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = words[i];
      if (lines.length === maxLines - 1) {
        // Fill remaining words into last line with ellipsis if needed
        const rest = [line, ...words.slice(i + 1)].join(' ');
        let clipped = rest;
        while (ctx.measureText(clipped).width > maxWidth && clipped.length > 3) {
          clipped = `${clipped.slice(0, -2)}…`;
        }
        lines.push(clipped);
        line = '';
        break;
      }
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) {
    let finalLine = line;
    while (ctx.measureText(finalLine).width > maxWidth && finalLine.length > 3) {
      finalLine = `${finalLine.slice(0, -2)}…`;
    }
    lines.push(finalLine);
  }
  const finalLines = lines.slice(0, maxLines);
  finalLines.forEach((ln, idx) => ctx.fillText(ln, x, y + idx * lineHeight));
  return y + finalLines.length * lineHeight;
}

function drawCoverImageOrFallback(
  ctx: CanvasRenderingContext2D,
  imgEl: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  theme: FlyerTheme,
  showHint = false
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();

  if (imgEl && imgEl.width > 0 && imgEl.height > 0) {
    const scale = Math.max(w / imgEl.width, h / imgEl.height);
    const sw = w / scale;
    const sh = h / scale;
    const sx = (imgEl.width - sw) / 2;
    const sy = (imgEl.height - sh) / 2;
    ctx.drawImage(imgEl, sx, sy, sw, sh, x, y, w, h);
  } else {
    ctx.fillStyle = theme === 'luxury' ? '#3B2C24' : '#F6E7D1';
    ctx.fillRect(x, y, w, h);
    const cx = x + w / 2;
    const cy = y + h / 2;
    const baseSize = Math.min(w, h);
    ctx.fillStyle = '#9C5312';
    ctx.beginPath();
    ctx.arc(cx, cy - (showHint ? 10 : 0), baseSize * 0.27, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#C26D1F';
    ctx.beginPath();
    ctx.arc(cx - 4, cy - (showHint ? 15 : 4), baseSize * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2E1B11';
    [
      [-0.09, -0.09, 0.04],
      [0.08, -0.06, 0.036],
      [-0.02, 0.05, 0.042],
      [0.11, 0.07, 0.03],
    ].forEach(([ox, oy, rr]) => {
      ctx.beginPath();
      ctx.arc(
        cx + ox * baseSize,
        cy + oy * baseSize - (showHint ? 10 : 2),
        rr * baseSize,
        0,
        Math.PI * 2
      );
      ctx.fill();
    });
    if (showHint) {
      ctx.fillStyle = theme === 'luxury' ? '#E6D6C5' : '#6B5B53';
      ctx.font = '600 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Upload foto produk asli Anda', cx, y + h - 24);
    }
  }
  ctx.restore();
}

function getGridRowsForItems(count: number, ratio: FlyerRatio): number[] {
  if (count <= 1) return [1];
  if (count === 2) return ratio === '9:16' ? [1, 1] : [2];
  if (count === 3) return [1, 2];
  if (count === 4) return [2, 2];
  if (count === 5) return ratio === '9:16' ? [1, 2, 2] : [2, 3];
  return ratio === '1:1' ? [3, 3] : [2, 2, 2];
}

function makeItemId(): string {
  return `fi_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function AiFlyerView({
  categories,
  products,
  initialData,
  storeName,
  contactLine,
}: AiFlyerViewProps) {
  const { showToast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mountedSeedRef = useRef(false);

  const [flyerMode, setFlyerMode] = useState<'free' | 'ai'>('free');
  const [flyerItems, setFlyerItems] = useState<FlyerItem[]>([
    {
      id: 'initial-1',
      name: 'Soft Cookies Choco Chunk',
      category: categories[0] || 'Cookies',
      priceText: 'Rp 15.000 / pcs',
      photoPreviewUrl: null,
      imgEl: null,
      refBase64: null,
      refMime: null,
    },
  ]);
  const [activeItemId, setActiveItemId] = useState<string>('initial-1');
  const [catalogPickerId, setCatalogPickerId] = useState<string>('');

  const [promo, setPromo] = useState('FRESH FROM OVEN');
  const [orderInfo, setOrderInfo] = useState('Ready Stock & Open PO · Bisa QRIS');
  const [contact, setContact] = useState(contactLine || '@buyanoor');
  const [sellingPoints, setSellingPoints] = useState('');
  const [ratio, setRatio] = useState<FlyerRatio>('4:5');
  const [theme, setTheme] = useState<FlyerTheme>('caramel');
  const [platform, setPlatform] = useState<SocialPlatform>('instagram');
  const [tone, setTone] = useState<CopyTone>('hangat');

  const [autoDesigning, setAutoDesigning] = useState(false);
  const [generatingFlyer, setGeneratingFlyer] = useState(false);
  const [aiFlyerUrl, setAiFlyerUrl] = useState<string | null>(null);
  const [aiFlyerError, setAiFlyerError] = useState<string | null>(null);

  const [generating, setGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiGeneratedContent | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const activeItem = useMemo(
    () => flyerItems.find((i) => i.id === activeItemId) || flyerItems[0],
    [flyerItems, activeItemId]
  );

  const categoryOptions = useMemo(() => {
    const base = categories.length > 0 ? categories : ['Cookies', 'Puding', 'Hampers'];
    if (activeItem?.category && !base.includes(activeItem.category)) {
      return [...base, activeItem.category];
    }
    return base;
  }, [categories, activeItem?.category]);

  const updateItemById = (itemId: string, patch: Partial<FlyerItem>) => {
    setFlyerItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, ...patch } : it)));
  };

  const attachImageToItem = (itemId: string, url: string) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      setFlyerItems((prev) =>
        prev.map((it) => (it.id === itemId ? { ...it, imgEl: img } : it))
      );
    };
    img.onerror = () => {
      setFlyerItems((prev) =>
        prev.map((it) => (it.id === itemId ? { ...it, imgEl: null } : it))
      );
    };
    img.src = url;

    if (url.startsWith('data:image/')) {
      const commaIdx = url.indexOf(',');
      const mimeMatch = url.match(/^data:(image\/[a-zA-Z+]+);base64,/);
      if (commaIdx > -1) {
        setFlyerItems((prev) =>
          prev.map((it) =>
            it.id === itemId
              ? {
                  ...it,
                  refBase64: url.slice(commaIdx + 1),
                  refMime: mimeMatch?.[1] || 'image/jpeg',
                }
              : it
          )
        );
      }
      return;
    }

    fetch(url)
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error('Fetch failed'))))
      .then((blob) => {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result);
          const commaIdx = dataUrl.indexOf(',');
          if (commaIdx > -1) {
            setFlyerItems((prev) =>
              prev.map((it) =>
                it.id === itemId
                  ? {
                      ...it,
                      refBase64: dataUrl.slice(commaIdx + 1),
                      refMime: blob.type || 'image/jpeg',
                    }
                  : it
              )
            );
          }
        };
        reader.readAsDataURL(blob);
      })
      .catch(() => {
        setFlyerItems((prev) =>
          prev.map((it) =>
            it.id === itemId ? { ...it, refBase64: null, refMime: null } : it
          )
        );
      });
  };

  useEffect(() => {
    if (initialData) {
      const matched = products.find(
        (p) => p.name.toLowerCase() === initialData.name.toLowerCase()
      );
      const id = 'initial-seed';
      setFlyerItems([
        {
          id,
          sourceProductId: matched?.id,
          name: initialData.name,
          category: initialData.category,
          priceText: `${formatRp(initialData.price)} / pcs`,
          photoPreviewUrl: matched?.imageUrl || null,
          imgEl: null,
          refBase64: null,
          refMime: null,
        },
      ]);
      setActiveItemId(id);
      if (matched?.imageUrl) {
        attachImageToItem(id, matched.imageUrl);
      }
      mountedSeedRef.current = true;
    }
  }, [initialData, products]);

  useEffect(() => {
    if (contactLine) setContact(contactLine);
  }, [contactLine]);

  // Canvas Auto-Flyer renderer (1 to 6 products with auto-grid)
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

    // Header
    ctx.textAlign = 'center';
    ctx.fillStyle = t.accent;
    ctx.font = '700 28px Georgia, serif';
    ctx.fillText(storeName.toUpperCase(), dims.w / 2, 54);

    if (promo.trim()) {
      ctx.font = '700 18px sans-serif';
      const label = promo.trim().toUpperCase();
      const bw = Math.min(dims.w - 100, ctx.measureText(label).width + 48);
      drawRoundedRect(ctx, (dims.w - bw) / 2, 72, bw, 38, 19);
      ctx.fillStyle = t.badgeBg;
      ctx.fill();
      ctx.fillStyle = t.badgeText;
      ctx.fillText(label, dims.w / 2, 97);
    }

    const itemsToDraw = flyerItems.slice(0, MAX_FLYER_ITEMS);

    if (itemsToDraw.length <= 1) {
      const single = itemsToDraw[0] ?? {
        name: 'Soft Cookies Choco Chunk',
        priceText: 'Rp 15.000 / pcs',
        imgEl: null,
      };
      const photoSize = ratio === '1:1' ? 305 : ratio === '9:16' ? 530 : 400;
      const px = (dims.w - photoSize) / 2;
      const py = 142;

      ctx.save();
      drawRoundedRect(ctx, px - 8, py - 8, photoSize + 16, photoSize + 16, 34);
      ctx.fillStyle = t.card;
      ctx.shadowColor = 'rgba(0,0,0,0.12)';
      ctx.shadowBlur = 22;
      ctx.fill();
      ctx.restore();

      drawCoverImageOrFallback(ctx, single.imgEl, px, py, photoSize, photoSize, 26, theme, true);

      let cursorY = py + photoSize + 58;
      ctx.fillStyle = t.text;
      ctx.font = '700 40px Georgia, serif';
      cursorY = drawWrappedText(
        ctx,
        single.name || 'Produk BuyaNoor',
        dims.w / 2,
        cursorY,
        dims.w - 84,
        48,
        2
      );

      cursorY += 14;
      ctx.font = '700 32px sans-serif';
      const priceLabel = single.priceText || 'Rp 15.000';
      const pw = Math.min(dims.w - 100, ctx.measureText(priceLabel).width + 64);
      drawRoundedRect(ctx, (dims.w - pw) / 2, cursorY, pw, 60, 30);
      ctx.fillStyle = t.accent;
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(priceLabel, dims.w / 2, cursorY + 41);
    } else {
      // Multi-product Auto-Grid Layout (2 to 6 items)
      const marginX = 36;
      const startY = promo.trim() ? 130 : 96;
      const footerY = dims.h - 116;
      const gridH = footerY - startY - 18;
      const gridW = dims.w - marginX * 2;
      const gap = 14;

      const rowLayout = getGridRowsForItems(itemsToDraw.length, ratio);
      const numRows = rowLayout.length;
      const rowH = (gridH - gap * (numRows - 1)) / numRows;

      let itemCursor = 0;
      rowLayout.forEach((colsInRow, rIdx) => {
        const cardW = (gridW - gap * (colsInRow - 1)) / colsInRow;
        const cy = startY + rIdx * (rowH + gap);

        for (let c = 0; c < colsInRow; c++) {
          const item = itemsToDraw[itemCursor++];
          if (!item) break;
          const cx = marginX + c * (cardW + gap);

          // Card background
          ctx.save();
          drawRoundedRect(ctx, cx, cy, cardW, rowH, 20);
          ctx.fillStyle = t.card;
          ctx.shadowColor = 'rgba(0,0,0,0.09)';
          ctx.shadowBlur = 14;
          ctx.fill();
          ctx.restore();

          const pad = 10;
          const isWideHeroRow = colsInRow === 1 && cardW > rowH * 1.45;

          if (isWideHeroRow) {
            // Horizontal split inside wide 1-column spotlight card
            const imgW = Math.min(cardW * 0.44, rowH * 1.15);
            const imgH = rowH - pad * 2;
            drawCoverImageOrFallback(ctx, item.imgEl, cx + pad, cy + pad, imgW, imgH, 14, theme, false);

            const textX = cx + pad + imgW + 18;
            const textW = cardW - pad * 2 - imgW - 24;
            ctx.textAlign = 'left';

            ctx.fillStyle = t.sub;
            ctx.font = '600 13px sans-serif';
            ctx.fillText(item.category.toUpperCase(), textX, cy + 34);

            ctx.fillStyle = t.text;
            ctx.font = `700 ${rowH >= 200 ? 25 : 21}px Georgia, serif`;
            const afterTitleY = drawWrappedText(
              ctx,
              item.name || 'Produk BuyaNoor',
              textX,
              cy + 64,
              textW,
              rowH >= 200 ? 30 : 25,
              2
            );

            ctx.font = '700 19px sans-serif';
            const pText = item.priceText || 'Rp 15.000';
            const pPillW = Math.min(textW, ctx.measureText(pText).width + 32);
            const pPillY = Math.min(cy + rowH - 52, afterTitleY + 12);
            drawRoundedRect(ctx, textX, pPillY, pPillW, 38, 19);
            ctx.fillStyle = t.accent;
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.textAlign = 'center';
            ctx.fillText(pText, textX + pPillW / 2, pPillY + 25);
          } else {
            // Vertical card layout
            const compactCard = colsInRow === 3 || numRows >= 3 || rowH < 210;
            const footerArea = compactCard ? 74 : 88;
            const imgH = Math.max(68, rowH - pad * 2 - footerArea);
            const imgW = cardW - pad * 2;

            drawCoverImageOrFallback(ctx, item.imgEl, cx + pad, cy + pad, imgW, imgH, 14, theme, false);

            ctx.textAlign = 'center';
            const titleFontSize = compactCard ? 16 : 20;
            const lineH = compactCard ? 19 : 23;
            ctx.fillStyle = t.text;
            ctx.font = `700 ${titleFontSize}px Georgia, serif`;
            const titleStartY = cy + pad + imgH + (compactCard ? 22 : 26);
            drawWrappedText(
              ctx,
              item.name || 'Produk',
              cx + cardW / 2,
              titleStartY,
              cardW - 22,
              lineH,
              2
            );

            const priceFontSize = compactCard ? 14 : 17;
            ctx.font = `700 ${priceFontSize}px sans-serif`;
            const pText = item.priceText || 'Rp 15.000';
            const pw = Math.min(cardW - 22, ctx.measureText(pText).width + 24);
            const pillH = compactCard ? 26 : 30;
            const pillY = cy + rowH - pillH - 10;
            drawRoundedRect(ctx, cx + (cardW - pw) / 2, pillY, pw, pillH, pillH / 2);
            ctx.fillStyle = t.accent;
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(pText, cx + cardW / 2, pillY + (compactCard ? 18 : 21));
          }
        }
      });
    }

    // Footer bar
    ctx.textAlign = 'center';
    const footerY = dims.h - 110;
    drawRoundedRect(ctx, 36, footerY, dims.w - 72, 82, 20);
    ctx.fillStyle = t.card;
    ctx.fill();
    ctx.fillStyle = t.sub;
    ctx.font = '600 18px sans-serif';
    ctx.fillText(orderInfo || 'Ready Stock & Open PO', dims.w / 2, footerY + 32);
    ctx.fillStyle = t.text;
    ctx.font = '700 20px sans-serif';
    ctx.fillText(contact || '@buyanoor', dims.w / 2, footerY + 62);
  }, [flyerMode, flyerItems, promo, orderInfo, contact, ratio, theme, storeName]);

  const applyThemeByCategory = (cat: string, itemName: string) => {
    const lowerName = itemName.toLowerCase();
    const lowerCat = cat.toLowerCase();
    if (lowerName.includes('matcha')) setTheme('matcha');
    else if (lowerCat.includes('puding') || lowerCat.includes('pudding')) setTheme('berry');
    else if (lowerCat.includes('hampers') || lowerCat.includes('gift')) setTheme('luxury');
    else setTheme('caramel');
  };

  const handleAddFromCatalog = (prodId: string) => {
    setCatalogPickerId('');
    const prod = products.find((p) => p.id === prodId);
    if (!prod) return;

    if (flyerItems.length >= MAX_FLYER_ITEMS) {
      showToast(`Maksimal ${MAX_FLYER_ITEMS} produk dalam satu flyer.`, 'info');
      return;
    }

    // If only initial unedited placeholder is present without sourceProductId and user hasn't typed custom photo, replace it on first add!
    const isUntouchedStarter =
      flyerItems.length === 1 &&
      !flyerItems[0].sourceProductId &&
      !flyerItems[0].photoPreviewUrl &&
      flyerItems[0].id === 'initial-1' &&
      !mountedSeedRef.current;

    const newId = makeItemId();
    const nextItem: FlyerItem = {
      id: newId,
      sourceProductId: prod.id,
      name: prod.name,
      category: prod.category,
      priceText: `${formatRp(prod.price)} / pcs`,
      photoPreviewUrl: prod.imageUrl || null,
      imgEl: null,
      refBase64: null,
      refMime: null,
    };

    if (isUntouchedStarter) {
      setFlyerItems([nextItem]);
      applyThemeByCategory(prod.category, prod.name);
    } else {
      setFlyerItems((prev) => [...prev, nextItem]);
    }
    setActiveItemId(newId);
    if (prod.imageUrl) {
      attachImageToItem(newId, prod.imageUrl);
    }
    showToast(`"${prod.name}" ditambahkan ke flyer.`);
  };

  const handleAddManualItem = () => {
    if (flyerItems.length >= MAX_FLYER_ITEMS) {
      showToast(`Maksimal ${MAX_FLYER_ITEMS} produk dalam satu flyer.`, 'info');
      return;
    }
    const newId = makeItemId();
    const nextItem: FlyerItem = {
      id: newId,
      name: `Produk Baru ${flyerItems.length + 1}`,
      category: categories[0] || 'Cookies',
      priceText: 'Rp 20.000 / pcs',
      photoPreviewUrl: null,
      imgEl: null,
      refBase64: null,
      refMime: null,
    };
    setFlyerItems((prev) => [...prev, nextItem]);
    setActiveItemId(newId);
  };

  const handleRemoveItem = (itemId: string) => {
    if (flyerItems.length <= 1) return;
    setFlyerItems((prev) => {
      const next = prev.filter((i) => i.id !== itemId);
      if (activeItemId === itemId && next[0]) {
        setActiveItemId(next[0].id);
      }
      return next;
    });
  };

  const handleUploadActivePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeItem) return;
    try {
      const dataUrl = await compressProductImage(file);
      updateItemById(activeItem.id, {
        photoPreviewUrl: dataUrl,
        sourceProductId: undefined,
      });
      attachImageToItem(activeItem.id, dataUrl);
      showToast(`Foto untuk "${activeItem.name}" berhasil dimuat.`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal membaca foto produk.', 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const validItemsPayload = flyerItems
    .filter((i) => i.name.trim().length > 0)
    .slice(0, MAX_FLYER_ITEMS)
    .map((i) => ({
      name: i.name.trim(),
      category: i.category,
      price: i.priceText.trim() || 'Rp 15.000 / pcs',
    }));

  const handleAutoDesign = async () => {
    if (validItemsPayload.length === 0) return;
    setAutoDesigning(true);
    try {
      applyThemeByCategory(validItemsPayload[0].category, validItemsPayload[0].name);

      const res = await fetch('/api/ai/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          products: validItemsPayload,
          productName: validItemsPayload[0].name,
          category: validItemsPayload[0].category,
          price: validItemsPayload[0].price,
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
    if (validItemsPayload.length === 0) return;
    setGeneratingFlyer(true);
    setAiFlyerError(null);
    try {
      const refs = flyerItems
        .filter((i) => i.refBase64 && i.refMime)
        .slice(0, MAX_FLYER_ITEMS)
        .map((i) => ({
          base64: i.refBase64 as string,
          mime: i.refMime as string,
        }));

      const res = await fetch('/api/ai/flyer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          products: validItemsPayload,
          productName: validItemsPayload[0].name,
          category: validItemsPayload[0].category,
          price: validItemsPayload[0].price,
          promo,
          orderInfo,
          contact,
          style: theme,
          ratio,
          referenceImages: refs.length > 0 ? refs : undefined,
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
    const baseName =
      flyerItems.length > 1
        ? `katalog-${flyerItems.length}-produk-buyanoor`
        : flyerItems[0]?.name || 'flyer-buyanoor';
    const slug = baseName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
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
    if (validItemsPayload.length === 0) return;
    setGenerating(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          products: validItemsPayload,
          productName: validItemsPayload[0].name,
          category: validItemsPayload[0].category,
          price: validItemsPayload[0].price,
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
          <p className="text-xs font-medium text-[#9C5312]">
            Editor Visual Multi-Produk (1–{MAX_FLYER_ITEMS}) &amp; Copywriting AI
          </p>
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
              {flyerMode === 'free' ? 'Detail Auto-Flyer Gratis (Canvas Grid)' : 'Detail Poster AI Flyer Penuh'}
            </h3>
            <p className="text-xs text-[#6B5B53] mt-0.5">
              {flyerMode === 'free'
                ? 'Tampilkan 1 hingga 6 produk sekaligus dengan tata letak grid otomatis.'
                : 'Gemini merancang poster promosi utuh untuk 1–6 produk beserta foto referensi.'}
            </p>
          </div>

          {/* Daftar Produk di Flyer (1–6 item) */}
          <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#231A16]">
                Produk di Flyer ({flyerItems.length}/{MAX_FLYER_ITEMS})
              </span>
              <button
                type="button"
                disabled={flyerItems.length >= MAX_FLYER_ITEMS}
                onClick={handleAddManualItem}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#231A16] hover:bg-[#3A2C25] disabled:opacity-40 text-white text-[11px] font-semibold cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus className="w-3 h-3" />
                Tambah Item
              </button>
            </div>

            {products.length > 0 && flyerItems.length < MAX_FLYER_ITEMS && (
              <select
                value={catalogPickerId}
                onChange={(e) => {
                  if (e.target.value) handleAddFromCatalog(e.target.value);
                }}
                className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3 py-2 text-xs outline-none focus:border-[#C26D1F]"
              >
                <option value="">+ Masukkan produk dari katalog ({products.length} tersedia)...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.category} ({formatRp(p.price)})
                  </option>
                ))}
              </select>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {flyerItems.map((it, idx) => {
                const isSelected = it.id === activeItem?.id;
                return (
                  <div
                    key={it.id}
                    className={`flex items-center gap-2 p-2 rounded-xl border transition-colors ${
                      isSelected
                        ? 'bg-white border-[#C26D1F] shadow-xs'
                        : 'bg-white/70 border-[#EAE0D2] hover:bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveItemId(it.id)}
                      className="flex items-center gap-2 flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="w-8 h-8 rounded-lg bg-[#F7F1E7] border border-[#EAE0D2] overflow-hidden shrink-0 flex items-center justify-center text-[11px] font-bold text-[#9C5312]">
                        {it.photoPreviewUrl ? (
                          <img
                            src={it.photoPreviewUrl}
                            alt={it.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          idx + 1
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#231A16] truncate">
                          {it.name || `Item ${idx + 1}`}
                        </p>
                        <p className="text-[10px] text-[#6B5B53] truncate">{it.priceText}</p>
                      </div>
                    </button>
                    {flyerItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(it.id)}
                        className="p-1 text-[#8E7D74] hover:text-[#BE123C] cursor-pointer shrink-0"
                        aria-label={`Hapus ${it.name}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Editor Item Terpilih */}
          {activeItem && (
            <div className="border border-[#EAE0D2] rounded-xl p-3.5 space-y-3 bg-white">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#9C5312]">
                  Edit Item #{flyerItems.findIndex((i) => i.id === activeItem.id) + 1}
                </p>
                {flyerItems.length > 1 && (
                  <span className="text-[11px] text-[#6B5B53]">Klik kartu di atas untuk ganti item</span>
                )}
              </div>

              <div className="border border-dashed border-[#D8CBB8] bg-[#FDFBF7] rounded-xl p-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadActivePhoto}
                  className="hidden"
                />
                {activeItem.photoPreviewUrl ? (
                  <div className="flex items-center gap-3">
                    <img
                      src={activeItem.photoPreviewUrl}
                      alt={activeItem.name}
                      className="w-12 h-12 rounded-lg object-cover border border-[#EAE0D2] shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-[#231A16] truncate">
                        Foto item aktif
                      </p>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-[11px] font-semibold text-[#9C5312] hover:underline cursor-pointer"
                      >
                        Ganti foto produk
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateItemById(activeItem.id, {
                          photoPreviewUrl: null,
                          imgEl: null,
                          refBase64: null,
                          refMime: null,
                        })
                      }
                      className="p-1.5 rounded-lg text-[#BE123C] hover:bg-rose-50 cursor-pointer"
                      aria-label="Hapus foto item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-2 flex items-center justify-center gap-2 text-xs font-semibold text-[#9C5312] cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    Unggah Foto untuk Item Ini
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6B5B53] mb-1">Nama Produk</label>
                <input
                  value={activeItem.name}
                  onChange={(e) => updateItemById(activeItem.id, { name: e.target.value })}
                  className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6B5B53] mb-1">Kategori</label>
                  <select
                    value={activeItem.category}
                    onChange={(e) =>
                      updateItemById(activeItem.id, { category: e.target.value as ProductCategory })
                    }
                    className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3 py-2 text-sm outline-none focus:border-[#C26D1F]"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6B5B53] mb-1">Harga Tampil</label>
                  <input
                    value={activeItem.priceText}
                    onChange={(e) => updateItemById(activeItem.id, { priceText: e.target.value })}
                    className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm font-semibold text-[#9C5312] outline-none focus:border-[#C26D1F]"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#6B5B53] mb-1">Headline Promo</label>
                <input
                  value={promo}
                  onChange={(e) => setPromo(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B5B53] mb-1">Platform Target</label>
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
                  className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3 py-2 text-sm outline-none focus:border-[#C26D1F]"
                >
                  <option value="instagram">Instagram</option>
                  <option value="tiktok">TikTok</option>
                  <option value="youtube">YouTube Shorts</option>
                  <option value="whatsapp">WhatsApp</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Gaya Bahasa AI</label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as CopyTone)}
                className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3 py-2 text-sm outline-none focus:border-[#C26D1F]"
              >
                <option value="hangat">Hangat &amp; Homemade</option>
                <option value="santai">Santai &amp; Ramah</option>
                <option value="fomo">Enerjik &amp; Kuota Terbatas</option>
                <option value="elegan">Elegan (Hampers / Kado)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">
                Keunggulan / Promo Tambahan (Opsional)
              </label>
              <input
                value={sellingPoints}
                onChange={(e) => setSellingPoints(e.target.value)}
                placeholder="Contoh: paket hemat, butter asli, tanpa pengawet"
                className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Info Pemesanan</label>
              <input
                value={orderInfo}
                onChange={(e) => setOrderInfo(e.target.value)}
                className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Kontak / Akun</label>
              <input
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]"
              />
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
                disabled={autoDesigning || validItemsPayload.length === 0}
                onClick={handleAutoDesign}
                className="w-full py-3 px-4 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {autoDesigning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                {autoDesigning ? 'Merancang Flyer...' : 'Rancang Flyer Otomatis (Gratis)'}
              </button>
            ) : (
              <button
                type="button"
                disabled={generatingFlyer || validItemsPayload.length === 0}
                onClick={handleGenerateAiFlyer}
                className="w-full py-3 px-4 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {generatingFlyer ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
                {generatingFlyer
                  ? 'Membuat Poster AI...'
                  : `Generate Flyer AI (${validItemsPayload.length} Produk)`}
              </button>
            )}

            <button
              type="button"
              disabled={generating || validItemsPayload.length === 0}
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
                {flyerMode === 'free'
                  ? `Live Preview Auto-Flyer (${flyerItems.length} Produk)`
                  : `Hasil Poster AI (${validItemsPayload.length} Produk)`}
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
                <canvas ref={canvasRef} className="w-full h-auto max-w-[360px] rounded-xl shadow-md bg-white" />
              </div>
            ) : (
              <div className="bg-[#F7F1E7] rounded-2xl p-4 min-h-[340px] flex flex-col items-center justify-center gap-3">
                {generatingFlyer ? (
                  <div className="text-center space-y-3 py-10">
                    <Loader2 className="w-8 h-8 text-[#C26D1F] animate-spin mx-auto" />
                    <p className="text-sm font-medium text-[#231A16]">
                      Sedang merancang poster promosi dengan AI...
                    </p>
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
                    alt="Poster promosi AI BuyaNoor"
                    className="w-full h-auto max-w-[380px] rounded-xl shadow-md bg-white"
                  />
                ) : (
                  <div className="text-center space-y-2 py-10 px-4 max-w-sm">
                    <ImageIcon className="w-10 h-10 text-[#C26D1F]/70 mx-auto" />
                    <p className="text-sm font-semibold text-[#231A16]">Siap membuat poster promosi utuh</p>
                    <p className="text-xs text-[#6B5B53] leading-relaxed">
                      Pilih 1 hingga 6 produk di panel kiri lalu klik <strong>Generate Flyer AI</strong> untuk menghasilkan desain poster lengkap.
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
