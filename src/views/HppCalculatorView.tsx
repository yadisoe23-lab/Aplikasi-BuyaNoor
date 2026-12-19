import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Play,
  Square,
  RotateCcw,
  Clock,
  PenLine,
  PackagePlus,
  Sparkles,
  Link2,
} from 'lucide-react';
import type {
  BmhpItem,
  HppDraft,
  HppIngredientRow,
  HppProductionRow,
  ProductCategory,
} from '../types';
import { formatRp } from '../lib/format';

interface HppCalculatorViewProps {
  categories: string[];
  bmhpItems: BmhpItem[];
  savedDraft: HppDraft | null;
  onSaveDraft: (draft: Omit<HppDraft, 'id' | 'updatedAt'>) => Promise<void>;
  onSaveBatchToCatalog: (payload: {
    name: string;
    category: ProductCategory;
    yieldQty: number;
    hppUnit: number;
    recommendedPrice: number;
    targetMargin: number;
    deductBmhp: boolean;
    ingredients: HppIngredientRow[];
    packing: HppIngredientRow[];
  }) => Promise<void>;
  onSendToFlyer: (payload: { name: string; category: ProductCategory; price: number }) => void;
}

const DEFAULT_INGREDIENTS: HppIngredientRow[] = [
  { name: 'Tepung Terigu Protein Sedang', qty: '300 gr', qtyAmount: 300, cost: 4500 },
  { name: 'Butter / Margarin Premium', qty: '200 gr', qtyAmount: 200, cost: 28000 },
  { name: 'Gula Aren & Gula Pasir', qty: '180 gr', qtyAmount: 180, cost: 5500 },
  { name: 'Choco Chips / Dark Choco', qty: '200 gr', qtyAmount: 200, cost: 26000 },
  { name: 'Telur Ayam', qty: '2 btr', qtyAmount: 2, cost: 4000 },
];

const DEFAULT_PACKING: HppIngredientRow[] = [
  { name: 'Box Window Cookies', qty: '2 pcs', qtyAmount: 2, cost: 5000 },
  { name: 'Stiker Logo Custom', qty: '20 pcs', qtyAmount: 20, cost: 4000 },
  { name: 'Baking Paper / Alas', qty: '20 lbr', qtyAmount: 20, cost: 2000 },
];

const DEFAULT_PRODUCTION: HppProductionRow[] = [
  { name: 'Pemakaian Gas LPG (Oven)', rateOrCost: 3500 },
  { name: 'Listrik (Mixer & Lampu)', rateOrCost: 2500 },
  { name: 'Tenaga Kerja (Pembuat)', rateOrCost: 15000 },
];

