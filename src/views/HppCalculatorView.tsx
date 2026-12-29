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
  BookmarkPlus,
  BookOpen,
  Calculator,
  ChefHat,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  ChevronUp,
  X,
  Loader2,
  Check,
} from 'lucide-react';
import type {
  BmhpItem,
  HppDraft,
  HppIngredientRow,
  HppProductionRow,
  HppRecipe,
  HppRecipeStatus,
  ProductCategory,
} from '../types';
import { formatRp } from '../lib/format';
import { getRecipeStatusLabel } from '../lib/recipeExport';
import { RecipeCollectionPanel } from '../components/RecipeCollectionPanel';

interface HppCalculatorViewProps {
  storeName: string;
  categories: string[];
  bmhpItems: BmhpItem[];
  savedDraft: HppDraft | null;
  recipes: HppRecipe[];
  recipesLoading: boolean;
  onSaveDraft: (draft: Omit<HppDraft, 'id' | 'updatedAt'>) => Promise<void>;
  onSaveRecipe: (
    payload: {
      name: string;
      category: ProductCategory;
      status: HppRecipeStatus;
      yieldQty: number;
      marginPercent: number;
      prodMinutes: number;
      isTimerMode: boolean;
      ingredients: HppIngredientRow[];
      packing: HppIngredientRow[];
      production: HppProductionRow[];
      instructions: string[];
      prepNotes: string;
      subIngredients: number;
      subPacking: number;
      subProduction: number;
      totalBatch: number;
      hppUnit: number;
      recommendedPrice: number;
    },
    existingId?: string
  ) => Promise<string | null>;
  onUpdateRecipeMeta: (
    recipeId: string,
    patch: {
      status: HppRecipeStatus;
      instructions: string[];
      prepNotes: string;
    }
  ) => Promise<void>;
  onDuplicateRecipe: (recipe: HppRecipe) => Promise<void>;
  onDeleteRecipe: (recipeId: string) => Promise<void>;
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
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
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
  storeName,
  categories,
  bmhpItems,
  savedDraft,
  recipes,
  recipesLoading,
  onSaveDraft,
  onSaveRecipe,
  onUpdateRecipeMeta,
  onDuplicateRecipe,
  onDeleteRecipe,
  onSaveBatchToCatalog,
  onSendToFlyer,
  onNotify,
}: HppCalculatorViewProps) {
  const [subTab, setSubTab] = useState<'calculator' | 'collection'>('calculator');
  const [prodName, setProdName] = useState('Soft Cookies Choco Chunk');
  const [category, setCategory] = useState<ProductCategory>(categories[0] || 'Cookies');
  const [yieldQty, setYieldQty] = useState(20);
  const [marginPercent, setMarginPercent] = useState(60);
  const [prodMinutes, setProdMinutes] = useState(45);
  const [isTimerMode, setIsTimerMode] = useState(true);
  const [ingredients, setIngredients] = useState<HppIngredientRow[]>(DEFAULT_INGREDIENTS);
  const [packing, setPacking] = useState<HppIngredientRow[]>(DEFAULT_PACKING);
  const [production, setProduction] = useState<HppProductionRow[]>(DEFAULT_PRODUCTION);
  const [instructions, setInstructions] = useState<string[]>([]);
  const [prepNotes, setPrepNotes] = useState('');
  const [newStepDraft, setNewStepDraft] = useState('');
  const [stepsExpanded, setStepsExpanded] = useState(false);

  const [activeRecipeId, setActiveRecipeId] = useState<string | null>(null);
  const [activeRecipeStatus, setActiveRecipeStatus] = useState<HppRecipeStatus>('rencana');

  const serializeForm = (snapshot: {
    name: string;
    category: string;
    yieldQty: number;
    marginPercent: number;
    prodMinutes: number;
    isTimerMode: boolean;
    ingredients: HppIngredientRow[];
    packing: HppIngredientRow[];
    production: HppProductionRow[];
    instructions: string[];
    prepNotes: string;
  }) => JSON.stringify(snapshot);

  const [cleanSnapshot, setCleanSnapshot] = useState<string>(() =>
    serializeForm({
      name: 'Soft Cookies Choco Chunk',
      category: categories[0] || 'Cookies',
      yieldQty: 20,
      marginPercent: 60,
      prodMinutes: 45,
      isTimerMode: true,
      ingredients: DEFAULT_INGREDIENTS,
      packing: DEFAULT_PACKING,
      production: DEFAULT_PRODUCTION,
      instructions: [],
      prepNotes: '',
    })
  );

  const currentFormSnapshot = useMemo(
    () =>
      serializeForm({
        name: prodName,
        category,
        yieldQty,
        marginPercent,
        prodMinutes,
        isTimerMode,
        ingredients,
        packing,
        production,
        instructions,
        prepNotes,
      }),
    [
      prodName,
      category,
      yieldQty,
      marginPercent,
      prodMinutes,
      isTimerMode,
      ingredients,
      packing,
      production,
      instructions,
      prepNotes,
    ]
  );

  const isDirty = currentFormSnapshot !== cleanSnapshot || newStepDraft.trim().length > 0;

  const [deductBmhp, setDeductBmhp] = useState(true);
  const [saving, setSaving] = useState(false);

  // Modal simpan ke koleksi resep
  const [saveRecipeModalOpen, setSaveRecipeModalOpen] = useState(false);
  const [saveRecipeStatus, setSaveRecipeStatus] = useState<HppRecipeStatus>('rencana');
  const [savingToCollection, setSavingToCollection] = useState(false);

  // Konfirmasi sebelum memanggil resep lain saat ada perubahan belum disimpan
  const [pendingLoadRecipe, setPendingLoadRecipe] = useState<HppRecipe | null>(null);

  // Live timer state
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const timerRef = useRef<number | null>(null);
  const hydratedRef = useRef(false);

  const activeRecipe = useMemo(
    () => (activeRecipeId ? recipes.find((r) => r.id === activeRecipeId) ?? null : null),
    [activeRecipeId, recipes]
  );

  useEffect(() => {
    if (activeRecipeId && !recipesLoading && !recipes.some((r) => r.id === activeRecipeId)) {
      setActiveRecipeId(null);
    }
  }, [activeRecipeId, recipes, recipesLoading]);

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
      const nextName = savedDraft.name || 'Soft Cookies Choco Chunk';
      const nextCategory = savedDraft.category || categories[0] || 'Cookies';
      const nextYieldQty = Math.max(1, savedDraft.yieldQty || 20);
      const nextMarginPercent = Math.max(0, savedDraft.marginPercent ?? 60);
      const nextProdMinutes = Math.max(0, savedDraft.prodMinutes ?? 45);
      const nextIsTimerMode = savedDraft.isTimerMode ?? true;
      const nextIngredients = Array.isArray(savedDraft.ingredients)
        ? savedDraft.ingredients
        : DEFAULT_INGREDIENTS;
      const nextPacking = Array.isArray(savedDraft.packing)
        ? savedDraft.packing
        : DEFAULT_PACKING;
      const nextProduction = Array.isArray(savedDraft.production)
        ? savedDraft.production
        : DEFAULT_PRODUCTION;

      setProdName(nextName);
      setCategory(nextCategory);
      setYieldQty(nextYieldQty);
      setMarginPercent(nextMarginPercent);
      setProdMinutes(nextProdMinutes);
      setIsTimerMode(nextIsTimerMode);
      setIngredients(nextIngredients);
      setPacking(nextPacking);
      setProduction(nextProduction);
      setCleanSnapshot(
        serializeForm({
          name: nextName,
          category: nextCategory,
          yieldQty: nextYieldQty,
          marginPercent: nextMarginPercent,
          prodMinutes: nextProdMinutes,
          isTimerMode: nextIsTimerMode,
          ingredients: nextIngredients,
          packing: nextPacking,
          production: nextProduction,
          instructions: [],
          prepNotes: '',
        })
      );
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
      setCleanSnapshot(currentFormSnapshot);
    } finally {
      setSaving(false);
    }
  };

  const applyRecipeToCalculator = (recipe: HppRecipe) => {
    const nextCategory = recipe.category || categories[0] || 'Cookies';
    const nextYieldQty = Math.max(1, Number(recipe.yieldQty) || 1);
    const nextMarginPercent = Math.max(0, Number(recipe.marginPercent) || 0);
    const nextProdMinutes = Math.max(0, Number(recipe.prodMinutes) || 0);
    const nextIsTimerMode = Boolean(recipe.isTimerMode);
    const nextIngredients = Array.isArray(recipe.ingredients)
      ? recipe.ingredients.map((r) => ({ ...r }))
      : [];
    const nextPacking = Array.isArray(recipe.packing)
      ? recipe.packing.map((r) => ({ ...r }))
      : [];
    const nextProduction = Array.isArray(recipe.production)
      ? recipe.production.map((r) => ({ ...r }))
      : [];
    const nextInstructions = Array.isArray(recipe.instructions) ? [...recipe.instructions] : [];
    const nextPrepNotes = recipe.prepNotes || '';

    setTimerRunning(false);
    setTimerSeconds(0);
    setProdName(recipe.name);
    setCategory(nextCategory);
    setYieldQty(nextYieldQty);
    setMarginPercent(nextMarginPercent);
    setProdMinutes(nextProdMinutes);
    setIsTimerMode(nextIsTimerMode);
    setIngredients(nextIngredients);
    setPacking(nextPacking);
    setProduction(nextProduction);
    setInstructions(nextInstructions);
    setPrepNotes(nextPrepNotes);
    setNewStepDraft('');
    setStepsExpanded(nextInstructions.length > 0 || Boolean(nextPrepNotes.trim()));
    setActiveRecipeId(recipe.id);
    setActiveRecipeStatus(recipe.status);
    setCleanSnapshot(
      serializeForm({
        name: recipe.name,
        category: nextCategory,
        yieldQty: nextYieldQty,
        marginPercent: nextMarginPercent,
        prodMinutes: nextProdMinutes,
        isTimerMode: nextIsTimerMode,
        ingredients: nextIngredients,
        packing: nextPacking,
        production: nextProduction,
        instructions: nextInstructions,
        prepNotes: nextPrepNotes,
      })
    );
    setSubTab('calculator');
    onNotify(`Resep "${recipe.name}" berhasil dipanggil ke kalkulator.`, 'info');
  };

  const requestLoadRecipe = (recipe: HppRecipe) => {
    if (isDirty) {
      setPendingLoadRecipe(recipe);
      return;
    }
    applyRecipeToCalculator(recipe);
  };

  const handleOpenSaveRecipeModal = () => {
    setSaveRecipeStatus(activeRecipe ? activeRecipe.status : activeRecipeStatus);
    setSaveRecipeModalOpen(true);
  };

  const handleConfirmSaveRecipe = async (mode: 'update' | 'new') => {
    const cleanName = prodName.trim();
    if (!cleanName) {
      onNotify('Nama produk wajib diisi sebelum menyimpan ke koleksi resep.', 'error');
      return;
    }
    const pendingStep = newStepDraft.trim();
    const mergedSteps = [
      ...instructions.map((s) => s.trim().slice(0, 500)).filter(Boolean),
      ...(pendingStep ? [pendingStep.slice(0, 500)] : []),
    ].slice(0, 40);

    setSavingToCollection(true);
    try {
      const targetId = mode === 'update' && activeRecipeId ? activeRecipeId : undefined;
      const savedId = await onSaveRecipe(
        {
          name: cleanName.slice(0, 120),
          category,
          status: saveRecipeStatus,
          yieldQty: Math.max(1, Number(yieldQty) || 1),
          marginPercent: Math.max(0, Number(marginPercent) || 0),
          prodMinutes: Math.max(0, Number(prodMinutes) || 0),
          isTimerMode,
          ingredients,
          packing,
          production,
          instructions: mergedSteps,
          prepNotes: prepNotes.trim().slice(0, 1000),
          subIngredients: Math.round(summary.subIng),
          subPacking: Math.round(summary.subPack),
          subProduction: Math.round(summary.subProd),
          totalBatch: Math.round(summary.totalBatch),
          hppUnit: Math.round(summary.hppUnit),
          recommendedPrice: Math.round(summary.recommendedPrice),
        },
        targetId
      );
      if (savedId) {
        setInstructions(mergedSteps);
        setNewStepDraft('');
        setActiveRecipeId(savedId);
        setActiveRecipeStatus(saveRecipeStatus);
        setCleanSnapshot(
          serializeForm({
            name: prodName,
            category,
            yieldQty,
            marginPercent,
            prodMinutes,
            isTimerMode,
            ingredients,
            packing,
            production,
            instructions: mergedSteps,
            prepNotes,
          })
        );
        setSaveRecipeModalOpen(false);
      }
    } finally {
      setSavingToCollection(false);
    }
  };

  const addDraftInstruction = () => {
    const clean = newStepDraft.trim();
    if (!clean) return;
    if (instructions.length >= 40) {
      onNotify('Maksimal 40 langkah cara membuat per resep.', 'error');
      return;
    }
    setInstructions((prev) => [...prev, clean.slice(0, 500)]);
    setNewStepDraft('');
  };

  const moveDraftInstruction = (idx: number, delta: -1 | 1) => {
    setInstructions((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-3">
          <div>
            <p className="text-xs font-medium text-[#9C5312]">Perhitungan Modal &amp; Harga Jual</p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#231A16] tracking-tight mt-0.5">
              Kalkulator HPP
            </h2>
          </div>

          {/* Segmented Tabs: Kalkulator | Koleksi Resep */}
          <div className="inline-flex items-center gap-1 p-1 bg-[#F7F1E7] border border-[#EAE0D2] rounded-xl">
            <button
              type="button"
              onClick={() => setSubTab('calculator')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                subTab === 'calculator'
                  ? 'bg-white text-[#231A16] shadow-xs'
                  : 'text-[#6B5B53] hover:text-[#231A16]'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              Kalkulator
            </button>
            <button
              type="button"
              onClick={() => setSubTab('collection')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                subTab === 'collection'
                  ? 'bg-white text-[#231A16] shadow-xs'
                  : 'text-[#6B5B53] hover:text-[#231A16]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Koleksi Resep ({recipes.length})
            </button>
          </div>
        </div>

        {subTab === 'calculator' && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-end">
            <button
              type="button"
              onClick={handleSaveDraftClick}
              disabled={saving}
              className="px-4 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] transition-colors cursor-pointer whitespace-nowrap"
            >
              {saving ? 'Menyimpan...' : 'Simpan Draf Resep'}
            </button>
            <button
              type="button"
              onClick={handleOpenSaveRecipeModal}
              disabled={savingToCollection}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Simpan ke Koleksi
            </button>
          </div>
        )}
      </div>

      {subTab === 'collection' ? (
        <RecipeCollectionPanel
          storeName={storeName}
          categories={categories}
          recipes={recipes}
          loading={recipesLoading}
          activeRecipeId={activeRecipeId}
          onLoadRecipe={requestLoadRecipe}
          onUpdateRecipeMeta={onUpdateRecipeMeta}
          onDuplicateRecipe={onDuplicateRecipe}
          onDeleteRecipe={async (id) => {
            await onDeleteRecipe(id);
            if (activeRecipeId === id) {
              setActiveRecipeId(null);
            }
          }}
          onGoToCalculator={() => setSubTab('calculator')}
          onNotify={onNotify}
        />
      ) : (
        <div className="space-y-6">
          {/* Pita konteks bila sedang mengedit resep dari Koleksi */}
          {activeRecipe && (
            <div className="bg-amber-50/70 border border-amber-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="min-w-0 text-[#231A16]">
                <span className="text-[#6B5B53]">Sedang mengedit resep tersimpan:</span>{' '}
                <strong className="font-semibold">{activeRecipe.name}</strong>{' '}
                <span className="text-[#6B5B53]">·</span>{' '}
                <span
                  className={`font-semibold ${
                    activeRecipe.status === 'dibuat' ? 'text-emerald-700' : 'text-[#9C5312]'
                  }`}
                >
                  {getRecipeStatusLabel(activeRecipe.status)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveRecipeId(null);
                  setActiveRecipeStatus('rencana');
                  onNotify('Koneksi resep dilepas. Simpan berikutnya akan menjadi resep baru.', 'info');
                }}
                className="px-3 py-1 rounded-lg border border-amber-300 bg-white hover:bg-amber-50 text-[#231A16] font-semibold cursor-pointer whitespace-nowrap"
              >
                Lepas / Resep Baru
              </button>
            </div>
          )}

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

          {/* 4. Cara Membuat & Catatan Dapur (Opsional) */}
          <div className="bg-white border border-[#EAE0D2] rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setStepsExpanded((v) => !v)}
              className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#FDFBF7] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ChefHat className="w-4 h-4 text-[#C26D1F] shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-semibold text-sm text-[#231A16]">
                    4. Cara Membuat &amp; Catatan Dapur (Opsional)
                  </h3>
                  <p className="text-xs text-[#6B5B53] tabular-nums">
                    {instructions.length} langkah
                    {prepNotes.trim() ? ' · Ada catatan dapur' : ''}
                    {' · '}Bisa juga diedit nanti di Koleksi Resep
                  </p>
                </div>
              </div>
              {stepsExpanded ? (
                <ChevronUp className="w-4 h-4 text-[#6B5B53] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#6B5B53] shrink-0" />
              )}
            </button>

            {stepsExpanded && (
              <div className="px-5 pb-5 pt-2 border-t border-[#F3ECE1] space-y-4">
                {instructions.length > 0 && (
                  <div className="space-y-2">
                    {instructions.map((step, idx) => (
                      <div
                        key={`calc-step-${idx}`}
                        className="flex items-start gap-2 bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-2.5"
                      >
                        <span className="text-xs font-bold text-[#9C5312] tabular-nums w-6 pt-2 text-center shrink-0">
                          {idx + 1}.
                        </span>
                        <textarea
                          rows={2}
                          maxLength={500}
                          value={step}
                          onChange={(e) => {
                            const val = e.target.value;
                            setInstructions((prev) =>
                              prev.map((s, i) => (i === idx ? val : s))
                            );
                          }}
                          className="flex-1 rounded-lg border border-[#E2D6C5] bg-white px-2.5 py-1.5 text-xs text-[#231A16] outline-none focus:border-[#C26D1F]"
                        />
                        <div className="flex flex-col gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveDraftInstruction(idx, -1)}
                            className="p-1 rounded border border-[#EAE0D2] bg-white text-[#6B5B53] hover:text-[#231A16] disabled:opacity-35 cursor-pointer"
                            aria-label="Naikkan langkah"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === instructions.length - 1}
                            onClick={() => moveDraftInstruction(idx, 1)}
                            className="p-1 rounded border border-[#EAE0D2] bg-white text-[#6B5B53] hover:text-[#231A16] disabled:opacity-35 cursor-pointer"
                            aria-label="Turunkan langkah"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setInstructions((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 rounded border border-rose-200 bg-white text-[#B91C1C] hover:bg-rose-50 cursor-pointer"
                            aria-label="Hapus langkah"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={newStepDraft}
                    onChange={(e) => setNewStepDraft(e.target.value)}
                    placeholder="Tulis langkah pembuatan, mis. Panaskan oven 175°C lalu panggang adonan 12 menit..."
                    className="flex-1 rounded-xl border border-[#E2D6C5] bg-[#FDFBF7] px-3 py-2 text-xs text-[#231A16] outline-none focus:border-[#C26D1F]"
                  />
                  <button
                    type="button"
                    disabled={!newStepDraft.trim()}
                    onClick={addDraftInstruction}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] disabled:opacity-45 text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Langkah
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="calc-prep-notes" className="block text-xs font-semibold text-[#4A3D36]">
                    Catatan Dapur &amp; Tips
                  </label>
                  <textarea
                    id="calc-prep-notes"
                    rows={2}
                    maxLength={1000}
                    value={prepNotes}
                    onChange={(e) => setPrepNotes(e.target.value)}
                    placeholder="Contoh: Istirahatkan adonan 30 menit di kulkas sebelum dicetak."
                    className="w-full rounded-xl border border-[#E2D6C5] bg-[#FDFBF7] px-3 py-2 text-xs text-[#231A16] outline-none focus:border-[#C26D1F]"
                  />
                </div>
              </div>
            )}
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
                disabled={savingToCollection}
                onClick={handleOpenSaveRecipeModal}
                className="w-full py-2.5 px-4 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <BookmarkPlus className="w-4 h-4" />
                {activeRecipe ? 'Perbarui / Simpan Resep' : 'Simpan ke Koleksi Resep'}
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
        </div>
      )}

      {/* Modal Simpan ke Koleksi Resep */}
      {saveRecipeModalOpen && (
        <div className="fixed inset-0 z-[75] bg-[#231A16]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#EAE0D2] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#231A16]">
                  Simpan ke Koleksi Resep
                </h3>
                <p className="text-xs text-[#6B5B53] mt-0.5">
                  Arsipkan hasil hitung HPP ini agar bisa dipanggil ulang, dilengkapi cara membuat, dan diunduh.
                </p>
              </div>
              <button
                type="button"
                disabled={savingToCollection}
                onClick={() => setSaveRecipeModalOpen(false)}
                className="text-[#6B5B53] hover:text-[#231A16] cursor-pointer"
                aria-label="Tutup modal simpan resep"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-3.5 text-xs space-y-1.5 tabular-nums">
              <div className="flex justify-between gap-2">
                <span className="text-[#6B5B53]">Nama Resep</span>
                <span className="font-semibold text-[#231A16] text-right truncate">
                  {prodName.trim() || '(Belum diisi)'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#6B5B53]">Kategori · Batch</span>
                <span className="font-medium text-[#231A16]">
                  {category} · {yieldQty} pcs
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#6B5B53]">HPP / pcs · Harga Jual</span>
                <span className="font-bold text-[#9C5312]">
                  {formatRp(summary.hppUnit)} · {formatRp(summary.recommendedPrice)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#6B5B53]">Bahan · Langkah Cara Membuat</span>
                <span className="font-medium text-[#231A16]">
                  {ingredients.length} bahan · {instructions.length + (newStepDraft.trim() ? 1 : 0)} langkah
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#4A3D36]">Status Resep</p>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: 'rencana', label: 'Akan Dibuat', desc: 'Ide / rencana uji coba' },
                  { id: 'dibuat', label: 'Sudah Dibuat', desc: 'Sudah teruji / diproduksi' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSaveRecipeStatus(opt.id)}
                    className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      saveRecipeStatus === opt.id
                        ? 'border-[#C26D1F] bg-amber-50/60 text-[#231A16]'
                        : 'border-[#EAE0D2] bg-white text-[#4A3D36] hover:bg-[#FDFBF7]'
                    }`}
                  >
                    <span className="block text-xs font-semibold">{opt.label}</span>
                    <span className="block text-[11px] text-[#6B5B53] mt-0.5">{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={savingToCollection}
                onClick={() => setSaveRecipeModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer"
              >
                Batal
              </button>

              {activeRecipe && (
                <button
                  type="button"
                  disabled={savingToCollection}
                  onClick={() => handleConfirmSaveRecipe('new')}
                  className="px-4 py-2.5 rounded-xl border border-[#231A16] bg-white hover:bg-[#F7F1E7] disabled:opacity-60 text-[#231A16] text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Simpan Sebagai Baru
                </button>
              )}

              <button
                type="button"
                disabled={savingToCollection}
                onClick={() => handleConfirmSaveRecipe(activeRecipe ? 'update' : 'new')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {savingToCollection ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                {activeRecipe ? 'Perbarui Resep Ini' : 'Simpan ke Koleksi'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Timpa Kalkulator saat Panggil Resep Lain */}
      {pendingLoadRecipe && (
        <div className="fixed inset-0 z-[75] bg-[#231A16]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#EAE0D2] rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-xl">
            <div className="space-y-1">
              <h3 className="font-semibold text-base text-[#231A16]">
                Ganti isi kalkulator saat ini?
              </h3>
              <p className="text-xs text-[#6B5B53] leading-relaxed">
                Perubahan yang belum disimpan pada kalkulator akan diganti dengan data resep{' '}
                <strong className="font-semibold text-[#231A16]">
                  &ldquo;{pendingLoadRecipe.name}&rdquo;
                </strong>
                .
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingLoadRecipe(null)}
                className="px-4 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingLoadRecipe;
                  setPendingLoadRecipe(null);
                  applyRecipeToCalculator(target);
                }}
                className="px-4 py-2 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] text-white text-xs font-semibold cursor-pointer"
              >
                Ya, Panggil Resep
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
