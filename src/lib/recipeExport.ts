import * as XLSX from 'xlsx';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import type { HppProductionCostType, HppProductionRow, HppRecipe } from '../types';
import { formatRp } from './format';

export interface ResolvedProductionRow {
  name: string;
  stage: string;
  costType: HppProductionCostType;
  minutes: number;
  rateOrCost: number;
  actualCost: number;
}

export function resolveProductionRow(
  row: HppProductionRow,
  legacyIsTimerMode: boolean,
  legacyProdMinutes: number
): ResolvedProductionRow {
  const costType: HppProductionCostType =
    row.costType === 'fixed' || row.costType === 'hourly'
      ? row.costType
      : legacyIsTimerMode
        ? 'hourly'
        : 'fixed';
  const rawMinutes =
    typeof row.minutes === 'number' && Number.isFinite(row.minutes)
      ? row.minutes
      : costType === 'hourly'
        ? Number(legacyProdMinutes) || 0
        : 0;
  const minutes = Math.max(0, Math.min(10000, Math.round(rawMinutes)));
  const rateOrCost = Math.max(0, Number(row.rateOrCost) || 0);
  const actualCost = costType === 'hourly' ? (minutes / 60) * rateOrCost : rateOrCost;
  return {
    name: String(row.name || '').trim() || 'Komponen Biaya',
    stage: typeof row.stage === 'string' ? row.stage.trim().slice(0, 40) : '',
    costType,
    minutes,
    rateOrCost,
    actualCost,
  };
}

export function resolveProductionRows(
  rows: HppProductionRow[] | undefined,
  legacyIsTimerMode: boolean,
  legacyProdMinutes: number
): ResolvedProductionRow[] {
  if (!Array.isArray(rows)) return [];
  return rows.map((r) => resolveProductionRow(r, legacyIsTimerMode, legacyProdMinutes));
}

export function computeTotalProductionMinutes(
  rows: ResolvedProductionRow[]
): number {
  return rows.reduce(
    (sum, r) => (r.costType === 'hourly' ? sum + r.minutes : sum),
    0
  );
}

export function formatDurationLabel(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe === 0) return '0 menit';
  if (safe < 60) return `${safe} menit`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m === 0 ? `${h} jam` : `${h} jam ${m} menit`;
}

export function formatDurationShort(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe === 0) return '0 mnt';
  if (safe < 60) return `${safe} mnt`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m === 0 ? `${h} jam` : `${h}j ${m}m`;
}

export type RecipeExportMode = 'kitchen' | 'full_hpp';

export interface RecipeExportOptions {
  title: string;
  storeName: string;
  mode: RecipeExportMode;
  recipes: HppRecipe[];
}

function safeFileSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || 'koleksi-resep';
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function getRecipeStatusLabel(status: HppRecipe['status']): string {
  return status === 'dibuat' ? 'Sudah Dibuat' : 'Akan Dibuat';
}

export function computeRecipeSummary(recipe: HppRecipe) {
  const resolvedProduction = resolveProductionRows(
    recipe.production,
    Boolean(recipe.isTimerMode),
    Number(recipe.prodMinutes) || 0
  );
  const totalMinutes = computeTotalProductionMinutes(resolvedProduction);
  const hasTimedRow = resolvedProduction.some((r) => r.costType === 'hourly');
  const subIngredients =
    typeof recipe.subIngredients === 'number'
      ? recipe.subIngredients
      : recipe.ingredients.reduce((s, r) => s + (Number(r.cost) || 0), 0);
  const subPacking =
    typeof recipe.subPacking === 'number'
      ? recipe.subPacking
      : recipe.packing.reduce((s, r) => s + (Number(r.cost) || 0), 0);
  const subProduction =
    typeof recipe.subProduction === 'number'
      ? recipe.subProduction
      : resolvedProduction.reduce((s, r) => s + r.actualCost, 0);
  const totalBatch = subIngredients + subPacking + subProduction;
  const safeYield = Math.max(1, Number(recipe.yieldQty) || 1);
  const hppUnit = Math.round(totalBatch / safeYield);
  const rawRec = hppUnit * (1 + (Number(recipe.marginPercent) || 0) / 100);
  const recommendedPrice = Math.ceil(rawRec / 500) * 500;
  const profitUnit = recommendedPrice - hppUnit;
  return {
    subIngredients,
    subPacking,
    subProduction,
    totalBatch,
    hppUnit,
    recommendedPrice,
    profitUnit,
    resolvedProduction,
    totalMinutes,
    hasTimedRow,
  };
}