export function HppCalculatorView({
  categories,
  bmhpItems,
  savedDraft,
  onSaveDraft,
  onSaveBatchToCatalog,
  onSendToFlyer,
}: HppCalculatorViewProps) {
  const [prodName, setProdName] = useState('Soft Cookies Choco Chunk');
  const [category, setCategory] = useState<ProductCategory>(categories[0] || 'Cookies');
  const [yieldQty, setYieldQty] = useState(20);
  const [marginPercent, setMarginPercent] = useState(60);
  const [prodMinutes, setProdMinutes] = useState(45);
  const [isTimerMode, setIsTimerMode] = useState(true);
  const [ingredients, setIngredients] = useState<HppIngredientRow[]>(DEFAULT_INGREDIENTS);
  const [packing, setPacking] = useState<HppIngredientRow[]>(DEFAULT_PACKING);
  const [production, setProduction] = useState<HppProductionRow[]>(DEFAULT_PRODUCTION);
  const [deductBmhp, setDeductBmhp] = useState(true);
  const [saving, setSaving] = useState(false);

  // Live timer state
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const timerRef = useRef<number | null>(null);
  const hydratedRef = useRef(false);

  const categoryOptions = useMemo(() => {
    const base = categories.length > 0 ? categories : ['Cookies', 'Puding', 'Hampers'];
    if (category && !base.includes(category)) {
      return [...base, category];
    }
    return base;
  }, [categories, category]);

  useEffect(() => {
    if (savedDraft && !hydratedRef.current) {
      hydratedRef.current = true;
      setProdName(savedDraft.name || 'Soft Cookies Choco Chunk');
      setCategory(savedDraft.category || categories[0] || 'Cookies');
      setYieldQty(Math.max(1, savedDraft.yieldQty || 20));
      setMarginPercent(Math.max(0, savedDraft.marginPercent ?? 60));
      setProdMinutes(Math.max(0, savedDraft.prodMinutes ?? 45));
      setIsTimerMode(savedDraft.isTimerMode ?? true);
      if (Array.isArray(savedDraft.ingredients)) setIngredients(savedDraft.ingredients);
      if (Array.isArray(savedDraft.packing)) setPacking(savedDraft.packing);
      if (Array.isArray(savedDraft.production)) setProduction(savedDraft.production);
    }
  }, [savedDraft, categories]);

  useEffect(() => {
    if (!timerRunning) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = null;
      return;
    }
    timerRef.current = window.setInterval(() => {
      setTimerSeconds((prev) => {
        const next = prev + 1;
        setProdMinutes(Math.max(1, Math.ceil(next / 60)));
        return next;
      });
    }, 1000);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [timerRunning]);

  const formatTimer = (secs: number) => {
    const h = String(Math.floor(secs / 3600)).padStart(2, '0');
    const m = String(Math.floor((secs % 3600) / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

  const summary = useMemo(() => {
    const subIng = ingredients.reduce((s, r) => s + (Number(r.cost) || 0), 0);
    const subPack = packing.reduce((s, r) => s + (Number(r.cost) || 0), 0);
    const subProd = production.reduce((s, r) => {
      const rate = Number(r.rateOrCost) || 0;
      return s + (isTimerMode ? (prodMinutes / 60) * rate : rate);
    }, 0);
    const totalBatch = subIng + subPack + subProd;
    const safeYield = Math.max(1, Number(yieldQty) || 1);
    const hppUnit = totalBatch / safeYield;
    const rawRec = hppUnit * (1 + (Number(marginPercent) || 0) / 100);
    const recommendedPrice = Math.ceil(rawRec / 500) * 500;
    const profitUnit = recommendedPrice - hppUnit;
    const totalBatchProfit = profitUnit * safeYield;
    return {
      subIng,
      subPack,
      subProd,
      totalBatch,
      hppUnit,
      recommendedPrice,
      profitUnit,
      totalBatchProfit,
    };
  }, [ingredients, packing, production, isTimerMode, prodMinutes, yieldQty, marginPercent]);

  const bahanOptions = bmhpItems.filter((b) => b.type === 'bahan');
  const kemasanOptions = bmhpItems.filter((b) => b.type === 'kemasan');
  const linkedCount = [...ingredients, ...packing].filter((r) => Boolean(r.bmhpId)).length;

  const updateRow = (
    target: 'ingredients' | 'packing',
    idx: number,
    patch: Partial<HppIngredientRow>
  ) => {
    const setter = target === 'ingredients' ? setIngredients : setPacking;
    setter((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const pickBmhpForRow = (
    target: 'ingredients' | 'packing',
    bmhpId: string
  ) => {
    const found = bmhpItems.find((b) => b.id === bmhpId);
    if (!found) return;
    const defaultQty = found.unit === 'gr' || found.unit === 'ml' ? 100 : 1;
    const cost = Math.round(defaultQty * found.unitCost);
    const newRow: HppIngredientRow = {
      name: found.name,
      qty: `${defaultQty} ${found.unit}`,
      qtyAmount: defaultQty,
      cost,
      bmhpId: found.id,
    };
    if (target === 'ingredients') {
      setIngredients((prev) => [...prev, newRow]);
    } else {
      setPacking((prev) => [...prev, newRow]);
    }
  };

  const handleQtyAmountChange = (
    target: 'ingredients' | 'packing',
    idx: number,
    rawVal: string
  ) => {
    const list = target === 'ingredients' ? ingredients : packing;
    const row = list[idx];
    const amt = Math.max(0, Number(rawVal) || 0);
    const bmhp = row?.bmhpId ? bmhpItems.find((b) => b.id === row.bmhpId) : null;
    if (bmhp) {
      updateRow(target, idx, {
        qtyAmount: amt,
        qty: `${amt} ${bmhp.unit}`,
        cost: Math.round(amt * bmhp.unitCost),
      });
    } else {
      updateRow(target, idx, { qtyAmount: amt, qty: rawVal });
    }
  };

  const handleSaveDraftClick = async () => {
    setSaving(true);
    try {
      await onSaveDraft({
        name: prodName.trim() || 'Produk Baru',
        category,
        yieldQty: Math.max(1, Number(yieldQty) || 1),
        marginPercent: Math.max(0, Number(marginPercent) || 0),
        prodMinutes: Math.max(0, Number(prodMinutes) || 0),
        isTimerMode,
        ingredients,
        packing,
        production,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBatch = async () => {
    setSaving(true);
    try {
      await onSaveDraft({
        name: prodName.trim() || 'Produk Baru',
        category,
        yieldQty: Math.max(1, Number(yieldQty) || 1),
        marginPercent: Math.max(0, Number(marginPercent) || 0),
        prodMinutes: Math.max(0, Number(prodMinutes) || 0),
        isTimerMode,
        ingredients,
        packing,
        production,
      });
      await onSaveBatchToCatalog({
        name: prodName.trim() || 'Produk Baru',
        category,
        yieldQty: Math.max(1, Number(yieldQty) || 1),
        hppUnit: Math.round(summary.hppUnit),
        recommendedPrice: summary.recommendedPrice,
        targetMargin: Math.max(0, Number(marginPercent) || 0),
        deductBmhp,
        ingredients,
        packing,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section id="section-hpp" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#9C5312]">Perhitungan Modal &amp; Harga Jual</p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#231A16] tracking-tight mt-0.5">
            Kalkulator HPP
          </h2>
        </div>
        <button
          type="button"
          onClick={handleSaveDraftClick}
          disabled={saving}
          className="px-4 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] transition-colors cursor-pointer self-start sm:self-auto"
        >
          {saving ? 'Menyimpan...' : 'Simpan Draf Resep'}
        </button>
      </div>

      {/* Form Identitas Produk (Perbaikan bug #prod-name yang hilang sebelumnya) */}
      <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div className="sm:col-span-2 lg:col-span-1">
            <label htmlFor="prod-name" className="block text-xs font-semibold text-[#4A3D36] mb-1.5">
              Nama Produk
            </label>
            <input
              id="prod-name"
              type="text"
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              placeholder="Contoh: Soft Cookies Choco Chunk"
              className="w-full rounded-xl border border-[#E2D6C5] bg-[#FDFBF7] px-3.5 py-2.5 text-sm font-medium text-[#231A16] outline-none focus:ring-2 focus:ring-[#C26D1F]/30 focus:border-[#C26D1F]"
            />
          </div>

          <div>
            <label htmlFor="prod-category" className="block text-xs font-semibold text-[#4A3D36] mb-1.5">
              Kategori
            </label>
            <select
              id="prod-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ProductCategory)}
              className="w-full rounded-xl border border-[#E2D6C5] bg-[#FDFBF7] px-3.5 py-2.5 text-sm text-[#231A16] outline-none focus:ring-2 focus:ring-[#C26D1F]/30 focus:border-[#C26D1F]"
            >
              {categoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="prod-yield" className="block text-xs font-semibold text-[#4A3D36] mb-1.5">
              Hasil per Batch (pcs)
            </label>
            <input
              id="prod-yield"
              type="number"
              min={1}
              value={yieldQty}
              onChange={(e) => setYieldQty(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-xl border border-[#E2D6C5] bg-[#FDFBF7] px-3.5 py-2.5 text-sm font-semibold tabular-nums text-[#231A16] outline-none focus:ring-2 focus:ring-[#C26D1F]/30 focus:border-[#C26D1F]"
            />
          </div>

          <div>
            <label htmlFor="margin-percent" className="block text-xs font-semibold text-[#4A3D36] mb-1.5">
              Target Margin (%)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="margin-percent"
                type="number"
                min={0}
                max={500}
                value={marginPercent}
                onChange={(e) => setMarginPercent(Math.max(0, Number(e.target.value) || 0))}
                className="w-20 rounded-xl border border-[#E2D6C5] bg-[#FDFBF7] px-3 py-2.5 text-sm font-bold tabular-nums text-[#9C5312] outline-none focus:ring-2 focus:ring-[#C26D1F]/30 focus:border-[#C26D1F]"
              />
              <div className="flex items-center gap-1">
                {[40, 60, 100].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setMarginPercent(val)}
                    className={`px-2 py-1.5 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                      marginPercent === val
                        ? 'bg-[#231A16] text-white'
                        : 'bg-[#F7F1E7] text-[#6B5B53] hover:text-[#231A16]'
                    }`}
                  >
                    {val}%
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-5">
          {/* 1. Bahan Baku */}
          <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold text-sm text-[#231A16]">
                  1. Bahan Baku Pra-Produksi
                </h3>
                <p className="text-xs text-[#6B5B53] tabular-nums">
                  Subtotal: <span className="font-semibold text-[#9C5312]">{formatRp(summary.subIng)}</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {bahanOptions.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        pickBmhpForRow('ingredients', e.target.value);
                        e.target.value = '';
                      }
                    }}
                    className="rounded-lg border border-[#E2D6C5] bg-[#FDFBF7] px-2.5 py-1.5 text-xs font-medium text-[#231A16] outline-none"
                  >
                    <option value="">+ Tarik dari BMHP...</option>
                    {bahanOptions.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({formatRp(b.unitCost)}/{b.unit})
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setIngredients((prev) => [...prev, { name: 'Bahan Baru', qty: '100 gr', cost: 0 }])
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#C26D1F] hover:bg-[#9C5312] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Baris
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[480px]">
                <thead className="text-xs text-[#6B5B53] border-b border-[#EAE0D2]">
                  <tr>
                    <th className="pb-2 font-medium">Nama Bahan</th>
                    <th className="pb-2 font-medium w-32">Takaran</th>
                    <th className="pb-2 font-medium w-36 text-right">Biaya (Rp)</th>
                    <th className="pb-2 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3ECE1]">
                  {ingredients.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-5 text-center text-xs text-[#6B5B53]">
                        Belum ada item bahan baku.
                      </td>
                    </tr>
                  ) : (
                    ingredients.map((row, idx) => (
                      <tr key={`ing-${idx}`}>
                        <td className="py-2 pr-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={row.name}
                              onChange={(e) => updateRow('ingredients', idx, { name: e.target.value })}
                              className="w-full rounded-lg border border-[#EAE0D2] px-2.5 py-1.5 text-xs text-[#231A16] outline-none focus:border-[#C26D1F]"
                            />
                            {row.bmhpId && (
                              <span title="Terhubung ke stok BMHP" className="text-[#C26D1F] shrink-0">
                                <Link2 className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 pr-2">
                          {row.bmhpId ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                value={row.qtyAmount ?? 0}
                                onChange={(e) => handleQtyAmountChange('ingredients', idx, e.target.value)}
                                className="w-20 rounded-lg border border-[#EAE0D2] px-2 py-1.5 text-xs tabular-nums text-[#231A16] outline-none focus:border-[#C26D1F]"
                              />
                              <span className="text-[11px] text-[#6B5B53]">
                                {bmhpItems.find((b) => b.id === row.bmhpId)?.unit ?? ''}
                              </span>
                            </div>
                          ) : (
                            <input
                              type="text"
                              value={row.qty}
                              onChange={(e) => updateRow('ingredients', idx, { qty: e.target.value })}
                              className="w-full rounded-lg border border-[#EAE0D2] px-2.5 py-1.5 text-xs text-[#231A16] outline-none focus:border-[#C26D1F]"
                            />
                          )}
                        </td>
                        <td className="py-2 pr-2">
                          <input
                            type="number"
                            min={0}
                            value={row.cost}
                            onChange={(e) => updateRow('ingredients', idx, { cost: Number(e.target.value) || 0 })}
                            className="w-full rounded-lg border border-[#EAE0D2] px-2.5 py-1.5 text-xs font-semibold tabular-nums text-right text-[#231A16] outline-none focus:border-[#C26D1F]"
                          />
                        </td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => setIngredients((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1.5 text-[#8E7D74] hover:text-[#B91C1C] cursor-pointer"
                            aria-label="Hapus baris bahan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 2. Kemasan / Packing */}
          <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold text-sm text-[#231A16]">
                  2. Biaya Packing &amp; Kemasan
                </h3>
                <p className="text-xs text-[#6B5B53] tabular-nums">
                  Subtotal: <span className="font-semibold text-[#9C5312]">{formatRp(summary.subPack)}</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {kemasanOptions.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        pickBmhpForRow('packing', e.target.value);
                        e.target.value = '';
                      }
                    }}
                    className="rounded-lg border border-[#E2D6C5] bg-[#FDFBF7] px-2.5 py-1.5 text-xs font-medium text-[#231A16] outline-none"
                  >
                    <option value="">+ Tarik Kemasan BMHP...</option>
                    {kemasanOptions.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({formatRp(b.unitCost)}/{b.unit})
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setPacking((prev) => [...prev, { name: 'Kemasan Baru', qty: '1 pcs', cost: 0 }])
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#231A16] hover:bg-[#3A2C25] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Baris
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[480px]">
                <thead className="text-xs text-[#6B5B53] border-b border-[#EAE0D2]">
                  <tr>
                    <th className="pb-2 font-medium">Item Kemasan</th>
                    <th className="pb-2 font-medium w-32">Jumlah</th>
                    <th className="pb-2 font-medium w-36 text-right">Biaya (Rp)</th>
                    <th className="pb-2 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3ECE1]">
                  {packing.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-5 text-center text-xs text-[#6B5B53]">
                        Belum ada item kemasan.
                      </td>
                    </tr>
                  ) : (
                    packing.map((row, idx) => (
                      <tr key={`pack-${idx}`}>
                        <td className="py-2 pr-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={row.name}
                              onChange={(e) => updateRow('packing', idx, { name: e.target.value })}
                              className="w-full rounded-lg border border-[#EAE0D2] px-2.5 py-1.5 text-xs text-[#231A16] outline-none focus:border-[#C26D1F]"
                            />
                            {row.bmhpId && (
                              <span title="Terhubung ke stok BMHP" className="text-[#C26D1F] shrink-0">
                                <Link2 className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 pr-2">
                          {row.bmhpId ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                value={row.qtyAmount ?? 0}
                                onChange={(e) => handleQtyAmountChange('packing', idx, e.target.value)}
                                className="w-20 rounded-lg border border-[#EAE0D2] px-2 py-1.5 text-xs tabular-nums text-[#231A16] outline-none focus:border-[#C26D1F]"
                              />
                              <span className="text-[11px] text-[#6B5B53]">
                                {bmhpItems.find((b) => b.id === row.bmhpId)?.unit ?? ''}
                              </span>
                            </div>
                          ) : (
                            <input
                              type="text"
                              value={row.qty}
                              onChange={(e) => updateRow('packing', idx, { qty: e.target.value })}
                              className="w-full rounded-lg border border-[#EAE0D2] px-2.5 py-1.5 text-xs text-[#231A16] outline-none focus:border-[#C26D1F]"
                            />
                          )}
                        </td>
                        <td className="py-2 pr-2">
                          <input
                            type="number"
                            min={0}
                            value={row.cost}
                            onChange={(e) => updateRow('packing', idx, { cost: Number(e.target.value) || 0 })}
                            className="w-full rounded-lg border border-[#EAE0D2] px-2.5 py-1.5 text-xs font-semibold tabular-nums text-right text-[#231A16] outline-none focus:border-[#C26D1F]"
                          />
                        </td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => setPacking((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1.5 text-[#8E7D74] hover:text-[#B91C1C] cursor-pointer"
                            aria-label="Hapus baris kemasan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 3. Pengolahan & Timer Produksi */}
          <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold text-sm text-[#231A16]">
                  3. Biaya Pengolahan &amp; Produksi
                </h3>
                <p className="text-xs text-[#6B5B53] tabular-nums">
                  Subtotal: <span className="font-semibold text-[#BE123C]">{formatRp(summary.subProd)}</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsTimerMode((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#EAE0D2] bg-[#FDFBF7] hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer"
                >
                  {isTimerMode ? <Clock className="w-3.5 h-3.5" /> : <PenLine className="w-3.5 h-3.5" />}
                  {isTimerMode ? 'Mode: Timer' : 'Mode: Manual'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setProduction((prev) => [...prev, { name: 'Biaya Produksi Baru', rateOrCost: 5000 }])
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#BE123C] hover:bg-rose-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Baris
                </button>
              </div>
            </div>

            {isTimerMode && (
              <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <label htmlFor="prod-minutes" className="text-xs font-semibold text-[#4A3D36] whitespace-nowrap">
                    Durasi Produksi (menit):
                  </label>
                  <input
                    id="prod-minutes"
                    type="number"
                    min={0}
                    value={prodMinutes}
                    onChange={(e) => setProdMinutes(Math.max(0, Number(e.target.value) || 0))}
                    className="w-20 rounded-lg border border-[#E2D6C5] bg-white px-2.5 py-1.5 text-xs font-bold tabular-nums text-[#BE123C] outline-none"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[#231A16] bg-white border border-[#EAE0D2] rounded-lg px-2.5 py-1.5 tabular-nums">
                    {formatTimer(timerSeconds)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTimerRunning((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#BE123C] hover:bg-rose-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    {timerRunning ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    {timerRunning ? 'Stop' : 'Mulai'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setTimerSeconds(0);
                      setProdMinutes(45);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-medium text-[#6B5B53] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[460px]">
                <thead className="text-xs text-[#6B5B53] border-b border-[#EAE0D2]">
                  <tr>
                    <th className="pb-2 font-medium">Komponen Biaya</th>
                    <th className="pb-2 font-medium w-36 text-right">
                      {isTimerMode ? 'Tarif / Jam (Rp)' : 'Biaya Manual (Rp)'}
                    </th>
                    <th className="pb-2 font-medium w-32 text-right">Biaya Aktual</th>
                    <th className="pb-2 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3ECE1]">
                  {production.map((row, idx) => {
                    const actual = isTimerMode ? (prodMinutes / 60) * row.rateOrCost : row.rateOrCost;
                    return (
                      <tr key={`prod-${idx}`}>
                        <td className="py-2 pr-2">
                          <input
                            type="text"
                            value={row.name}
                            onChange={(e) =>
                              setProduction((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r))
                              )
                            }
                            className="w-full rounded-lg border border-[#EAE0D2] px-2.5 py-1.5 text-xs text-[#231A16] outline-none focus:border-[#BE123C]"
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <input
                            type="number"
                            min={0}
                            value={row.rateOrCost}
                            onChange={(e) =>
                              setProduction((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, rateOrCost: Number(e.target.value) || 0 } : r
                                )
                              )
                            }
                            className="w-full rounded-lg border border-[#EAE0D2] px-2.5 py-1.5 text-xs font-semibold tabular-nums text-right text-[#231A16] outline-none focus:border-[#BE123C]"
                          />
                        </td>
                        <td className="py-2 pr-2 text-right text-xs font-semibold tabular-nums text-[#231A16]">
                          {formatRp(actual)}
                        </td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => setProduction((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1.5 text-[#8E7D74] hover:text-[#B91C1C] cursor-pointer"
                            aria-label="Hapus baris biaya produksi"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-[#6B5B53]">
              Acuan UMKM rumahan: Gas LPG oven ±Rp 3.000–5.000/jam, listrik mixer ±Rp 2.000–4.000/jam, tenaga kerja ±Rp 15.000–25.000/jam.
            </p>
          </div>
        </div>

        {/* Kolom Kanan: Ringkasan HPP & Aksi */}
        <div className="xl:col-span-4 xl:sticky xl:top-20">
          <div className="bg-[#231A16] text-white rounded-2xl p-6 space-y-5">
            <div className="border-b border-white/10 pb-3.5">
              <h3 className="font-display text-lg font-semibold">Ringkasan Biaya &amp; Harga</h3>
              <p className="text-xs text-white/60 mt-0.5 truncate">{prodName || 'Produk Baru'}</p>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-white/75 tabular-nums">
                <span>Bahan Baku</span>
                <span className="text-white font-medium">{formatRp(summary.subIng)}</span>
              </div>
              <div className="flex justify-between text-white/75 tabular-nums">
                <span>Packing &amp; Kemasan</span>
                <span className="text-white font-medium">{formatRp(summary.subPack)}</span>
              </div>
              <div className="flex justify-between text-white/75 tabular-nums">
                <span>Pengolahan ({isTimerMode ? `${prodMinutes} mnt` : 'manual'})</span>
                <span className="text-white font-medium">{formatRp(summary.subProd)}</span>
              </div>
              <div className="flex justify-between pt-3 border-t border-white/10 font-semibold tabular-nums">
                <span>Total Modal 1 Batch</span>
                <span className="text-amber-300">{formatRp(summary.totalBatch)}</span>
              </div>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-xl p-4">
              <p className="text-xs text-white/65">HPP Dasar per pcs ({yieldQty} pcs)</p>
              <p className="text-2xl font-bold tabular-nums mt-1">{formatRp(summary.hppUnit)}</p>
            </div>

            <div className="bg-[#C26D1F] rounded-xl p-4 space-y-1">
              <p className="text-xs text-amber-100 font-medium">Rekomendasi Harga Jual</p>
              <p className="text-3xl font-bold tabular-nums">{formatRp(summary.recommendedPrice)}</p>
              <p className="text-xs text-amber-50/90 tabular-nums">
                Laba {formatRp(summary.profitUnit)} / pcs · Batch {formatRp(summary.totalBatchProfit)}
              </p>
            </div>

            {linkedCount > 0 && (
              <label className="flex items-start gap-2.5 text-xs text-white/80 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={deductBmhp}
                  onChange={(e) => setDeductBmhp(e.target.checked)}
                  className="mt-0.5 accent-amber-400"
                />
                <span>
                  Kurangi stok otomatis untuk {linkedCount} item BMHP yang terhubung saat batch disimpan.
                </span>
              </label>
            )}

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveBatch}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <PackagePlus className="w-4 h-4" />
                Simpan Batch ke Stok &amp; Katalog
              </button>

              <button
                type="button"
                onClick={() =>
                  onSendToFlyer({
                    name: prodName.trim() || 'Produk Baru',
                    category,
                    price: summary.recommendedPrice,
                  })
                }
                className="w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                Kirim ke AI Flyer &amp; Konten
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
