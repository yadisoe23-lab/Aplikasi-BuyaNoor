import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  ChefHat,
  Copy,
  Download,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { HppRecipe, HppRecipeStatus } from '../types';
import { formatDateTime, formatRp } from '../lib/format';
import {
  computeRecipeSummary,
  formatDurationShort,
  getRecipeStatusLabel,
} from '../lib/recipeExport';
import { RecipeExportModal } from './RecipeExportModal';

interface RecipeCollectionPanelProps {
  storeName: string;
  categories: string[];
  recipes: HppRecipe[];
  loading: boolean;
  activeRecipeId: string | null;
  onLoadRecipe: (recipe: HppRecipe) => void;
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
  onGoToCalculator: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function RecipeCollectionPanel({
  storeName,
  categories,
  recipes,
  loading,
  activeRecipeId,
  onLoadRecipe,
  onUpdateRecipeMeta,
  onDuplicateRecipe,
  onDeleteRecipe,
  onGoToCalculator,
  onNotify,
}: RecipeCollectionPanelProps) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<'all' | HppRecipeStatus>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modal export
  const [exportOpen, setExportOpen] = useState(false);
  const [exportTargets, setExportTargets] = useState<HppRecipe[]>([]);

  // Modal editor cara membuat & status
  const [editingRecipe, setEditingRecipe] = useState<HppRecipe | null>(null);
  const [editStatus, setEditStatus] = useState<HppRecipeStatus>('rencana');
  const [editSteps, setEditSteps] = useState<string[]>([]);
  const [editPrepNotes, setEditPrepNotes] = useState('');
  const [newStepText, setNewStepText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal hapus
  const [deleteTarget, setDeleteTarget] = useState<HppRecipe | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  const categoryChoices = useMemo(() => {
    const set = new Set<string>(categories);
    recipes.forEach((r) => {
      if (r.category) set.add(r.category);
    });
    return ['Semua', ...Array.from(set)];
  }, [categories, recipes]);

  const countByStatus = useMemo(() => {
    let rencana = 0;
    let dibuat = 0;
    recipes.forEach((r) => {
      if (r.status === 'dibuat') dibuat += 1;
      else rencana += 1;
    });
    return { all: recipes.length, rencana, dibuat };
  }, [recipes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recipes.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (catFilter !== 'Semua' && r.category !== catFilter) return false;
      if (!q) return true;
      const inName = r.name.toLowerCase().includes(q);
      const inCat = r.category.toLowerCase().includes(q);
      const inIng = r.ingredients.some((it) => it.name.toLowerCase().includes(q));
      const inSteps = r.instructions.some((st) => st.toLowerCase().includes(q));
      return inName || inCat || inIng || inSteps;
    });
  }, [recipes, search, catFilter, statusFilter]);

  const filteredIds = useMemo(() => filtered.map((r) => r.id), [filtered]);
  const selectedFiltered = useMemo(
    () => recipes.filter((r) => selectedIds.includes(r.id)),
    [recipes, selectedIds]
  );
  const allFilteredSelected =
    filtered.length > 0 && filteredIds.every((id) => selectedIds.includes(id));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const removeSet = new Set(filteredIds);
      setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const openEditor = (recipe: HppRecipe) => {
    setEditingRecipe(recipe);
    setEditStatus(recipe.status);
    setEditSteps([...(recipe.instructions || [])]);
    setEditPrepNotes(recipe.prepNotes || '');
    setNewStepText('');
  };

  const handleAddStep = () => {
    const clean = newStepText.trim();
    if (!clean) return;
    if (editSteps.length >= 40) {
      onNotify('Maksimal 40 langkah cara membuat per resep.', 'error');
      return;
    }
    setEditSteps((prev) => [...prev, clean.slice(0, 500)]);
    setNewStepText('');
  };

  const moveStep = (idx: number, delta: -1 | 1) => {
    setEditSteps((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleSaveEdit = async () => {
    if (!editingRecipe) return;
    const pendingStep = newStepText.trim();
    const cleanedSteps = [
      ...editSteps.map((s) => s.trim().slice(0, 500)).filter(Boolean),
      ...(pendingStep ? [pendingStep.slice(0, 500)] : []),
    ].slice(0, 40);

    setSavingEdit(true);
    try {
      await onUpdateRecipeMeta(editingRecipe.id, {
        status: editStatus,
        instructions: cleanedSteps,
        prepNotes: editPrepNotes.trim().slice(0, 1000),
      });
      setEditingRecipe(null);
      setNewStepText('');
    } finally {
      setSavingEdit(false);
    }
  };

  const openBulkExport = () => {
    if (selectedFiltered.length === 0) return;
    setExportTargets(selectedFiltered);
    setExportOpen(true);
  };

  const openSingleExport = (recipe: HppRecipe) => {
    setExportTargets([recipe]);
    setExportOpen(true);
  };

  const resetFilters = () => {
    setSearch('');
    setCatFilter('Semua');
    setStatusFilter('all');
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-[#EAE0D2] rounded-2xl p-4 h-16 animate-pulse" />
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-white border border-[#EAE0D2] rounded-2xl p-5 h-28 animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toolbar filter & pencarian */}
      <div className="bg-white border border-[#EAE0D2] rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {([
              { id: 'all', label: `Semua (${countByStatus.all})` },
              { id: 'rencana', label: `Akan Dibuat (${countByStatus.rencana})` },
              { id: 'dibuat', label: `Sudah Dibuat (${countByStatus.dibuat})` },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors tabular-nums ${
                  statusFilter === tab.id
                    ? 'bg-[#231A16] text-white'
                    : 'bg-[#F7F1E7] text-[#6B5B53] hover:text-[#231A16]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              aria-label="Filter kategori resep"
              className="rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] px-3 py-2 text-xs font-semibold text-[#231A16] outline-none focus:border-[#C26D1F]"
            >
              {categoryChoices.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'Semua' ? 'Semua Kategori' : cat}
                </option>
              ))}
            </select>

            <div className="relative sm:w-64">
              <Search className="w-4 h-4 text-[#8E7D74] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama resep atau bahan..."
                className="w-full rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] pl-9 pr-3 py-2 text-xs outline-none focus:border-[#C26D1F]"
              />
            </div>
          </div>
        </div>

        {/* Bar seleksi untuk unduh kumpulan resep */}
        {recipes.length > 0 && (
          <div className="pt-3 border-t border-[#F3ECE1] flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              {filtered.length > 0 && (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#231A16] cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAllFiltered}
                    className="w-4 h-4 accent-[#C26D1F] rounded cursor-pointer"
                  />
                  Pilih Semua yang Tampil ({filtered.length})
                </label>
              )}
              {selectedFiltered.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-xs font-medium text-[#6B5B53] hover:text-[#231A16] hover:underline cursor-pointer"
                >
                  Batal Pilih
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={selectedFiltered.length === 0}
              onClick={openBulkExport}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C26D1F] hover:bg-[#9C5312] disabled:bg-[#EAE0D2] disabled:text-[#8E7D74] text-white text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Kumpulan Resep ({selectedFiltered.length})
            </button>
          </div>
        )}
      </div>

      {/* Daftar Resep */}
      {recipes.length === 0 ? (
        <div className="bg-white border border-[#EAE0D2] rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#F7F1E7] text-[#9C5312] mx-auto flex items-center justify-center">
            <BookOpen className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="font-display text-lg font-semibold text-[#231A16]">
              Belum ada resep tersimpan
            </h3>
            <p className="text-xs text-[#6B5B53] max-w-md mx-auto leading-relaxed">
              Isi perhitungan bahan, kemasan, dan biaya di tab Kalkulator, lalu klik &ldquo;Simpan ke Koleksi Resep&rdquo; agar dapat dipanggil ulang, dilengkapi cara membuatnya, dan diunduh sebagai buku resep.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToCalculator}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Buat Resep Pertama di Kalkulator
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#EAE0D2] rounded-2xl p-10 text-center space-y-2.5">
          <p className="text-sm font-semibold text-[#231A16]">
            Tidak ada resep yang cocok dengan filter ini.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#EAE0D2] hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((recipe) => {
            const s = computeRecipeSummary(recipe);
            const isSelected = selectedIds.includes(recipe.id);
            const isActiveInCalc = activeRecipeId === recipe.id;
            const isDone = recipe.status === 'dibuat';

            return (
              <div
                key={recipe.id}
                className={`bg-white border rounded-2xl p-4 sm:p-5 transition-colors space-y-3.5 ${
                  isSelected
                    ? 'border-[#C26D1F] bg-amber-50/20'
                    : isActiveInCalc
                      ? 'border-[#231A16]'
                      : 'border-[#EAE0D2]'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(recipe.id)}
                      aria-label={`Pilih resep ${recipe.name}`}
                      className="w-4 h-4 accent-[#C26D1F] rounded mt-1 shrink-0 cursor-pointer"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#6B5B53]">
                        <span>{recipe.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-semibold ${isDone ? 'text-emerald-700' : 'text-[#C26D1F]'}`}>
                          {getRecipeStatusLabel(recipe.status)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{recipe.yieldQty} pcs / batch</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {s.hasTimedRow ? formatDurationShort(s.totalMinutes) : 'Biaya tetap'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{recipe.ingredients.length} bahan</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{recipe.instructions.length} langkah</span>
                        {isActiveInCalc && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#231A16]">
                              Sedang dimuat di kalkulator
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="font-display text-lg font-semibold text-[#231A16] leading-snug truncate">
                        {recipe.name}
                      </h3>

                      <p className="text-[11px] text-[#6B5B53] tabular-nums">
                        Diperbarui {formatDateTime(recipe.updatedAt)}
                        {recipe.updatedByName ? ` · Oleh ${recipe.updatedByName}` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Ringkasan angka sejajar */}
                  <div className="grid grid-cols-3 gap-4 sm:gap-6 shrink-0 pl-7 lg:pl-0 tabular-nums text-left lg:text-right">
                    <div>
                      <p className="text-[11px] text-[#6B5B53]">HPP / pcs</p>
                      <p className="text-sm font-bold text-[#231A16]">{formatRp(s.hppUnit)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#6B5B53]">Harga Jual</p>
                      <p className="text-sm font-bold text-[#9C5312]">
                        {formatRp(s.recommendedPrice)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#6B5B53]">Margin</p>
                      <p className="text-sm font-semibold text-emerald-700">
                        {recipe.marginPercent}%
                      </p>
                    </div>
                  </div>
                </div>

                {/* Tombol aksi resep */}
                <div className="pt-3 border-t border-[#F3ECE1] flex flex-wrap items-center justify-between gap-2 pl-0 sm:pl-7">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onLoadRecipe(recipe)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Panggil ke Kalkulator
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditor(recipe)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-[#231A16] text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <ChefHat className="w-3.5 h-3.5 text-[#C26D1F]" />
                      Cara Membuat &amp; Status
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={duplicatingId === recipe.id}
                      onClick={async () => {
                        setDuplicatingId(recipe.id);
                        try {
                          await onDuplicateRecipe(recipe);
                        } finally {
                          setDuplicatingId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-[#231A16] text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      {duplicatingId === recipe.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#6B5B53]" />
                      )}
                      Duplikat
                    </button>
                    <button
                      type="button"
                      onClick={() => openSingleExport(recipe)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-[#231A16] text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 text-[#9C5312]" />
                      Unduh
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(recipe)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-[#B91C1C] text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Detail & Editor Cara Membuat */}
      {editingRecipe && (
        <div className="fixed inset-0 z-[75] bg-[#231A16]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#EAE0D2] rounded-2xl max-w-2xl w-full p-6 shadow-xl max-h-[90vh] flex flex-col space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#F3ECE1] pb-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#9C5312]">
                  {editingRecipe.category} · {editingRecipe.yieldQty} pcs / batch
                </p>
                <h3 className="font-display text-xl font-semibold text-[#231A16] truncate">
                  {editingRecipe.name}
                </h3>
              </div>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingRecipe(null)}
                className="text-[#6B5B53] hover:text-[#231A16] cursor-pointer"
                aria-label="Tutup editor cara membuat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-5 pr-1">
              {/* Status Resep */}
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#4A3D36]">Status Resep</p>
                <div className="inline-flex items-center gap-1 p-1 bg-[#F7F1E7] rounded-xl">
                  {([
                    { id: 'rencana', label: 'Akan Dibuat' },
                    { id: 'dibuat', label: 'Sudah Dibuat' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEditStatus(opt.id)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        editStatus === opt.id
                          ? 'bg-white text-[#231A16] shadow-xs'
                          : 'text-[#6B5B53] hover:text-[#231A16]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ringkasan bahan cepat */}
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#4A3D36]">
                  Ringkasan Bahan ({editingRecipe.ingredients.length} item)
                </p>
                <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-3 text-xs text-[#4A3D36] flex flex-wrap gap-x-4 gap-y-1">
                  {editingRecipe.ingredients.length === 0 ? (
                    <span className="italic text-[#6B5B53]">Belum ada bahan baku.</span>
                  ) : (
                    editingRecipe.ingredients.map((it, idx) => (
                      <span key={`sum-ing-${idx}`} className="tabular-nums">
                        {it.name} ({it.qty || '-'})
                      </span>
                    ))
                  )}
                </div>
              </div>

              {/* Daftar Langkah Cara Membuat */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#4A3D36]">
                    Langkah Cara Membuat ({editSteps.length}/40)
                  </p>
                </div>

                {editSteps.length === 0 ? (
                  <p className="text-xs text-[#6B5B53] italic bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-3.5 text-center">
                    Belum ada langkah cara membuat. Tambahkan langkah pertama di bawah ini.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {editSteps.map((step, idx) => (
                      <div
                        key={`edit-step-${idx}`}
                        className="flex items-start gap-2 bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-2.5"
                      >
                        <span className="text-xs font-bold text-[#9C5312] tabular-nums w-6 pt-2 text-center shrink-0">
                          {idx + 1}.
                        </span>
                        <textarea
                          rows={2}
                          maxLength={500}
                          value={step}
                          onChange={(e) =>
                            setEditSteps((prev) =>
                              prev.map((s, i) => (i === idx ? e.target.value : s))
                            )
                          }
                          className="flex-1 rounded-lg border border-[#E2D6C5] bg-white px-2.5 py-1.5 text-xs text-[#231A16] outline-none focus:border-[#C26D1F] resize-y"
                        />
                        <div className="flex flex-col gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveStep(idx, -1)}
                            className="p-1 rounded border border-[#EAE0D2] bg-white text-[#6B5B53] hover:text-[#231A16] disabled:opacity-35 cursor-pointer"
                            aria-label="Naikkan langkah"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === editSteps.length - 1}
                            onClick={() => moveStep(idx, 1)}
                            className="p-1 rounded border border-[#EAE0D2] bg-white text-[#6B5B53] hover:text-[#231A16] disabled:opacity-35 cursor-pointer"
                            aria-label="Turunkan langkah"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditSteps((prev) => prev.filter((_, i) => i !== idx))}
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

                {/* Tambah langkah baru */}
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={newStepText}
                    onChange={(e) => setNewStepText(e.target.value)}
                    placeholder="Tulis langkah baru, mis. Kocok butter dan gula aren sampai creamy selama 3 menit..."
                    className="flex-1 rounded-xl border border-[#E2D6C5] bg-white px-3 py-2 text-xs text-[#231A16] outline-none focus:border-[#C26D1F]"
                  />
                  <button
                    type="button"
                    onClick={handleAddStep}
                    disabled={!newStepText.trim()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] disabled:opacity-45 text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Langkah
                  </button>
                </div>
              </div>

              {/* Catatan Dapur */}
              <div className="space-y-1.5">
                <label htmlFor="edit-prep-notes" className="block text-xs font-semibold text-[#4A3D36]">
                  Catatan Dapur &amp; Tips (opsional)
                </label>
                <textarea
                  id="edit-prep-notes"
                  rows={3}
                  maxLength={1000}
                  value={editPrepNotes}
                  onChange={(e) => setEditPrepNotes(e.target.value)}
                  placeholder="Contoh: Suhu oven 175°C api atas bawah 12 menit. Simpan di wadah kedap udara tahan 7 hari."
                  className="w-full rounded-xl border border-[#E2D6C5] bg-[#FDFBF7] px-3 py-2 text-xs text-[#231A16] outline-none focus:border-[#C26D1F]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#F3ECE1] flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = editingRecipe;
                  setEditingRecipe(null);
                  onLoadRecipe(target);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Panggil ke Kalkulator
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditingRecipe(null)}
                  className="px-4 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={handleSaveEdit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {savingEdit ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  Simpan Perubahan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Resep */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[75] bg-[#231A16]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#EAE0D2] rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-[#B91C1C]" />
              </div>
              <div>
                <h3 className="font-semibold text-base text-[#231A16]">
                  Hapus Resep &ldquo;{deleteTarget.name}&rdquo;?
                </h3>
                <p className="text-xs text-[#6B5B53] mt-0.5 leading-relaxed">
                  Data perhitungan HPP dan langkah cara membuat resep ini akan dihapus permanen dari Koleksi Resep. Produk di katalog tetap aman.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  const id = deleteTarget.id;
                  setDeleting(true);
                  try {
                    await onDeleteRecipe(id);
                    setSelectedIds((prev) => prev.filter((x) => x !== id));
                    setDeleteTarget(null);
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Ya, Hapus Resep
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Ekspor Buku Resep (PDF / Excel / Word) */}
      <RecipeExportModal
        open={exportOpen}
        storeName={storeName}
        initialRecipes={exportTargets}
        onClose={() => setExportOpen(false)}
        onSuccess={(msg) => onNotify(msg, 'success')}
        onError={(msg) => onNotify(msg, 'error')}
      />
    </div>
  );
}
