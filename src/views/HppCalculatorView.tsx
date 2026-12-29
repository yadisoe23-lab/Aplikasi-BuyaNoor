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
  ArrowUpToLine,
  ArrowDownToLine,
  ChevronDown,
  ChevronUp,
  X,
  Loader2,
  Check,
} from 'lucide-react';
import { moveArrayItem, type MoveDirection } from '../lib/catalogSort';
import {
  DEFAULT_PRODUCTION_STAGES,
  type BmhpItem,
  type HppDraft,
  type HppIngredientRow,
  type HppProductionCostType,
  type HppProductionRow,
  type HppRecipe,
  type HppRecipeStatus,
  type ProductCategory,
} from '../types';
import { formatRp } from '../lib/format';
import {
  computeTotalProductionMinutes,
  formatDurationLabel,
  getRecipeStatusLabel,
  resolveProductionRows,
} from '../lib/recipeExport';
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
  {
    name: 'Listrik (Mixer Adonan)',
    stage: 'Persiapan & Adonan',
    costType: 'hourly',
    minutes: 20,
    rateOrCost: 2500,
  },
  {
    name: 'Pemakaian Gas LPG (Oven)',
    stage: 'Memasak / Memanggang',
    costType: 'hourly',
    minutes: 35,
    rateOrCost: 4500,
  },
  {
    name: 'Tenaga Kerja (Pembuat)',
    stage: 'Tenaga Kerja',
    costType: 'hourly',
    minutes: 55,
    rateOrCost: 15000,
  },
];

const INITIAL_PROD_KEYS = DEFAULT_PRODUCTION.map((_, i) => `init-prod-${i + 1}`);

function normalizeProdRowsForState(
  rows: HppProductionRow[] | undefined,
  legacyIsTimerMode: boolean,
  legacyProdMinutes: number
): HppProductionRow[] {
  return resolveProductionRows(rows, legacyIsTimerMode, legacyProdMinutes).map((r) => ({
    name: r.name,
    rateOrCost: r.rateOrCost,
    stage: r.stage,
    costType: r.costType,
    minutes: r.costType === 'hourly' ? r.minutes : 0,
  }));
}

