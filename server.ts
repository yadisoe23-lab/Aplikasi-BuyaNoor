import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '12mb' }));

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada panel Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface FlyerProductInput {
  name?: string;
  category?: string;
  price?: string;
}

interface ContentRequestBody {
  productName?: string;
  category?: string;
  price?: string;
  products?: FlyerProductInput[];
  promo?: string;
  orderInfo?: string;
  contact?: string;
  platform?: 'tiktok' | 'instagram' | 'youtube' | 'whatsapp';
  tone?: 'santai' | 'fomo' | 'elegan' | 'hangat';
  sellingPoints?: string;
}

function normalizeProductList(
  rawList: FlyerProductInput[] | undefined,
  fallback: { name?: string; category?: string; price?: string }
): Array<{ name: string; category: string; price: string }> {
  const cleaned = Array.isArray(rawList)
    ? rawList
        .map((item) => ({
          name: String(item?.name ?? '').trim().slice(0, 120),
          category: String(item?.category ?? 'Cookies').trim().slice(0, 40) || 'Cookies',
          price: String(item?.price ?? 'Rp 15.000 / pcs').trim().slice(0, 60) || 'Rp 15.000 / pcs',
        }))
        .filter((item) => item.name.length > 0)
        .slice(0, 6)
    : [];

  if (cleaned.length > 0) return cleaned;

  const fallbackName = String(fallback.name ?? '').trim().slice(0, 120);
  if (!fallbackName) return [];
  return [
    {
      name: fallbackName,
      category: String(fallback.category ?? 'Cookies').trim().slice(0, 40) || 'Cookies',
      price: String(fallback.price ?? 'Rp 15.000 / pcs').trim().slice(0, 60) || 'Rp 15.000 / pcs',
    },
  ];
}