export function exportRecipesToExcel(options: RecipeExportOptions) {
  const { title, storeName, mode, recipes } = options;
  const isFull = mode === 'full_hpp';
  const wb = XLSX.utils.book_new();

  // Sheet 1: Ringkasan Resep
  const summaryRows = recipes.map((r, idx) => {
    const s = computeRecipeSummary(r);
    const base: Record<string, string | number> = {
      No: idx + 1,
      'Nama Resep': r.name,
      Kategori: r.category,
      Status: getRecipeStatusLabel(r.status),
      'Hasil per Batch (pcs)': r.yieldQty,
      'Total Durasi (mnt)': s.totalMinutes,
      'Ringkasan Durasi': s.hasTimedRow ? formatDurationLabel(s.totalMinutes) : 'Biaya Tetap',
      'Jumlah Bahan': r.ingredients.length,
      'Jumlah Kemasan': r.packing.length,
      'Jumlah Langkah': r.instructions.length,
    };
    if (isFull) {
      base['Subtotal Bahan (Rp)'] = Math.round(s.subIngredients);
      base['Subtotal Kemasan (Rp)'] = Math.round(s.subPacking);
      base['Subtotal Pengolahan (Rp)'] = Math.round(s.subProduction);
      base['Total Modal Batch (Rp)'] = Math.round(s.totalBatch);
      base['HPP / pcs (Rp)'] = Math.round(s.hppUnit);
      base['Target Margin (%)'] = r.marginPercent;
      base['Rekomendasi Harga Jual (Rp)'] = Math.round(s.recommendedPrice);
      base['Est. Laba / pcs (Rp)'] = Math.round(s.profitUnit);
    }
    return base;
  });

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = isFull
    ? [
        { wch: 5 },
        { wch: 28 },
        { wch: 14 },
        { wch: 14 },
        { wch: 18 },
        { wch: 18 },
        { wch: 18 },
        { wch: 14 },
        { wch: 14 },
        { wch: 14 },
        { wch: 18 },
        { wch: 18 },
        { wch: 20 },
        { wch: 20 },
        { wch: 16 },
        { wch: 16 },
        { wch: 24 },
        { wch: 18 },
      ]
    : [
        { wch: 5 },
        { wch: 30 },
        { wch: 16 },
        { wch: 15 },
        { wch: 20 },
        { wch: 20 },
        { wch: 18 },
        { wch: 14 },
        { wch: 14 },
        { wch: 14 },
      ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan Resep');

  // Sheet 2: Bahan & Kemasan
  const materialRows: Array<Record<string, string | number>> = [];
  recipes.forEach((r) => {
    r.ingredients.forEach((ing) => {
      const row: Record<string, string | number> = {
        'Nama Resep': r.name,
        Kategori: r.category,
        Jenis: 'Bahan Baku',
        'Nama Item': ing.name,
        Takaran: ing.qty || '-',
      };
      if (isFull) row['Biaya (Rp)'] = Math.round(Number(ing.cost) || 0);
      materialRows.push(row);
    });
    r.packing.forEach((pack) => {
      const row: Record<string, string | number> = {
        'Nama Resep': r.name,
        Kategori: r.category,
        Jenis: 'Kemasan',
        'Nama Item': pack.name,
        Takaran: pack.qty || '-',
      };
      if (isFull) row['Biaya (Rp)'] = Math.round(Number(pack.cost) || 0);
      materialRows.push(row);
    });
  });

  if (materialRows.length > 0) {
    const wsMaterials = XLSX.utils.json_to_sheet(materialRows);
    wsMaterials['!cols'] = isFull
      ? [{ wch: 28 }, { wch: 14 }, { wch: 14 }, { wch: 30 }, { wch: 16 }, { wch: 16 }]
      : [{ wch: 28 }, { wch: 14 }, { wch: 14 }, { wch: 32 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, wsMaterials, 'Bahan & Kemasan');
  }

  // Sheet 3: Biaya Pengolahan (Full HPP) atau Jadwal Waktu (Versi Dapur tanpa harga)
  if (isFull) {
    const prodRows: Array<Record<string, string | number>> = [];
    recipes.forEach((r) => {
      const s = computeRecipeSummary(r);
      s.resolvedProduction.forEach((p) => {
        prodRows.push({
          'Nama Resep': r.name,
          Tahap: p.stage || '-',
          Komponen: p.name,
          'Tipe Biaya': p.costType === 'hourly' ? 'Tarif / Jam' : 'Biaya Tetap',
          'Durasi (mnt)': p.costType === 'hourly' ? p.minutes : 0,
          'Tarif / Biaya Tetap (Rp)': Math.round(p.rateOrCost),
          'Biaya Aktual (Rp)': Math.round(p.actualCost),
        });
      });
    });
    if (prodRows.length > 0) {
      const wsProd = XLSX.utils.json_to_sheet(prodRows);
      wsProd['!cols'] = [
        { wch: 28 },
        { wch: 22 },
        { wch: 28 },
        { wch: 15 },
        { wch: 14 },
        { wch: 22 },
        { wch: 18 },
      ];
      XLSX.utils.book_append_sheet(wb, wsProd, 'Biaya Pengolahan');
    }
  } else {
    const scheduleRows: Array<Record<string, string | number>> = [];
    recipes.forEach((r) => {
      const s = computeRecipeSummary(r);
      s.resolvedProduction
        .filter((p) => p.costType === 'hourly' && (p.minutes > 0 || p.stage))
        .forEach((p) => {
          scheduleRows.push({
            'Nama Resep': r.name,
            Tahap: p.stage || '-',
            'Aktivitas / Komponen': p.name,
            'Durasi (mnt)': p.minutes,
          });
        });
    });
    if (scheduleRows.length > 0) {
      const wsSched = XLSX.utils.json_to_sheet(scheduleRows);
      wsSched['!cols'] = [{ wch: 28 }, { wch: 22 }, { wch: 32 }, { wch: 14 }];
      XLSX.utils.book_append_sheet(wb, wsSched, 'Jadwal Waktu');
    }
  }

  // Sheet 4: Cara Membuat & Catatan Dapur
  const stepRows: Array<Record<string, string | number>> = [];
  recipes.forEach((r) => {
    if (r.instructions.length === 0) {
      stepRows.push({
        'Nama Resep': r.name,
        Kategori: r.category,
        'No. Langkah': '-',
        'Cara Membuat / Catatan': '(Belum ada langkah cara membuat)',
      });
    } else {
      r.instructions.forEach((step, idx) => {
        stepRows.push({
          'Nama Resep': r.name,
          Kategori: r.category,
          'No. Langkah': idx + 1,
          'Cara Membuat / Catatan': step,
        });
      });
    }
    if (r.prepNotes.trim()) {
      stepRows.push({
        'Nama Resep': r.name,
        Kategori: r.category,
        'No. Langkah': 'Catatan',
        'Cara Membuat / Catatan': r.prepNotes.trim(),
      });
    }
  });

  const wsSteps = XLSX.utils.json_to_sheet(stepRows);
  wsSteps['!cols'] = [{ wch: 28 }, { wch: 14 }, { wch: 14 }, { wch: 70 }];
  XLSX.utils.book_append_sheet(wb, wsSteps, 'Cara Membuat');

  wb.Props = {
    Title: title,
    Author: storeName,
    Subject: isFull ? 'Koleksi Resep Lengkap HPP' : 'Buku Resep Versi Dapur',
    CreatedDate: new Date(),
  };

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const dateStamp = new Date().toISOString().slice(0, 10);
  const modeSuffix = isFull ? 'lengkap-hpp' : 'versi-dapur';
  triggerBlobDownload(blob, `${safeFileSlug(title)}-${modeSuffix}-${dateStamp}.xlsx`);
}

const HAIRLINE_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 4, color: 'EAE0D2' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'EAE0D2' },
  left: { style: BorderStyle.SINGLE, size: 4, color: 'EAE0D2' },
  right: { style: BorderStyle.SINGLE, size: 4, color: 'EAE0D2' },
};

