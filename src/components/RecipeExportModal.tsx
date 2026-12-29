import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
  X,
} from 'lucide-react';
import type { HppRecipe } from '../types';
import { formatRp } from '../lib/format';
import {
  computeRecipeSummary,
  exportRecipesToExcel,
  exportRecipesToWord,
  formatDurationLabel,
  getRecipeStatusLabel,
  type RecipeExportMode,
} from '../lib/recipeExport';

interface RecipeExportModalProps {
  open: boolean;
  storeName: string;
  initialRecipes: HppRecipe[];
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export function RecipeExportModal({
  open,
  storeName,
  initialRecipes,
  onClose,
  onSuccess,
  onError,
}: RecipeExportModalProps) {
  const [title, setTitle] = useState(`Koleksi Resep ${storeName}`);
  const [mode, setMode] = useState<RecipeExportMode>('kitchen');
  const [orderedRecipes, setOrderedRecipes] = useState<HppRecipe[]>(initialRecipes);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [busyFormat, setBusyFormat] = useState<'excel' | 'word' | null>(null);

  useEffect(() => {
    if (open) {
      setOrderedRecipes(initialRecipes);
      setTitle(
        initialRecipes.length === 1
          ? `Resep ${initialRecipes[0].name}`
          : `Koleksi Resep ${storeName}`
      );
      setPreviewOpen(false);
    }
  }, [open, initialRecipes, storeName]);

  useEffect(() => {
    if (previewOpen) {
      document.body.dataset.printMode = 'recipe-book';
    } else if (document.body.dataset.printMode === 'recipe-book') {
      delete document.body.dataset.printMode;
    }
    return () => {
      if (document.body.dataset.printMode === 'recipe-book') {
        delete document.body.dataset.printMode;
      }
    };
  }, [previewOpen]);

  if (!open || orderedRecipes.length === 0) return null;

  const isFull = mode === 'full_hpp';
  const todayLabel = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const moveItem = (idx: number, delta: -1 | 1) => {
    setOrderedRecipes((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleExcel = () => {
    setBusyFormat('excel');
    try {
      exportRecipesToExcel({
        title: title.trim() || `Koleksi Resep ${storeName}`,
        storeName,
        mode,
        recipes: orderedRecipes,
      });
      onSuccess(`File Excel (${orderedRecipes.length} resep) berhasil diunduh.`);
    } catch (err) {
      console.error(err);
      onError('Gagal membuat file Excel. Silakan coba lagi.');
    } finally {
      setBusyFormat(null);
    }
  };

  const handleWord = async () => {
    setBusyFormat('word');
    try {
      await exportRecipesToWord({
        title: title.trim() || `Koleksi Resep ${storeName}`,
        storeName,
        mode,
        recipes: orderedRecipes,
      });
      onSuccess(`File Word (${orderedRecipes.length} resep) berhasil diunduh.`);
    } catch (err) {
      console.error(err);
      onError('Gagal membuat file Word. Silakan coba lagi.');
    } finally {
      setBusyFormat(null);
    }
  };

  const handlePrintPdf = () => {
    document.body.dataset.printMode = 'recipe-book';
    window.setTimeout(() => {
      window.print();
    }, 80);
  };

  if (previewOpen) {
    return (
      <div className="fixed inset-0 z-[80] bg-[#231A16]/60 backdrop-blur-[2px] flex flex-col">
        {/* Toolbar pratinjau (tidak ikut tercetak) */}
        <div className="bg-[#231A16] text-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-4 h-4 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{title || 'Buku Resep'}</p>
              <p className="text-[11px] text-white/70">
                {orderedRecipes.length} resep · {isFull ? 'Versi Lengkap HPP' : 'Versi Dapur (Tanpa Harga)'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewOpen(false)}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Kembali
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C26D1F] hover:bg-[#9C5312] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak / Simpan PDF
            </button>
          </div>
        </div>

        {/* Area Buku Resep Siap Cetak */}
        <div className="flex-1 overflow-y-auto bg-[#F0EAE0] p-4 sm:p-8 print:p-0 print:bg-white">
          <div
            id="printable-recipe-book"
            className="max-w-[210mm] mx-auto bg-white border border-[#EAE0D2] rounded-2xl shadow-lg p-8 sm:p-12 space-y-8 text-[#231A16]"
          >
            {/* Halaman Sampul & Daftar Isi */}
            <div className="space-y-6 pb-6 border-b border-[#EAE0D2]">
              <div className="space-y-2">
                <p className="text-xs font-semibold tracking-wider text-[#9C5312] uppercase">
                  {storeName}
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#231A16] tracking-tight">
                  {title.trim() || `Koleksi Resep ${storeName}`}
                </h1>
                <p className="text-xs text-[#6B5B53] tabular-nums">
                  {isFull
                    ? 'Versi Lengkap dengan Rincian Modal, HPP & Harga Jual'
                    : 'Versi Dapur (Tanpa Rincian Biaya, HPP & Harga Jual)'}{' '}
                  · {orderedRecipes.length} resep · {todayLabel}
                </p>
              </div>

              <div>
                <h2 className="font-display text-lg font-semibold text-[#231A16] mb-3">
                  Daftar Isi
                </h2>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#EAE0D2] text-[#6B5B53]">
                      <th className="py-2 pr-2 font-medium w-8">No</th>
                      <th className="py-2 pr-2 font-medium">Nama Resep</th>
                      <th className="py-2 pr-2 font-medium">Kategori</th>
                      <th className="py-2 pr-2 font-medium">Status</th>
                      <th className="py-2 pr-2 font-medium text-right">Batch</th>
                      {isFull && <th className="py-2 font-medium text-right">Harga Jual</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3ECE1]">
                    {orderedRecipes.map((r, idx) => {
                      const s = computeRecipeSummary(r);
                      return (
                        <tr key={`toc-${r.id}`}>
                          <td className="py-2 pr-2 tabular-nums text-[#6B5B53]">{idx + 1}</td>
                          <td className="py-2 pr-2 font-semibold text-[#231A16]">{r.name}</td>
                          <td className="py-2 pr-2 text-[#6B5B53]">{r.category}</td>
                          <td className="py-2 pr-2 text-[#6B5B53]">
                            {getRecipeStatusLabel(r.status)}
                          </td>
                          <td className="py-2 pr-2 text-right tabular-nums">{r.yieldQty} pcs</td>
                          {isFull && (
                            <td className="py-2 text-right font-semibold text-[#9C5312] tabular-nums">
                              {formatRp(s.recommendedPrice)}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Detail per Resep */}
            {orderedRecipes.map((r, idx) => {
              const s = computeRecipeSummary(r);
              return (
                <article key={`print-${r.id}`} className="recipe-print-page space-y-5 pt-2">
                  <div className="border-b border-[#EAE0D2] pb-3.5 space-y-1">
                    <p className="text-[11px] font-semibold tracking-wide text-[#9C5312] uppercase">
                      Resep {idx + 1} dari {orderedRecipes.length} · {r.category}
                    </p>
                    <h2 className="font-display text-2xl font-semibold text-[#231A16]">
                      {r.name}
                    </h2>
                    <p className="text-xs text-[#6B5B53] tabular-nums">
                      Status: {getRecipeStatusLabel(r.status)} · Hasil: {r.yieldQty} pcs / batch ·{' '}
                      Total Durasi: {s.hasTimedRow ? formatDurationLabel(s.totalMinutes) : 'Biaya tetap'}
                    </p>
                  </div>

                  {/* Tabel Bahan Baku */}
                  <div className="recipe-print-avoid-break space-y-2">
                    <h3 className="font-display text-base font-semibold text-[#231A16]">
                      Bahan Baku
                    </h3>
                    {r.ingredients.length === 0 ? (
                      <p className="text-xs text-[#6B5B53] italic">
                        Belum ada daftar bahan baku.
                      </p>
                    ) : (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#EAE0D2] bg-[#F7F1E7] text-[#4A3D36]">
                            <th className="py-2 px-2.5 font-semibold">Nama Bahan</th>
                            <th className="py-2 px-2.5 font-semibold w-32">Takaran</th>
                            {isFull && (
                              <th className="py-2 px-2.5 font-semibold w-28 text-right">Biaya</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F3ECE1]">
                          {r.ingredients.map((ing, iIdx) => (
                            <tr key={`p-ing-${r.id}-${iIdx}`}>
                              <td className="py-2 px-2.5 text-[#231A16]">{ing.name}</td>
                              <td className="py-2 px-2.5 text-[#4A3D36] tabular-nums">
                                {ing.qty || '-'}
                              </td>
                              {isFull && (
                                <td className="py-2 px-2.5 text-right tabular-nums text-[#231A16]">
                                  {formatRp(Number(ing.cost) || 0)}
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  {/* Tabel Kemasan */}
                  {r.packing.length > 0 && (
                    <div className="recipe-print-avoid-break space-y-2">
                      <h3 className="font-display text-base font-semibold text-[#231A16]">
                        Kemasan &amp; Packing
                      </h3>
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#EAE0D2] bg-[#F7F1E7] text-[#4A3D36]">
                            <th className="py-2 px-2.5 font-semibold">Item Kemasan</th>
                            <th className="py-2 px-2.5 font-semibold w-32">Jumlah</th>
                            {isFull && (
                              <th className="py-2 px-2.5 font-semibold w-28 text-right">Biaya</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F3ECE1]">
                          {r.packing.map((pack, pIdx) => (
                            <tr key={`p-pack-${r.id}-${pIdx}`}>
                              <td className="py-2 px-2.5 text-[#231A16]">{pack.name}</td>
                              <td className="py-2 px-2.5 text-[#4A3D36] tabular-nums">
                                {pack.qty || '-'}
                              </td>
                              {isFull && (
                                <td className="py-2 px-2.5 text-right tabular-nums text-[#231A16]">
                                  {formatRp(Number(pack.cost) || 0)}
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Jadwal Waktu (Versi Dapur tanpa harga) atau Rincian Biaya Pengolahan & HPP */}
                  {isFull ? (
                    <>
                      {s.resolvedProduction.length > 0 && (
                        <div className="recipe-print-avoid-break space-y-2">
                          <h3 className="font-display text-base font-semibold text-[#231A16]">
                            Biaya Pengolahan &amp; Durasi
                          </h3>
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-[#EAE0D2] bg-[#F7F1E7] text-[#4A3D36]">
                                <th className="py-2 px-2.5 font-semibold">Tahap</th>
                                <th className="py-2 px-2.5 font-semibold">Komponen</th>
                                <th className="py-2 px-2.5 font-semibold w-20">Tipe</th>
                                <th className="py-2 px-2.5 font-semibold w-20 text-right">Durasi</th>
                                <th className="py-2 px-2.5 font-semibold w-24 text-right">Tarif/Tetap</th>
                                <th className="py-2 px-2.5 font-semibold w-24 text-right">Biaya</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F3ECE1]">
                              {s.resolvedProduction.map((p, pIdx) => (
                                <tr key={`p-prod-${r.id}-${pIdx}`}>
                                  <td className="py-2 px-2.5 text-[#6B5B53]">{p.stage || '-'}</td>
                                  <td className="py-2 px-2.5 text-[#231A16]">{p.name}</td>
                                  <td className="py-2 px-2.5 text-[#6B5B53]">
                                    {p.costType === 'hourly' ? 'Tarif/Jam' : 'Tetap'}
                                  </td>
                                  <td className="py-2 px-2.5 text-right tabular-nums text-[#4A3D36]">
                                    {p.costType === 'hourly' ? `${p.minutes} mnt` : '-'}
                                  </td>
                                  <td className="py-2 px-2.5 text-right tabular-nums text-[#4A3D36]">
                                    {formatRp(p.rateOrCost)}
                                  </td>
                                  <td className="py-2 px-2.5 text-right font-semibold tabular-nums text-[#231A16]">
                                    {formatRp(p.actualCost)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      <div className="recipe-print-avoid-break bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-4 space-y-2 text-xs">
                        <h3 className="font-display text-base font-semibold text-[#231A16]">
                          Ringkasan Modal &amp; Harga Jual
                        </h3>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 tabular-nums pt-1">
                          <div>
                            <p className="text-[#6B5B53]">Bahan Baku</p>
                            <p className="font-semibold text-[#231A16]">
                              {formatRp(s.subIngredients)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#6B5B53]">Kemasan</p>
                            <p className="font-semibold text-[#231A16]">
                              {formatRp(s.subPacking)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#6B5B53]">
                              Pengolahan ({s.hasTimedRow ? formatDurationLabel(s.totalMinutes) : 'tetap'})
                            </p>
                            <p className="font-semibold text-[#231A16]">
                              {formatRp(s.subProduction)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#6B5B53]">Total Modal Batch</p>
                            <p className="font-bold text-[#9C5312]">{formatRp(s.totalBatch)}</p>
                          </div>
                          <div>
                            <p className="text-[#6B5B53]">HPP / pcs</p>
                            <p className="font-bold text-[#231A16]">{formatRp(s.hppUnit)}</p>
                          </div>
                          <div>
                            <p className="text-[#6B5B53]">
                              Harga Jual (Margin {r.marginPercent}%)
                            </p>
                            <p className="font-bold text-[#9C5312]">
                              {formatRp(s.recommendedPrice)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </>
                  ) : (
                    s.resolvedProduction.some((p) => p.costType === 'hourly' && p.minutes > 0) && (
                      <div className="recipe-print-avoid-break space-y-2">
                        <h3 className="font-display text-base font-semibold text-[#231A16]">
                          Jadwal Waktu Produksi
                        </h3>
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-[#EAE0D2] bg-[#F7F1E7] text-[#4A3D36]">
                              <th className="py-2 px-2.5 font-semibold w-44">Tahap</th>
                              <th className="py-2 px-2.5 font-semibold">Aktivitas / Komponen</th>
                              <th className="py-2 px-2.5 font-semibold w-28 text-right">Durasi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F3ECE1]">
                            {s.resolvedProduction
                              .filter((p) => p.costType === 'hourly' && p.minutes > 0)
                              .map((p, pIdx) => (
                                <tr key={`p-sched-${r.id}-${pIdx}`}>
                                  <td className="py-2 px-2.5 text-[#6B5B53]">{p.stage || '-'}</td>
                                  <td className="py-2 px-2.5 text-[#231A16]">{p.name}</td>
                                  <td className="py-2 px-2.5 text-right tabular-nums text-[#231A16]">
                                    {p.minutes} mnt
                                  </td>
                                </tr>
                              ))}
                            <tr className="bg-[#FDFBF7] font-semibold">
                              <td className="py-2 px-2.5 text-[#231A16]" colSpan={2}>
                                Total Gabungan Durasi
                              </td>
                              <td className="py-2 px-2.5 text-right tabular-nums text-[#9C5312]">
                                {formatDurationLabel(s.totalMinutes)}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )
                  )}

                  {/* Cara Membuat */}
                  <div className="space-y-2">
                    <h3 className="font-display text-base font-semibold text-[#231A16]">
                      Cara Membuat
                    </h3>
                    {r.instructions.length === 0 ? (
                      <p className="text-xs text-[#6B5B53] italic">
                        Belum ada langkah cara membuat yang ditambahkan.
                      </p>
                    ) : (
                      <ol className="space-y-2 text-xs text-[#231A16]">
                        {r.instructions.map((step, sIdx) => (
                          <li
                            key={`p-step-${r.id}-${sIdx}`}
                            className="recipe-print-avoid-break flex items-start gap-2.5 leading-relaxed"
                          >
                            <span className="font-bold text-[#9C5312] tabular-nums w-5 shrink-0">
                              {sIdx + 1}.
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>

                  {/* Catatan Dapur */}
                  {r.prepNotes.trim() && (
                    <div className="recipe-print-avoid-break bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-3.5 text-xs space-y-1">
                      <p className="font-semibold text-[#231A16]">Catatan Dapur &amp; Tips</p>
                      <p className="text-[#4A3D36] whitespace-pre-line leading-relaxed">
                        {r.prepNotes.trim()}
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[75] bg-[#231A16]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white border border-[#EAE0D2] rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-xl max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#231A16]">
              Unduh Kumpulan Resep ({orderedRecipes.length})
            </h3>
            <p className="text-xs text-[#6B5B53] mt-0.5">
              Pilih mode konten, atur urutan, lalu unduh sebagai PDF, Excel, atau Word.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#6B5B53] hover:text-[#231A16] cursor-pointer"
            aria-label="Tutup dialog ekspor resep"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          <div>
            <label htmlFor="export-book-title" className="block text-xs font-semibold text-[#4A3D36] mb-1.5">
              Judul Buku / Koleksi Resep
            </label>
            <input
              id="export-book-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`Koleksi Resep ${storeName}`}
              className="w-full rounded-xl border border-[#E2D6C5] bg-[#FDFBF7] px-3.5 py-2 text-sm text-[#231A16] outline-none focus:border-[#C26D1F]"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#4A3D36]">Pilihan Isi Dokumen</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label
                className={`rounded-xl border p-3 text-xs cursor-pointer transition-colors ${
                  mode === 'kitchen'
                    ? 'border-[#C26D1F] bg-amber-50/60 text-[#231A16]'
                    : 'border-[#EAE0D2] bg-white text-[#4A3D36] hover:bg-[#FDFBF7]'
                }`}
              >
                <input
                  type="radio"
                  name="recipe-export-mode"
                  checked={mode === 'kitchen'}
                  onChange={() => setMode('kitchen')}
                  className="sr-only"
                />
                <span className="block font-semibold">Versi Dapur</span>
                <span className="block text-[11px] text-[#6B5B53] mt-0.5 leading-relaxed">
                  Hanya bahan, takaran, kemasan &amp; cara membuat (tanpa HPP/harga).
                </span>
              </label>

              <label
                className={`rounded-xl border p-3 text-xs cursor-pointer transition-colors ${
                  mode === 'full_hpp'
                    ? 'border-[#C26D1F] bg-amber-50/60 text-[#231A16]'
                    : 'border-[#EAE0D2] bg-white text-[#4A3D36] hover:bg-[#FDFBF7]'
                }`}
              >
                <input
                  type="radio"
                  name="recipe-export-mode"
                  checked={mode === 'full_hpp'}
                  onChange={() => setMode('full_hpp')}
                  className="sr-only"
                />
                <span className="block font-semibold">Versi Lengkap HPP</span>
                <span className="block text-[11px] text-[#6B5B53] mt-0.5 leading-relaxed">
                  Termasuk biaya bahan, pengolahan, HPP/pcs, margin &amp; harga jual.
                </span>
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#4A3D36]">
              Urutan Resep dalam Buku ({orderedRecipes.length})
            </p>
            <div className="border border-[#EAE0D2] rounded-xl divide-y divide-[#F3ECE1] max-h-48 overflow-y-auto">
              {orderedRecipes.map((r, idx) => (
                <div
                  key={`ord-${r.id}`}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-white"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="font-mono text-[#6B5B53] w-5 shrink-0 tabular-nums">
                      {idx + 1}.
                    </span>
                    <span className="font-medium text-[#231A16] truncate">{r.name}</span>
                  </div>
                  {orderedRecipes.length > 1 && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        className="p-1 rounded-md border border-[#EAE0D2] text-[#6B5B53] hover:text-[#231A16] disabled:opacity-35 cursor-pointer"
                        aria-label={`Naikkan ${r.name}`}
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === orderedRecipes.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        className="p-1 rounded-md border border-[#EAE0D2] text-[#6B5B53] hover:text-[#231A16] disabled:opacity-35 cursor-pointer"
                        aria-label={`Turunkan ${r.name}`}
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-[#F3ECE1] space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="py-2.5 px-3 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Buku PDF
            </button>
            <button
              type="button"
              disabled={busyFormat !== null}
              onClick={handleExcel}
              className="py-2.5 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {busyFormat === 'excel' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5" />
              )}
              Excel (.xlsx)
            </button>
            <button
              type="button"
              disabled={busyFormat !== null}
              onClick={handleWord}
              className="py-2.5 px-3 rounded-xl bg-[#C26D1F] hover:bg-[#9C5312] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {busyFormat === 'word' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5" />
              )}
              Word (.docx)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