app.post('/api/ai/content', async (req, res) => {
  try {
    const body = (req.body ?? {}) as ContentRequestBody;
    const items = normalizeProductList(body.products, {
      name: body.productName,
      category: body.category,
      price: body.price,
    });
    if (items.length === 0) {
      return res.status(400).json({ error: 'Minimal satu nama produk wajib diisi.' });
    }

    const promo = String(body.promo ?? 'Fresh from Oven').trim().slice(0, 80);
    const orderInfo = String(body.orderInfo ?? 'Ready Stock & Open PO • Bisa QRIS').trim().slice(0, 140);
    const contact = String(body.contact ?? '@buyanoor').trim().slice(0, 120);
    const sellingPoints = String(body.sellingPoints ?? '').trim().slice(0, 300);

    const platformMap: Record<string, string> = {
      tiktok: 'TikTok (video pendek vertikal 9:16, hook cepat 2 detik pertama)',
      instagram: 'Instagram Reels & Story (visual hangat estetik, rasio 4:5 / 9:16)',
      youtube: 'YouTube Shorts (judul/hook ringkas, mudah ditemukan di pencarian)',
      whatsapp: 'WhatsApp Broadcast & Status (akrab, langsung ke inti, ajakan balas pesan)',
    };
    const toneMap: Record<string, string> = {
      santai: 'Santai, ramah, dan dekat seperti rekomendasi teman',
      fomo: 'Enerjik, terbatas (kuota PO/batch harian), mendorong pesan sekarang',
      elegan: 'Hangat, premium, cocok untuk kado & hampers spesial',
      hangat: 'Homemade rumahan yang jujur, menggugah selera, penuh perhatian pada bahan',
    };

    const platformLabel = platformMap[body.platform ?? 'instagram'] ?? platformMap.instagram;
    const toneLabel = toneMap[body.tone ?? 'hangat'] ?? toneMap.hangat;

    const ai = getGeminiClient();

    const productSection =
      items.length === 1
        ? `- Nama Produk: ${items[0].name}\n- Kategori: ${items[0].category}\n- Harga: ${items[0].price}`
        : `- Daftar Produk dalam Paket/Katalog Promo (${items.length} menu):\n${items
            .map((p, idx) => `  ${idx + 1}. ${p.name} (${p.category}) — ${p.price}`)
            .join('\n')}`;

    const prompt = `Buatkan paket konten pemasaran siap pakai dalam Bahasa Indonesia untuk produk bakery UMKM bernama BuyaNoor:
${productSection}
- Promo/Badge: ${promo}
- Info Order: ${orderInfo}
- Kontak/Akun: ${contact}
- Keunggulan Tambahan: ${sellingPoints || 'Dibuat fresh setiap hari dengan bahan pilihan, tekstur lembut dan rasa pas tidak bikin eneg.'}
- Platform Target: ${platformLabel}
- Gaya Bahasa: ${toneLabel}
${items.length > 1 ? '\nCatatan: Karena ini promosi multi-produk, sebutkan semua menu beserta harganya secara rapi di caption agar pembeli mudah memilih, dan buat imagePrompt/videoPrompt bertema flatlay atau showcase beberapa menu sekaligus.' : ''}

Hasilkan output JSON terstruktur yang natural, realistis untuk pembeli Indonesia, tidak berlebihan, dan langsung siap disalin.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction:
        'Anda adalah copywriter dan social media strategist spesialis UMKM kuliner bakery & dessert Indonesia. Tulis Bahasa Indonesia yang luwes, menggugah selera, dan siap posting. Prompt gambar dan video ditulis dalam Bahasa Inggris agar optimal untuk generator visual.',
      input: prompt,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            hook: {
              type: 'string',
              description: 'Kalimat pembuka 1-2 kalimat yang menghentikan scroll.',
            },
            caption: {
              type: 'string',
              description: 'Caption lengkap berisi hook, cerita singkat rasa/tekstur, daftar produk & harga, promo, dan CTA jelas.',
            },
            cta: {
              type: 'string',
              description: 'Satu kalimat ajakan bertindak yang ringkas.',
            },
            seoKeywords: {
              type: 'array',
              items: { type: 'string' },
              description: '6 sampai 8 kata kunci SEO Bahasa Indonesia yang relevan.',
            },
            hashtags: {
              type: 'array',
              items: { type: 'string' },
              description: '8 sampai 12 tagar relevan diawali tanda #.',
            },
            imagePrompt: {
              type: 'string',
              description: 'Prompt fotografi produk bakery komersial dalam Bahasa Inggris.',
            },
            videoPrompt: {
              type: 'string',
              description: 'Storyboard prompt video pendek 8-12 detik dalam Bahasa Inggris dengan timestamp.',
            },
          },
          required: ['hook', 'caption', 'cta', 'seoKeywords', 'hashtags', 'imagePrompt', 'videoPrompt'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({ error: 'Respons AI kosong. Silakan coba kembali.' });
    }

    const parsed = JSON.parse(rawText);
    return res.json({ data: parsed });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal membuat konten AI.';
    console.error('[AI Content Error]', message);
    return res.status(500).json({ error: message });
  }
});

interface FlyerRequestBody {
  productName?: string;
  category?: string;
  price?: string;
  products?: FlyerProductInput[];
  promo?: string;
  orderInfo?: string;
  contact?: string;
  style?: 'caramel' | 'berry' | 'luxury' | 'matcha';
  ratio?: '1:1' | '4:5' | '9:16';
  referenceImageBase64?: string;
  referenceImageMime?: string;
  referenceImages?: Array<{ base64?: string; mime?: string }>;
}

const ALLOWED_RATIOS = new Set(['1:1', '4:5', '9:16']);
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

app.post('/api/ai/flyer', async (req, res) => {
  try {
    const body = (req.body ?? {}) as FlyerRequestBody;
    const items = normalizeProductList(body.products, {
      name: body.productName,
      category: body.category,
      price: body.price,
    });
    if (items.length === 0) {
      return res.status(400).json({ error: 'Minimal satu nama produk wajib diisi untuk membuat flyer AI.' });
    }

    const promo = String(body.promo ?? 'FRESH FROM OVEN').trim().slice(0, 80);
    const orderInfo = String(body.orderInfo ?? 'Ready Stock & Open PO • Bisa QRIS').trim().slice(0, 120);
    const contact = String(body.contact ?? '@buyanoor').trim().slice(0, 100);
    const ratio = ALLOWED_RATIOS.has(body.ratio ?? '') ? (body.ratio as '1:1' | '4:5' | '9:16') : '4:5';

    const stylePalette: Record<string, string> = {
      caramel: 'warm artisan cream and golden caramel amber background, soft sunlit bakery tabletop, espresso brown serif typography, appetizing golden glow',
      berry: 'soft blush cream and berry rose background, delicate patisserie mood, deep wine-rose typography, bright natural daylight',
      luxury: 'dark espresso brown and warm gold luxury patisserie backdrop, moody boutique studio lighting, champagne gold accents, cream editorial typography',
      matcha: 'fresh botanical cream and sage matcha green background, clean daylight cafe aesthetic, deep forest green typography',
    };
    const paletteDesc = stylePalette[body.style ?? 'caramel'] ?? stylePalette.caramel;

    const validRefs: Array<{ base64: string; mime: string }> = [];
    if (Array.isArray(body.referenceImages)) {
      for (const ref of body.referenceImages) {
        if (
          typeof ref?.base64 === 'string' &&
          ref.base64.length > 0 &&
          ref.base64.length <= 2_500_000 &&
          ALLOWED_IMAGE_MIMES.has(ref.mime ?? '')
        ) {
          validRefs.push({ base64: ref.base64, mime: ref.mime as string });
          if (validRefs.length >= 6) break;
        }
      }
    } else if (
      typeof body.referenceImageBase64 === 'string' &&
      body.referenceImageBase64.length > 0 &&
      body.referenceImageBase64.length <= 6_500_000 &&
      ALLOWED_IMAGE_MIMES.has(body.referenceImageMime ?? '')
    ) {
      validRefs.push({
        base64: body.referenceImageBase64,
        mime: body.referenceImageMime as string,
      });
    }

    const hasRefs = validRefs.length > 0;
    const textPrompt =
      items.length === 1
        ? `Design a finished, high-converting commercial bakery promotional flyer poster for an Indonesian artisan dessert brand "BuyaNoor".
Visual style: ${paletteDesc}. Clean modern editorial layout with generous spacing, sharp legible typography, subtle decorative warmth, and a mouth-watering hero photograph of ${items[0].name} (${items[0].category}) in the center${hasRefs ? ' faithfully matching the provided reference product photo' : ''}.
Include ONLY the following exact, crisp, misspelled-free Indonesian text cleanly arranged on the poster:
- Small top brand mark: "BUYANOOR"
- Promo badge: "${promo.toUpperCase()}"
- Main product title (large serif): "${items[0].name}"
- Highlighted price tag: "${items[0].price}"
- Clean footer order bar: "${orderInfo}" and "${contact}"
Ensure every word is spelled accurately, high contrast, properly aligned inside safe margins, no watermarks, no extra random gibberish text, no UI frames.`
        : `Design a finished, high-converting multi-product commercial bakery catalog flyer poster for an Indonesian artisan dessert brand "BuyaNoor".
Visual style: ${paletteDesc}. Clean modern editorial grid layout showcasing all ${items.length} products in balanced, neatly framed cards with appetizing studio food photography${hasRefs ? ' faithfully incorporating and matching the provided reference product photos' : ''}, generous margins, and sharp legible typography.
Include ONLY the following exact, crisp, misspelled-free Indonesian text cleanly arranged on the poster:
- Top brand mark: "BUYANOOR"
- Top promo badge: "${promo.toUpperCase()}"
- Display all ${items.length} product cards in an organized grid, each showing its photo, exact product title, and price tag:
${items.map((p, idx) => `  ${idx + 1}. Title: "${p.name}" (${p.category}) — Price: "${p.price}"`).join('\n')}
- Clean footer order bar at the bottom: "${orderInfo}" and "${contact}"
Ensure every single product name and price is spelled accurately without missing items, high contrast, cleanly aligned inside safe margins, no watermarks, no extra gibberish text, no UI frames.`;

    const ai = getGeminiClient();

    const interaction = await ai.interactions.create({
      model: 'gemini-3.1-flash-lite-image',
      store: false,
      input: hasRefs
        ? [
            ...validRefs.map((ref) => ({
              type: 'image' as const,
              data: ref.base64,
              mime_type: ref.mime,
            })),
            {
              type: 'text' as const,
              text: textPrompt,
            },
          ]
        : textPrompt,
      response_format: {
        type: 'image',
        aspect_ratio: ratio,
      },
    });

    let imageUrl: string | null = null;
    const directImg = interaction.output_image;
    if (directImg?.data) {
      const mimeType = directImg.mime_type || 'image/png';
      imageUrl = `data:${mimeType};base64,${directImg.data}`;
    } else {
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'image' && block.data) {
              const mimeType = block.mime_type || 'image/png';
              imageUrl = `data:${mimeType};base64,${block.data}`;
              break;
            }
          }
        }
        if (imageUrl) break;
      }
    }

    if (!imageUrl) {
      return res.status(502).json({
        error: 'Model tidak mengembalikan gambar flyer. Silakan coba kembali atau gunakan Mode Gratis.',
      });
    }

    return res.json({ imageUrl });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal membuat flyer AI.';
    console.error('[AI Flyer Error]', message);
    const lower = message.toLowerCase();
    const status =
      lower.includes('api key') || lower.includes('billing') || lower.includes('quota') || lower.includes('403') || lower.includes('429')
        ? 402
        : 500;
    return res.status(status).json({ error: message });
  }
});

interface SheetsSyncItemInput {
  productId?: string;
  price?: number;
  qty?: number;
}

interface SheetsSyncBody {
  webhookUrl?: string;
  target?: 'transaksi' | 'bmhp';
  mode?: 'append' | 'update_profit';
  computeProfitOnServer?: boolean;
  items?: SheetsSyncItemInput[];
  row?: {
    orderNumber?: string;
    date?: string;
    source?: string;
    customerName?: string;
    itemsSummary?: string;
    paymentMethod?: string;
    total?: number;
    estimatedProfit?: number;
    status?: string;
    staffName?: string;
  };
  bmhpRow?: {
    movementId?: string;
    date?: string;
    bmhpName?: string;
    bmhpType?: string;
    reason?: string;
    delta?: number;
    unit?: string;
    stockAfter?: number;
    note?: string;
    staffName?: string;
  };
}

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

function loadFirebaseAppletConfig(): FirebaseAppletConfig | null {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;
    if (parsed.projectId && parsed.firestoreDatabaseId) {
      return {
        projectId: parsed.projectId,
        firestoreDatabaseId: parsed.firestoreDatabaseId,
      };
    }
    return null;
  } catch {
    return null;
  }
}

const fbAppletConfig = loadFirebaseAppletConfig();
const serverHppCache = new Map<string, number>();

async function verifyFirebaseCallerRole(
  authHeader: string | undefined,
  minRole: 'staff' | 'admin_kasir'
): Promise<{ ok: boolean; status?: number }> {
  if (!fbAppletConfig) return { ok: false, status: 500 };
  if (!authHeader || !authHeader.startsWith('Bearer ')) return { ok: false, status: 401 };
  const token = authHeader.slice(7).trim();
  if (!token) return { ok: false, status: 401 };

  const targetPath =
    minRole === 'admin_kasir'
      ? `documents/bmhpItems/role_check_probe`
      : `documents/staffIntegrations/sheets`;

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fbAppletConfig.projectId
    )}/databases/${encodeURIComponent(fbAppletConfig.firestoreDatabaseId)}/${targetPath}`;
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    });
    // 200 (authorized & found) or 404 (authorized by rules, probe doc not created)
    if (resp.ok || resp.status === 404) {
      return { ok: true, status: resp.status };
    }
    const errSnippet = await resp.text().catch(() => '');
    console.warn('[Role Check Denied]', {
      minRole,
      status: resp.status,
      snippet: errSnippet.slice(0, 200),
    });
    return { ok: false, status: resp.status };
  } catch (err) {
    console.warn('[Role Check Error]', {
      minRole,
      message: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, status: 502 };
  }
}