function makeCell(
  text: string,
  opts?: { bold?: boolean; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; shade?: string; color?: string; widthPct?: number }
): TableCell {
  return new TableCell({
    borders: HAIRLINE_BORDER,
    shading: opts?.shade ? { type: ShadingType.CLEAR, fill: opts.shade } : undefined,
    width: opts?.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
    margins: { top: 80, bottom: 80, left: 110, right: 110 },
    children: [
      new Paragraph({
        alignment: opts?.align ?? AlignmentType.LEFT,
        children: [
          new TextRun({
            text,
            bold: Boolean(opts?.bold),
            color: opts?.color ?? '231A16',
            size: 19,
            font: 'Calibri',
          }),
        ],
      }),
    ],
  });
}

export async function exportRecipesToWord(options: RecipeExportOptions) {
  const { title, storeName, mode, recipes } = options;
  const isFull = mode === 'full_hpp';
  const dateStr = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const children: Array<Paragraph | Table> = [];

  // Sampul / Header Dokumen
  children.push(
    new Paragraph({
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: storeName.toUpperCase(),
          bold: true,
          color: '9C5312',
          size: 20,
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      heading: HeadingLevel.TITLE,
      spacing: { after: 140 },
      children: [
        new TextRun({
          text: title,
          bold: true,
          color: '231A16',
          size: 48,
          font: 'Georgia',
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 320 },
      children: [
        new TextRun({
          text: `${isFull ? 'Versi Lengkap dengan Modal & HPP' : 'Versi Dapur (Tanpa Rincian Harga & HPP)'}  ·  ${recipes.length} Resep  ·  Diunduh ${dateStr}`,
          color: '6B5B53',
          size: 20,
          font: 'Calibri',
        }),
      ],
    })
  );

  // Daftar Isi
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 120, after: 140 },
      children: [
        new TextRun({
          text: 'Daftar Isi Resep',
          bold: true,
          color: '231A16',
          size: 28,
          font: 'Georgia',
        }),
      ],
    })
  );

  const tocHeaderCells = [
    makeCell('No', { bold: true, shade: 'F7F1E7', widthPct: 7, align: AlignmentType.CENTER }),
    makeCell('Nama Resep', { bold: true, shade: 'F7F1E7', widthPct: isFull ? 35 : 48 }),
    makeCell('Kategori', { bold: true, shade: 'F7F1E7', widthPct: 16 }),
    makeCell('Status', { bold: true, shade: 'F7F1E7', widthPct: 15 }),
    makeCell('Batch', { bold: true, shade: 'F7F1E7', widthPct: isFull ? 11 : 14, align: AlignmentType.RIGHT }),
  ];
  if (isFull) {
    tocHeaderCells.push(
      makeCell('Harga Jual', { bold: true, shade: 'F7F1E7', widthPct: 16, align: AlignmentType.RIGHT })
    );
  }

  const tocRows: TableRow[] = [new TableRow({ children: tocHeaderCells })];
  recipes.forEach((r, idx) => {
    const s = computeRecipeSummary(r);
    const rowCells = [
      makeCell(String(idx + 1), { align: AlignmentType.CENTER }),
      makeCell(r.name, { bold: true }),
      makeCell(r.category),
      makeCell(getRecipeStatusLabel(r.status)),
      makeCell(`${r.yieldQty} pcs`, { align: AlignmentType.RIGHT }),
    ];
    if (isFull) {
      rowCells.push(makeCell(formatRp(s.recommendedPrice), { align: AlignmentType.RIGHT }));
    }
    tocRows.push(new TableRow({ children: rowCells }));
  });

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: tocRows,
    })
  );

  // Halaman per Resep
  recipes.forEach((r, idx) => {
    const s = computeRecipeSummary(r);
    children.push(
      new Paragraph({
        pageBreakBefore: true,
        spacing: { after: 80 },
        children: [
          new TextRun({
            text: `RESEP ${idx + 1} OF ${recipes.length}  ·  ${r.category.toUpperCase()}`,
            color: '9C5312',
            bold: true,
            size: 17,
            font: 'Calibri',
          }),
        ],
      }),
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { after: 80 },
        children: [
          new TextRun({
            text: r.name,
            bold: true,
            color: '231A16',
            size: 36,
            font: 'Georgia',
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 200 },
        children: [
          new TextRun({
            text: `Status: ${getRecipeStatusLabel(r.status)}  ·  Hasil: ${r.yieldQty} pcs / batch  ·  Total Durasi: ${s.hasTimedRow ? formatDurationLabel(s.totalMinutes) : 'Manual'}`,
            color: '6B5B53',
            size: 19,
            font: 'Calibri',
          }),
        ],
      })
    );

    // Bahan Baku
    children.push(
      new Paragraph({
        spacing: { before: 120, after: 80 },
        children: [
          new TextRun({
            text: 'Bahan Baku',
            bold: true,
            color: '231A16',
            size: 23,
            font: 'Georgia',
          }),
        ],
      })
    );

    if (r.ingredients.length === 0) {
      children.push(
        new Paragraph({
          spacing: { after: 120 },
          children: [new TextRun({ text: 'Belum ada daftar bahan baku.', color: '6B5B53', italics: true, size: 19 })],
        })
      );
    } else {
      const ingRows: TableRow[] = [
        new TableRow({
          children: [
            makeCell('Nama Bahan', { bold: true, shade: 'F7F1E7', widthPct: isFull ? 54 : 68 }),
            makeCell('Takaran', { bold: true, shade: 'F7F1E7', widthPct: isFull ? 24 : 32 }),
            ...(isFull
              ? [makeCell('Biaya', { bold: true, shade: 'F7F1E7', widthPct: 22, align: AlignmentType.RIGHT })]
              : []),
          ],
        }),
      ];
      r.ingredients.forEach((ing) => {
        ingRows.push(
          new TableRow({
            children: [
              makeCell(ing.name),
              makeCell(ing.qty || '-'),
              ...(isFull
                ? [makeCell(formatRp(Number(ing.cost) || 0), { align: AlignmentType.RIGHT })]
                : []),
            ],
          })
        );
      });
      children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: ingRows }));
    }

    // Kemasan
    if (r.packing.length > 0) {
      children.push(
        new Paragraph({
          spacing: { before: 200, after: 80 },
          children: [
            new TextRun({
              text: 'Kemasan & Packing',
              bold: true,
              color: '231A16',
              size: 23,
              font: 'Georgia',
            }),
          ],
        })
      );
      const packRows: TableRow[] = [
        new TableRow({
          children: [
            makeCell('Item Kemasan', { bold: true, shade: 'F7F1E7', widthPct: isFull ? 54 : 68 }),
            makeCell('Jumlah', { bold: true, shade: 'F7F1E7', widthPct: isFull ? 24 : 32 }),
            ...(isFull
              ? [makeCell('Biaya', { bold: true, shade: 'F7F1E7', widthPct: 22, align: AlignmentType.RIGHT })]
              : []),
          ],
        }),
      ];
      r.packing.forEach((pack) => {
        packRows.push(
          new TableRow({
            children: [
              makeCell(pack.name),
              makeCell(pack.qty || '-'),
              ...(isFull
                ? [makeCell(formatRp(Number(pack.cost) || 0), { align: AlignmentType.RIGHT })]
                : []),
            ],
          })
        );
      });
      children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: packRows }));
    }

    // Jadwal Waktu Dapur (Versi Dapur tanpa harga) atau Rincian Pengolahan & Ringkasan Biaya (Lengkap HPP)
    if (isFull) {
      if (s.resolvedProduction.length > 0) {
        children.push(
          new Paragraph({
            spacing: { before: 200, after: 80 },
            children: [
              new TextRun({
                text: 'Rincian Biaya Pengolahan & Durasi',
                bold: true,
                color: '231A16',
                size: 23,
                font: 'Georgia',
              }),
            ],
          })
        );
        const prodRows: TableRow[] = [
          new TableRow({
            children: [
              makeCell('Tahap', { bold: true, shade: 'F7F1E7', widthPct: 20 }),
              makeCell('Komponen', { bold: true, shade: 'F7F1E7', widthPct: 27 }),
              makeCell('Tipe', { bold: true, shade: 'F7F1E7', widthPct: 14 }),
              makeCell('Durasi', { bold: true, shade: 'F7F1E7', widthPct: 12, align: AlignmentType.RIGHT }),
              makeCell('Tarif / Tetap', { bold: true, shade: 'F7F1E7', widthPct: 14, align: AlignmentType.RIGHT }),
              makeCell('Biaya', { bold: true, shade: 'F7F1E7', widthPct: 13, align: AlignmentType.RIGHT }),
            ],
          }),
        ];
        s.resolvedProduction.forEach((p) => {
          prodRows.push(
            new TableRow({
              children: [
                makeCell(p.stage || '-'),
                makeCell(p.name),
                makeCell(p.costType === 'hourly' ? 'Tarif/Jam' : 'Tetap'),
                makeCell(p.costType === 'hourly' ? `${p.minutes} mnt` : '-', { align: AlignmentType.RIGHT }),
                makeCell(formatRp(p.rateOrCost), { align: AlignmentType.RIGHT }),
                makeCell(formatRp(p.actualCost), { align: AlignmentType.RIGHT }),
              ],
            })
          );
        });
        children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: prodRows }));
      }

      children.push(
        new Paragraph({
          spacing: { before: 220, after: 80 },
          children: [
            new TextRun({
              text: 'Ringkasan Modal & Harga Jual',
              bold: true,
              color: '231A16',
              size: 23,
              font: 'Georgia',
            }),
          ],
        })
      );
      const costRows: TableRow[] = [
        new TableRow({
          children: [
            makeCell('Subtotal Bahan Baku', { shade: 'FDFBF7', widthPct: 65 }),
            makeCell(formatRp(s.subIngredients), { shade: 'FDFBF7', widthPct: 35, align: AlignmentType.RIGHT }),
          ],
        }),
        new TableRow({
          children: [
            makeCell('Subtotal Packing & Kemasan', { shade: 'FDFBF7' }),
            makeCell(formatRp(s.subPacking), { shade: 'FDFBF7', align: AlignmentType.RIGHT }),
          ],
        }),
        new TableRow({
          children: [
            makeCell(
              `Biaya Pengolahan (${s.hasTimedRow ? `Total ${formatDurationLabel(s.totalMinutes)}` : 'biaya tetap'})`,
              { shade: 'FDFBF7' }
            ),
            makeCell(formatRp(s.subProduction), { shade: 'FDFBF7', align: AlignmentType.RIGHT }),
          ],
        }),
        new TableRow({
          children: [
            makeCell('Total Modal 1 Batch', { bold: true, shade: 'F7F1E7' }),
            makeCell(formatRp(s.totalBatch), { bold: true, shade: 'F7F1E7', align: AlignmentType.RIGHT, color: '9C5312' }),
          ],
        }),
        new TableRow({
          children: [
            makeCell(`HPP per pcs (${r.yieldQty} pcs)`, { bold: true }),
            makeCell(formatRp(s.hppUnit), { bold: true, align: AlignmentType.RIGHT }),
          ],
        }),
        new TableRow({
          children: [
            makeCell(`Rekomendasi Harga Jual (Margin ${r.marginPercent}%)`, { bold: true, shade: 'F7F1E7' }),
            makeCell(formatRp(s.recommendedPrice), { bold: true, shade: 'F7F1E7', align: AlignmentType.RIGHT, color: '9C5312' }),
          ],
        }),
      ];
      children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: costRows }));
    } else {
      const timedRows = s.resolvedProduction.filter((p) => p.costType === 'hourly' && p.minutes > 0);
      if (timedRows.length > 0) {
        children.push(
          new Paragraph({
            spacing: { before: 200, after: 80 },
            children: [
              new TextRun({
                text: 'Jadwal Waktu Produksi',
                bold: true,
                color: '231A16',
                size: 23,
                font: 'Georgia',
              }),
            ],
          })
        );
        const schedRows: TableRow[] = [
          new TableRow({
            children: [
              makeCell('Tahap', { bold: true, shade: 'F7F1E7', widthPct: 32 }),
              makeCell('Aktivitas / Komponen', { bold: true, shade: 'F7F1E7', widthPct: 48 }),
              makeCell('Durasi', { bold: true, shade: 'F7F1E7', widthPct: 20, align: AlignmentType.RIGHT }),
            ],
          }),
        ];
        timedRows.forEach((p) => {
          schedRows.push(
            new TableRow({
              children: [
                makeCell(p.stage || '-'),
                makeCell(p.name),
                makeCell(`${p.minutes} mnt`, { align: AlignmentType.RIGHT }),
              ],
            })
          );
        });
        schedRows.push(
          new TableRow({
            children: [
              makeCell('Total Gabungan', { bold: true, shade: 'FDFBF7' }),
              makeCell('', { shade: 'FDFBF7' }),
              makeCell(formatDurationLabel(s.totalMinutes), { bold: true, shade: 'FDFBF7', align: AlignmentType.RIGHT }),
            ],
          })
        );
        children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: schedRows }));
      }
    }

    // Cara Membuat
    children.push(
      new Paragraph({
        spacing: { before: 240, after: 100 },
        children: [
          new TextRun({
            text: 'Cara Membuat',
            bold: true,
            color: '231A16',
            size: 23,
            font: 'Georgia',
          }),
        ],
      })
    );

    if (r.instructions.length === 0) {
      children.push(
        new Paragraph({
          spacing: { after: 120 },
          children: [
            new TextRun({
              text: 'Belum ada langkah cara membuat yang ditambahkan.',
              color: '6B5B53',
              italics: true,
              size: 19,
            }),
          ],
        })
      );
    } else {
      r.instructions.forEach((step, sIdx) => {
        children.push(
          new Paragraph({
            spacing: { after: 90 },
            children: [
              new TextRun({
                text: `${sIdx + 1}.  `,
                bold: true,
                color: '9C5312',
                size: 20,
                font: 'Calibri',
              }),
              new TextRun({
                text: step,
                color: '231A16',
                size: 20,
                font: 'Calibri',
              }),
            ],
          })
        );
      });
    }

    // Catatan Dapur
    if (r.prepNotes.trim()) {
      children.push(
        new Paragraph({
          spacing: { before: 180, after: 60 },
          children: [
            new TextRun({
              text: 'Catatan Dapur & Tips',
              bold: true,
              color: '231A16',
              size: 21,
              font: 'Georgia',
            }),
          ],
        }),
        new Paragraph({
          spacing: { after: 120 },
          shading: { type: ShadingType.CLEAR, fill: 'FDFBF7' },
          children: [
            new TextRun({
              text: r.prepNotes.trim(),
              color: '4A3D36',
              size: 19,
              font: 'Calibri',
            }),
          ],
        })
      );
    }
  });

  const doc = new Document({
    creator: storeName,
    title,
    description: isFull ? 'Buku Resep Lengkap HPP' : 'Buku Resep Versi Dapur',
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const modeSuffix = isFull ? 'lengkap-hpp' : 'versi-dapur';
  triggerBlobDownload(blob, `${safeFileSlug(title)}-${modeSuffix}-${dateStamp}.docx`);
}