function ReorderButtons({
  idx,
  total,
  label,
  onMove,
}: {
  idx: number;
  total: number;
  label: string;
  onMove: (dir: MoveDirection) => void;
}) {
  const isFirst = idx <= 0;
  const isLast = idx >= total - 1;
  const btnCls =
    'p-1 rounded-md border border-[#EAE0D2] bg-white text-[#6B5B53] hover:text-[#231A16] hover:bg-[#FDFBF7] disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-colors';

  return (
    <div className="inline-flex items-center gap-0.5 shrink-0">
      <button
        type="button"
        disabled={isFirst}
        onClick={() => onMove('first')}
        className={btnCls}
        title={`Pindahkan ${label} ke paling atas`}
        aria-label={`Pindahkan ${label} ke paling atas`}
      >
        <ArrowUpToLine className="w-3 h-3" />
      </button>
      <button
        type="button"
        disabled={isFirst}
        onClick={() => onMove('up')}
        className={btnCls}
        title={`Naikkan ${label}`}
        aria-label={`Naikkan ${label}`}
      >
        <ArrowUp className="w-3 h-3" />
      </button>
      <button
        type="button"
        disabled={isLast}
        onClick={() => onMove('down')}
        className={btnCls}
        title={`Turunkan ${label}`}
        aria-label={`Turunkan ${label}`}
      >
        <ArrowDown className="w-3 h-3" />
      </button>
      <button
        type="button"
        disabled={isLast}
        onClick={() => onMove('last')}
        className={btnCls}
        title={`Pindahkan ${label} ke paling bawah`}
        aria-label={`Pindahkan ${label} ke paling bawah`}
      >
        <ArrowDownToLine className="w-3 h-3" />
      </button>
    </div>
  );
}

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
  const [ingredients, setIngredients] = useState<HppIngredientRow[]>(DEFAULT_INGREDIENTS);
  const [packing, setPacking] = useState<HppIngredientRow[]>(DEFAULT_PACKING);
  const [production, setProduction] = useState<HppProductionRow[]>(DEFAULT_PRODUCTION);
  const [prodKeys, setProdKeys] = useState<string[]>(INITIAL_PROD_KEYS);
  const [rowTimers, setRowTimers] = useState<Record<string, { running: boolean; seconds: number }>>({});
  const [instructions, setInstructions] = useState<string[]>([]);
  const [prepNotes, setPrepNotes] = useState('');
  const [newStepDraft, setNewStepDraft] = useState('');
  const [stepsExpanded, setStepsExpanded] = useState(false);

  const [activeRecipeId, setActiveRecipeId] = useState<string | null>(null);
  const [activeRecipeStatus, setActiveRecipeStatus] = useState<HppRecipeStatus>('rencana');

  const prodKeySeqRef = useRef(10);
  const prodKeysRef = useRef<string[]>(INITIAL_PROD_KEYS);
  const rowTimersRef = useRef<Record<string, { running: boolean; seconds: number }>>({});
  const hydratedRef = useRef(false);

  useEffect(() => {
    prodKeysRef.current = prodKeys;
  }, [prodKeys]);

  useEffect(() => {
    rowTimersRef.current = rowTimers;
  }, [rowTimers]);

  const makeProdKey = () => {
    prodKeySeqRef.current += 1;
    return `prod-${prodKeySeqRef.current}`;
  };

  const serializeForm = (snapshot: {
    name: string;
    category: string;
    yieldQty: number;
    marginPercent: number;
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
        ingredients,
        packing,
        production,
        instructions,
        prepNotes,
      }),
    [prodName, category, yieldQty, marginPercent, ingredients, packing, production, instructions, prepNotes]
  );

  const isDirty = currentFormSnapshot !== cleanSnapshot || newStepDraft.trim().length > 0;
  const runningTimerCount = useMemo(
    () => Object.values(rowTimers).filter((t) => t.running).length,
    [rowTimers]
  );
  const hasRunningTimer = runningTimerCount > 0;

  const [deductBmhp, setDeductBmhp] = useState(true);
  const [saving, setSaving] = useState(false);

  // Modal simpan ke koleksi resep
  const [saveRecipeModalOpen, setSaveRecipeModalOpen] = useState(false);
  const [saveRecipeStatus, setSaveRecipeStatus] = useState<HppRecipeStatus>('rencana');
  const [savingToCollection, setSavingToCollection] = useState(false);

  // Konfirmasi sebelum memanggil resep lain saat ada perubahan belum disimpan / timer aktif
  const [pendingLoadRecipe, setPendingLoadRecipe] = useState<HppRecipe | null>(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);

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
      const nextIngredients = Array.isArray(savedDraft.ingredients)
        ? savedDraft.ingredients
        : DEFAULT_INGREDIENTS;
      const nextPacking = Array.isArray(savedDraft.packing)
        ? savedDraft.packing
        : DEFAULT_PACKING;
      const nextProduction = Array.isArray(savedDraft.production)
        ? normalizeProdRowsForState(
            savedDraft.production,
            savedDraft.isTimerMode ?? true,
            savedDraft.prodMinutes ?? 45
          )
        : DEFAULT_PRODUCTION;
      const nextKeys = nextProduction.map(() => makeProdKey());

      setProdName(nextName);
      setCategory(nextCategory);
      setYieldQty(nextYieldQty);
      setMarginPercent(nextMarginPercent);
      setIngredients(nextIngredients);
      setPacking(nextPacking);
      setProduction(nextProduction);
      setProdKeys(nextKeys);
      setRowTimers({});
      setCleanSnapshot(
        serializeForm({
          name: nextName,
          category: nextCategory,
          yieldQty: nextYieldQty,
          marginPercent: nextMarginPercent,
          ingredients: nextIngredients,
          packing: nextPacking,
          production: nextProduction,
          instructions: [],
          prepNotes: '',
        })
      );
    }
  }, [savedDraft, categories]);

  // Satu interval ringan untuk seluruh stopwatch aktif (tidak menulis ke Firestore per detik)
  useEffect(() => {
    if (!hasRunningTimer) return;
    const id = window.setInterval(() => {
      const current = rowTimersRef.current;
      const nextTimers: Record<string, { running: boolean; seconds: number }> = { ...current };
      const minuteUpdates: Record<string, number> = {};
      let anyChanged = false;

      Object.keys(current).forEach((key) => {
        const entry = current[key];
        if (entry?.running) {
          const nextSeconds = entry.seconds + 1;
          nextTimers[key] = { running: true, seconds: nextSeconds };
          const nextMin = Math.max(1, Math.ceil(nextSeconds / 60));
          minuteUpdates[key] = nextMin;
          anyChanged = true;
        }
      });

      if (!anyChanged) return;
      rowTimersRef.current = nextTimers;
      setRowTimers(nextTimers);

      const activeKeys = prodKeysRef.current;
      setProduction((prev) => {
        let mutated = false;
        const next = prev.map((row, idx) => {
          const key = activeKeys[idx];
          const nextMin = key ? minuteUpdates[key] : undefined;
          if (nextMin !== undefined && row.costType !== 'fixed' && row.minutes !== nextMin) {
            mutated = true;
            return { ...row, minutes: nextMin };
          }
          return row;
        });
        return mutated ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [hasRunningTimer]);

  const formatTimer = (secs: number) => {
    const h = String(Math.floor(secs / 3600)).padStart(2, '0');
    const m = String(Math.floor((secs % 3600) / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

  const summary = useMemo(() => {
    const subIng = ingredients.reduce((s, r) => s + (Number(r.cost) || 0), 0);
    const subPack = packing.reduce((s, r) => s + (Number(r.cost) || 0), 0);
    const resolvedProduction = resolveProductionRows(production, true, 0);
    const totalMinutes = computeTotalProductionMinutes(resolvedProduction);
    const hasTimedRow = resolvedProduction.some((r) => r.costType === 'hourly');
    const subProd = resolvedProduction.reduce((s, r) => s + r.actualCost, 0);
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
      resolvedProduction,
      totalMinutes,
      hasTimedRow,
    };
  }, [ingredients, packing, production, yieldQty, marginPercent]);

  const updateProductionRow = (idx: number, patch: Partial<HppProductionRow>) => {
    setProduction((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const handleProductionCostTypeChange = (
    idx: number,
    nextType: HppProductionCostType
  ) => {
    const key = prodKeys[idx];
    if (nextType === 'fixed' && key) {
      setRowTimers((prev) => {
        if (!prev[key]?.running) return prev;
        return { ...prev, [key]: { ...prev[key], running: false } };
      });
    }
    updateProductionRow(idx, { costType: nextType });
  };

  const addProductionRow = () => {
    const nextKey = makeProdKey();
    setProduction((prev) => [
      ...prev,
      {
        name: 'Biaya Produksi Baru',
        stage: '',
        costType: 'hourly',
        minutes: 15,
        rateOrCost: 5000,
      },
    ]);
    setProdKeys((prev) => [...prev, nextKey]);
  };

  const removeProductionRow = (idx: number) => {
    const key = prodKeys[idx];
    setProduction((prev) => prev.filter((_, i) => i !== idx));
    setProdKeys((prev) => prev.filter((_, i) => i !== idx));
    if (key) {
      setRowTimers((prev) => {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const moveIngredientRow = (idx: number, dir: MoveDirection) => {
    setIngredients((prev) => moveArrayItem(prev, idx, dir));
  };

  const movePackingRow = (idx: number, dir: MoveDirection) => {
    setPacking((prev) => moveArrayItem(prev, idx, dir));
  };

  const moveProductionRow = (idx: number, dir: MoveDirection) => {
    setProduction((prev) => moveArrayItem(prev, idx, dir));
    setProdKeys((prev) => moveArrayItem(prev, idx, dir));
  };

  const handleResetCalculator = (mode: 'blank' | 'template') => {
    const isBlank = mode === 'blank';
    const nextName = isBlank ? '' : 'Soft Cookies Choco Chunk';
    const nextCategory = categories[0] || 'Cookies';
    const nextYieldQty = isBlank ? 1 : 20;
    const nextMarginPercent = isBlank ? 50 : 60;
    const nextIngredients = isBlank
      ? []
      : DEFAULT_INGREDIENTS.map((r) => ({ ...r }));
    const nextPacking = isBlank ? [] : DEFAULT_PACKING.map((r) => ({ ...r }));
    const nextProduction = isBlank
      ? []
      : DEFAULT_PRODUCTION.map((r) => ({ ...r }));
    const nextKeys = nextProduction.map(() => makeProdKey());

    setRowTimers({});
    setProdName(nextName);
    setCategory(nextCategory);
    setYieldQty(nextYieldQty);
    setMarginPercent(nextMarginPercent);
    setIngredients(nextIngredients);
    setPacking(nextPacking);
    setProduction(nextProduction);
    setProdKeys(nextKeys);
    setInstructions([]);
    setPrepNotes('');
    setNewStepDraft('');
    setStepsExpanded(false);
    setActiveRecipeId(null);
    setActiveRecipeStatus('rencana');
    setCleanSnapshot(
      serializeForm({
        name: nextName,
        category: nextCategory,
        yieldQty: nextYieldQty,
        marginPercent: nextMarginPercent,
        ingredients: nextIngredients,
        packing: nextPacking,
        production: nextProduction,
        instructions: [],
        prepNotes: '',
      })
    );
    setResetModalOpen(false);
    onNotify(
      isBlank
        ? 'Kalkulator direset menjadi form kosong untuk resep HPP baru.'
        : 'Kalkulator dikembalikan ke template contoh Soft Cookies.',
      'info'
    );
  };

  const toggleRowTimer = (key: string) => {
    setRowTimers((prev) => {
      const existing = prev[key] ?? { running: false, seconds: 0 };
      return {
        ...prev,
        [key]: { ...existing, running: !existing.running },
      };
    });
  };

  const resetRowTimer = (idx: number, key: string) => {
    setRowTimers((prev) => ({
      ...prev,
      [key]: { running: false, seconds: 0 },
    }));
    updateProductionRow(idx, { minutes: 0 });
  };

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
        prodMinutes: summary.totalMinutes,
        isTimerMode: summary.hasTimedRow,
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
    const nextIngredients = Array.isArray(recipe.ingredients)
      ? recipe.ingredients.map((r) => ({ ...r }))
      : [];
    const nextPacking = Array.isArray(recipe.packing)
      ? recipe.packing.map((r) => ({ ...r }))
      : [];
    const nextProduction = normalizeProdRowsForState(
      recipe.production,
      Boolean(recipe.isTimerMode),
      Number(recipe.prodMinutes) || 0
    );
    const nextKeys = nextProduction.map(() => makeProdKey());
    const nextInstructions = Array.isArray(recipe.instructions) ? [...recipe.instructions] : [];
    const nextPrepNotes = recipe.prepNotes || '';

    setRowTimers({});
    setProdName(recipe.name);
    setCategory(nextCategory);
    setYieldQty(nextYieldQty);
    setMarginPercent(nextMarginPercent);
    setIngredients(nextIngredients);
    setPacking(nextPacking);
    setProduction(nextProduction);
    setProdKeys(nextKeys);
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
    if (isDirty || hasRunningTimer) {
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
          prodMinutes: summary.totalMinutes,
          isTimerMode: summary.hasTimedRow,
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
        prodMinutes: summary.totalMinutes,
        isTimerMode: summary.hasTimedRow,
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
              onClick={() => setResetModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#6B5B53] hover:text-[#231A16] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Resep Baru / Reset
            </button>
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
              <table className="w-full text-left min-w-[600px]">
                <thead className="text-xs text-[#6B5B53] border-b border-[#EAE0D2]">
                  <tr>
                    <th className="pb-2 font-medium w-28">Urutan</th>
                    <th className="pb-2 font-medium">Nama Bahan</th>
                    <th className="pb-2 font-medium w-32">Takaran</th>
                    <th className="pb-2 font-medium w-32 text-right">Biaya (Rp)</th>
                    <th className="pb-2 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3ECE1]">
                  {ingredients.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-5 text-center text-xs text-[#6B5B53]">
                        Belum ada item bahan baku.
                      </td>
                    </tr>
                  ) : (
                    ingredients.map((row, idx) => (
                      <tr key={`ing-${idx}`}>
                        <td className="py-2 pr-2">
                          <ReorderButtons
                            idx={idx}
                            total={ingredients.length}
                            label={row.name || `bahan ${idx + 1}`}
                            onMove={(dir) => moveIngredientRow(idx, dir)}
                          />
                        </td>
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
              <table className="w-full text-left min-w-[600px]">
                <thead className="text-xs text-[#6B5B53] border-b border-[#EAE0D2]">
                  <tr>
                    <th className="pb-2 font-medium w-28">Urutan</th>
                    <th className="pb-2 font-medium">Item Kemasan</th>
                    <th className="pb-2 font-medium w-32">Jumlah</th>
                    <th className="pb-2 font-medium w-32 text-right">Biaya (Rp)</th>
                    <th className="pb-2 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3ECE1]">
                  {packing.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-5 text-center text-xs text-[#6B5B53]">
                        Belum ada item kemasan.
                      </td>
                    </tr>
                  ) : (
                    packing.map((row, idx) => (
                      <tr key={`pack-${idx}`}>
                        <td className="py-2 pr-2">
                          <ReorderButtons
                            idx={idx}
                            total={packing.length}
                            label={row.name || `kemasan ${idx + 1}`}
                            onMove={(dir) => movePackingRow(idx, dir)}
                          />
                        </td>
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

          {/* 3. Pengolahan & Durasi Produksi per Komponen */}
          <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold text-sm text-[#231A16]">
                  3. Biaya Pengolahan &amp; Produksi
                </h3>
                <p className="text-xs text-[#6B5B53] tabular-nums mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span>
                    Subtotal:{' '}
                    <span className="font-semibold text-[#BE123C]">{formatRp(summary.subProd)}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Total Durasi:{' '}
                    <span className="font-semibold text-[#231A16]">
                      {summary.hasTimedRow
                        ? formatDurationLabel(summary.totalMinutes)
                        : 'Biaya tetap'}
                    </span>
                  </span>
                  {runningTimerCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#BE123C]">
                        {runningTimerCount} stopwatch berjalan
                      </span>
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={addProductionRow}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#BE123C] hover:bg-rose-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Baris
              </button>
            </div>

            {production.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#6B5B53] border-t border-[#F3ECE1]">
                Belum ada komponen biaya pengolahan. Klik <span className="font-semibold text-[#231A16]">+ Baris</span> untuk menambahkan.
              </div>
            ) : (
              <div className="divide-y divide-[#F3ECE1] border-t border-[#EAE0D2]">
                {production.map((row, idx) => {
                  const rowKey = prodKeys[idx] ?? `fallback-${idx}`;
                  const resolved = summary.resolvedProduction[idx];
                  const isHourly = (resolved?.costType ?? 'hourly') === 'hourly';
                  const rowMinutes = resolved?.minutes ?? 0;
                  const actual = resolved?.actualCost ?? 0;
                  const timer = rowTimers[rowKey] ?? { running: false, seconds: 0 };
                  const rowStage = row.stage ?? '';
                  const stageChoices =
                    rowStage && !DEFAULT_PRODUCTION_STAGES.includes(rowStage)
                      ? [...DEFAULT_PRODUCTION_STAGES, rowStage]
                      : DEFAULT_PRODUCTION_STAGES;

                  return (
                    <div key={rowKey} className="py-3.5 space-y-2.5">
                      {/* Baris atas: Nama Komponen, Tahap, Tipe Biaya, Hapus */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                        <div className="sm:col-span-5">
                          <label
                            htmlFor={`prod-name-${rowKey}`}
                            className="block text-[11px] font-medium text-[#6B5B53] mb-1"
                          >
                            Komponen Biaya
                          </label>
                          <input
                            id={`prod-name-${rowKey}`}
                            type="text"
                            value={row.name}
                            onChange={(e) =>
                              updateProductionRow(idx, { name: e.target.value })
                            }
                            placeholder="Contoh: Gas LPG (Oven)"
                            className="w-full rounded-lg border border-[#EAE0D2] bg-white px-2.5 py-1.5 text-xs text-[#231A16] outline-none focus:border-[#BE123C]"
                          />
                        </div>

                        <div className="sm:col-span-4">
                          <label
                            htmlFor={`prod-stage-${rowKey}`}
                            className="block text-[11px] font-medium text-[#6B5B53] mb-1"
                          >
                            Tahap (Opsional)
                          </label>
                          <select
                            id={`prod-stage-${rowKey}`}
                            value={rowStage}
                            onChange={(e) =>
                              updateProductionRow(idx, { stage: e.target.value })
                            }
                            className="w-full rounded-lg border border-[#EAE0D2] bg-[#FDFBF7] px-2.5 py-1.5 text-xs text-[#231A16] outline-none focus:border-[#BE123C]"
                          >
                            <option value="">Tanpa tahap</option>
                            {stageChoices.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-2">
                          <label
                            htmlFor={`prod-type-${rowKey}`}
                            className="block text-[11px] font-medium text-[#6B5B53] mb-1"
                          >
                            Tipe Biaya
                          </label>
                          <select
                            id={`prod-type-${rowKey}`}
                            value={isHourly ? 'hourly' : 'fixed'}
                            onChange={(e) =>
                              handleProductionCostTypeChange(
                                idx,
                                e.target.value === 'fixed' ? 'fixed' : 'hourly'
                              )
                            }
                            className="w-full rounded-lg border border-[#EAE0D2] bg-[#FDFBF7] px-2 py-1.5 text-xs font-medium text-[#231A16] outline-none focus:border-[#BE123C]"
                          >
                            <option value="hourly">Tarif/Jam</option>
                            <option value="fixed">Tetap</option>
                          </select>
                        </div>

                        <div className="sm:col-span-1 flex items-center sm:justify-end">
                          <button
                            type="button"
                            onClick={() => removeProductionRow(idx)}
                            className="p-1.5 text-[#8E7D74] hover:text-[#B91C1C] cursor-pointer rounded-lg hover:bg-rose-50 transition-colors"
                            aria-label="Hapus baris biaya produksi"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B5B53]">
                        <span className="tabular-nums">Urutan #{idx + 1}</span>
                        <ReorderButtons
                          idx={idx}
                          total={production.length}
                          label={row.name || `komponen biaya ${idx + 1}`}
                          onMove={(dir) => moveProductionRow(idx, dir)}
                        />
                      </div>

                      {/* Baris bawah: Durasi & Stopwatch mandiri, Tarif/Nominal, Biaya Aktual */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                        <div className="sm:col-span-6">
                          {isHourly ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={10000}
                                  value={rowMinutes}
                                  onChange={(e) =>
                                    updateProductionRow(idx, {
                                      minutes: Math.max(
                                        0,
                                        Math.min(10000, Number(e.target.value) || 0)
                                      ),
                                    })
                                  }
                                  aria-label={`Durasi menit untuk ${row.name}`}
                                  className="w-16 rounded-lg border border-[#E2D6C5] bg-[#FDFBF7] px-2 py-1.5 text-xs font-bold tabular-nums text-[#BE123C] text-right outline-none focus:border-[#BE123C]"
                                />
                                <span className="text-[11px] text-[#6B5B53]">mnt</span>
                              </div>

                              <span className="font-mono text-[11px] font-semibold text-[#231A16] bg-[#FDFBF7] border border-[#EAE0D2] rounded-lg px-2 py-1.5 tabular-nums">
                                {formatTimer(timer.seconds)}
                              </span>

                              <button
                                type="button"
                                onClick={() => toggleRowTimer(rowKey)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                                  timer.running
                                    ? 'bg-[#231A16] hover:bg-[#3A2C25] text-white'
                                    : 'bg-[#BE123C] hover:bg-rose-800 text-white'
                                }`}
                              >
                                {timer.running ? (
                                  <Square className="w-2.5 h-2.5" />
                                ) : (
                                  <Play className="w-2.5 h-2.5" />
                                )}
                                {timer.running ? 'Stop' : 'Mulai'}
                              </button>

                              <button
                                type="button"
                                onClick={() => resetRowTimer(idx, rowKey)}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-[11px] font-medium text-[#6B5B53] cursor-pointer whitespace-nowrap"
                                aria-label={`Reset timer ${row.name}`}
                                title="Reset timer dan menit baris ini"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <p className="text-[11px] text-[#6B5B53] py-1.5 flex items-center gap-1.5">
                              <PenLine className="w-3 h-3 shrink-0" />
                              <span>Biaya tetap per batch (tidak dihitung dari durasi)</span>
                            </p>
                          )}
                        </div>

                        <div className="sm:col-span-3">
                          <label
                            htmlFor={`prod-rate-${rowKey}`}
                            className="block text-[11px] font-medium text-[#6B5B53] mb-1 sm:text-right"
                          >
                            {isHourly ? 'Tarif / Jam (Rp)' : 'Biaya Tetap (Rp)'}
                          </label>
                          <input
                            id={`prod-rate-${rowKey}`}
                            type="number"
                            min={0}
                            value={row.rateOrCost}
                            onChange={(e) =>
                              updateProductionRow(idx, {
                                rateOrCost: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full rounded-lg border border-[#EAE0D2] bg-white px-2.5 py-1.5 text-xs font-semibold tabular-nums text-right text-[#231A16] outline-none focus:border-[#BE123C]"
                          />
                        </div>

                        <div className="sm:col-span-3 sm:text-right">
                          <p className="text-[11px] font-medium text-[#6B5B53] mb-1">
                            Biaya Aktual
                          </p>
                          <p className="text-xs font-bold tabular-nums text-[#231A16] py-1.5">
                            {formatRp(actual)}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <p className="text-xs text-[#6B5B53] flex items-start gap-1.5 pt-1">
              <Clock className="w-3.5 h-3.5 mt-0.5 text-[#9C5312] shrink-0" />
              <span>
                Acuan UMKM rumahan: Listrik mixer adonan ±Rp 2.000–4.000/jam, gas LPG oven ±Rp 3.000–5.000/jam, tenaga kerja ±Rp 15.000–25.000/jam. Beberapa stopwatch dapat dijalankan bersamaan.
              </span>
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
              <div className="flex justify-between gap-2 text-white/75 tabular-nums">
                <span>
                  Pengolahan ({summary.hasTimedRow ? formatDurationLabel(summary.totalMinutes) : 'tetap'})
                </span>
                <span className="text-white font-medium shrink-0">{formatRp(summary.subProd)}</span>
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
                {hasRunningTimer
                  ? 'Stopwatch yang sedang berjalan akan dihentikan dan perubahan'
                  : 'Perubahan yang belum disimpan'}{' '}
                pada kalkulator akan diganti dengan data resep{' '}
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

      {/* Modal Reset Kalkulator HPP untuk Resep Baru */}
      {resetModalOpen && (
        <div className="fixed inset-0 z-[75] bg-[#231A16]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#EAE0D2] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="font-display text-lg font-semibold text-[#231A16]">
                  Mulai Resep HPP Baru?
                </h3>
                <p className="text-xs text-[#6B5B53] leading-relaxed">
                  {hasRunningTimer
                    ? 'Stopwatch yang sedang berjalan akan dihentikan. '
                    : ''}
                  Pilih cara mereset kalkulator HPP. Resep yang sudah tersimpan di Koleksi Resep tidak akan terhapus.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="text-[#6B5B53] hover:text-[#231A16] cursor-pointer"
                aria-label="Tutup dialog reset"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleResetCalculator('blank')}
                className="rounded-xl border border-[#231A16] bg-[#231A16] hover:bg-[#3A2C25] text-white p-3.5 text-left space-y-1 cursor-pointer transition-colors"
              >
                <span className="block text-xs font-semibold">Form Kosong Baru</span>
                <span className="block text-[11px] text-white/75 leading-relaxed">
                  Kosongkan nama, bahan, kemasan, biaya, dan langkah untuk mulai dari nol.
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleResetCalculator('template')}
                className="rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] hover:bg-[#F7F1E7] text-[#231A16] p-3.5 text-left space-y-1 cursor-pointer transition-colors"
              >
                <span className="block text-xs font-semibold">Template Contoh</span>
                <span className="block text-[11px] text-[#6B5B53] leading-relaxed">
                  Muat ulang contoh Soft Cookies beserta bahan &amp; durasi bawaan.
                </span>
              </button>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#6B5B53] hover:text-[#231A16] cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