app.post('/api/internal/cost-cache', async (req, res) => {
  const authCheck = await verifyFirebaseCallerRole(req.headers.authorization, 'admin_kasir');
  if (!authCheck.ok) {
    return res.status(authCheck.status === 401 ? 401 : 403).json({ error: 'Akses ditolak. Hanya Admin atau Admin Kasir yang dapat memperbarui cache HPP.' });
  }

  const rawCosts = (req.body as { costs?: Record<string, unknown> } | undefined)?.costs;
  if (!rawCosts || typeof rawCosts !== 'object' || Array.isArray(rawCosts)) {
    return res.status(400).json({ error: 'Format data HPP tidak valid.' });
  }

  const entries = Object.entries(rawCosts).slice(0, 500);
  const nextCache = new Map<string, number>();
  for (const [productId, val] of entries) {
    const cleanId = String(productId).trim();
    const num = Number(val);
    if (cleanId && /^[a-zA-Z0-9_-]{1,128}$/.test(cleanId) && Number.isFinite(num) && num >= 0 && num <= 100_000_000) {
      nextCache.set(cleanId, Math.round(num));
    }
  }

  serverHppCache.clear();
  nextCache.forEach((v, k) => serverHppCache.set(k, v));

  return res.json({ ok: true, cachedCount: serverHppCache.size });
});

function isValidAppsScriptUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'script.google.com' &&
      parsed.pathname.startsWith('/macros/s/') &&
      parsed.pathname.endsWith('/exec')
    );
  } catch {
    return false;
  }
}

app.post('/api/sheets/sync', async (req, res) => {
  try {
    const body = (req.body ?? {}) as SheetsSyncBody;
    const isBmhpTarget = body.target === 'bmhp';
    const authCheck = await verifyFirebaseCallerRole(
      req.headers.authorization,
      isBmhpTarget ? 'admin_kasir' : 'staff'
    );
    if (!authCheck.ok) {
      const statusCode = authCheck.status === 401 ? 401 : authCheck.status === 502 ? 502 : 403;
      return res.status(statusCode).json({
        error:
          statusCode === 401
            ? 'Sesi login tidak ditemukan atau sudah habis. Silakan keluar lalu login kembali.'
            : statusCode === 502
              ? 'Verifikasi akses ke database gagal sementara. Silakan coba beberapa saat lagi.'
              : isBmhpTarget
                ? 'Akses ditolak untuk mengirim Riwayat BMHP (kode 403). Pastikan akun Anda aktif sebagai Admin atau Admin Kasir, lalu coba login ulang.'
                : 'Sesi staf tidak valid untuk sinkronisasi Google Sheets (kode 403).',
      });
    }

    const webhookUrl = String(body.webhookUrl ?? '').trim();
    if (!webhookUrl || !isValidAppsScriptUrl(webhookUrl)) {
      return res.status(400).json({
        error: 'URL Webhook harus berupa tautan Web App Google Apps Script resmi (https://script.google.com/macros/s/.../exec).',
      });
    }

    let profitComputedOnServer = false;
    let payload: Record<string, unknown>;

    if (isBmhpTarget) {
      const b = body.bmhpRow ?? {};
      payload = {
        target: 'bmhp',
        movementId: String(b.movementId ?? '').slice(0, 80),
        date: String(b.date ?? new Date().toLocaleString('id-ID')).slice(0, 60),
        bmhpName: String(b.bmhpName ?? '').slice(0, 120),
        bmhpType: String(b.bmhpType ?? 'Bahan Baku').slice(0, 30),
        reason: String(b.reason ?? 'koreksi').slice(0, 30),
        delta: Number.isFinite(Number(b.delta)) ? Number(b.delta) : 0,
        unit: String(b.unit ?? 'pcs').slice(0, 24),
        stockAfter:
          b.stockAfter !== undefined && Number.isFinite(Number(b.stockAfter))
            ? Number(b.stockAfter)
            : '',
        note: String(b.note ?? '').slice(0, 240),
        staffName: String(b.staffName ?? '').slice(0, 100),
      };
    } else {
      const r = body.row ?? {};
      let resolvedProfit = Number.isFinite(Number(r.estimatedProfit)) ? Number(r.estimatedProfit) : 0;

      if (body.computeProfitOnServer && Array.isArray(body.items) && serverHppCache.size > 0) {
        let sumProfit = 0;
        for (const it of body.items.slice(0, 40)) {
          const pid = String(it?.productId ?? '').trim();
          const price = Number(it?.price);
          const qty = Number(it?.qty);
          if (!Number.isFinite(price) || !Number.isFinite(qty) || qty <= 0) continue;
          const hpp = pid && serverHppCache.has(pid) ? (serverHppCache.get(pid) ?? 0) : Math.round(price * 0.6);
          sumProfit += (price - hpp) * qty;
        }
        resolvedProfit = Math.round(sumProfit);
        profitComputedOnServer = true;
      }

      payload = {
        target: 'transaksi',
        mode: body.mode === 'update_profit' ? 'update_profit' : 'append',
        orderNumber: String(r.orderNumber ?? '').slice(0, 60),
        date: String(r.date ?? new Date().toLocaleString('id-ID')).slice(0, 60),
        source: String(r.source ?? 'POS').slice(0, 30),
        customerName: String(r.customerName ?? 'Pelanggan Umum').slice(0, 120),
        itemsSummary: String(r.itemsSummary ?? '').slice(0, 500),
        paymentMethod: String(r.paymentMethod ?? 'QRIS').slice(0, 30),
        total: Number.isFinite(Number(r.total)) ? Number(r.total) : 0,
        estimatedProfit: resolvedProfit,
        status: String(r.status ?? 'LUNAS').slice(0, 30),
        staffName: String(r.staffName ?? '').slice(0, 100),
      };
    }

    const upstream = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
    });

    const contentType = upstream.headers.get('content-type') || '';
    const text = await upstream.text();
    if (!upstream.ok) {
      return res.status(502).json({
        error: `Google Sheets menolak permintaan (HTTP ${upstream.status}). Pastikan akses Web App diatur ke "Anyone".`,
      });
    }
    if (contentType.includes('text/html') && text.toLowerCase().includes('accounts.google.com')) {
      return res.status(403).json({
        error: 'Akses Web App masih terkunci. Di Google Apps Script, deploy ulang dengan "Who has access: Anyone".',
      });
    }
    if (contentType.includes('text/html') && !text.trim().startsWith('{')) {
      return res.status(502).json({
        error: 'Google Apps Script mengembalikan halaman error HTML (bukan JSON). Periksa kode Kode.gs dan pastikan sudah Deploy versi baru.',
      });
    }

    let upstreamJson: { ok?: boolean; updated?: boolean; sheet?: string; error?: string } | null = null;
    try {
      upstreamJson = JSON.parse(text) as { ok?: boolean; updated?: boolean; sheet?: string; error?: string };
    } catch {
      upstreamJson = null;
    }

    if (upstreamJson && upstreamJson.ok === false) {
      return res.status(502).json({
        error: upstreamJson.error || 'Google Apps Script menolak permintaan pengiriman data.',
      });
    }

    return res.json({
      ok: true,
      profitComputedOnServer,
      updated: Boolean(upstreamJson?.updated),
      sheet: typeof upstreamJson?.sheet === 'string' ? upstreamJson.sheet : undefined,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Gagal terhubung ke Google Sheets.';
    console.error('[Sheets Sync Error]', msg);
    return res.status(502).json({
      error: 'Koneksi ke Google Sheets gagal atau melewati batas waktu. Periksa URL Web App Anda.',
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BuyaNoor server berjalan di http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
