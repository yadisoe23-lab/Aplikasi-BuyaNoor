import { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Trash2,
  Eye,
  EyeOff,
  ArrowUpDown,
  Package,
  Boxes,
  X,
  Upload,
  Link2,
  Image as ImageIcon,
  Pencil,
  Tags,
  Calendar,
  FileSpreadsheet,
  Loader2,
} from 'lucide-react';
import type {
  BmhpItem,
  BmhpMovement,
  BmhpReason,
  BmhpType,
  ProductCategory,
  ProductCost,
  PublicProduct,
  StockSubTab,
} from '../types';
import { formatDateTime, formatRp, toDateObj } from '../lib/format';
import { ProductImage } from '../components/ProductImage';
import { getDefaultImageByCategory, PRODUCT_IMAGE_PRESETS } from '../data/assets';
import { compressProductImage } from '../lib/image';
import { useToast } from '../components/ToastProvider';
import {
  BMHP_SORT_OPTIONS,
  PRODUCT_SORT_OPTIONS,
  SORT_STORAGE_KEYS,
  matchesBmhpStockFilter,
  matchesProductStockFilter,
  readStoredSort,
  sortBmhpItems,
  sortProducts,
  writeStoredSort,
  type BmhpSortKey,
  type ProductSortKey,
  type StockStatusFilter,
} from '../lib/catalogSort';

type PhotoSourceMode = 'upload' | 'url' | 'preset';

interface ProductPhotoPickerProps {
  value: string;
  category: ProductCategory;
  name: string;
  onChange: (nextUrl: string) => void;
}

function ProductPhotoPicker({ value, category, name, onChange }: ProductPhotoPickerProps) {
  const { showToast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const detectMode = (url: string): PhotoSourceMode => {
    if (url.startsWith('data:image/')) return 'upload';
    if (PRODUCT_IMAGE_PRESETS.some((p) => p.url === url)) return 'preset';
    if (/^https?:\/\//i.test(url)) return 'url';
    return 'upload';
  };

  const [mode, setMode] = useState<PhotoSourceMode>(() => detectMode(value));
  const [compressing, setCompressing] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Pilih file gambar (JPG, PNG, atau WebP).', 'error');
      return;
    }
    setCompressing(true);
    try {
      const compressed = await compressProductImage(file);
      onChange(compressed);
      setMode('upload');
      showToast('Foto produk berhasil dikompres dan siap disimpan.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses foto produk.', 'error');
    } finally {
      setCompressing(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#231A16]">Foto Produk</span>
        <div className="inline-flex p-0.5 bg-white border border-[#EAE0D2] rounded-lg text-[11px]">
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
              mode === 'upload' ? 'bg-[#231A16] text-white' : 'text-[#6B5B53] hover:text-[#231A16]'
            }`}
          >
            <Upload className="w-3 h-3" />
            Upload
          </button>
          <button
            type="button"
            onClick={() => setMode('url')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
              mode === 'url' ? 'bg-[#231A16] text-white' : 'text-[#6B5B53] hover:text-[#231A16]'
            }`}
          >
            <Link2 className="w-3 h-3" />
            URL
          </button>
          <button
            type="button"
            onClick={() => setMode('preset')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
              mode === 'preset' ? 'bg-[#231A16] text-white' : 'text-[#6B5B53] hover:text-[#231A16]'
            }`}
          >
            <ImageIcon className="w-3 h-3" />
            Preset
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <ProductImage
          src={value}
          alt={name || 'Preview foto produk'}
          category={category}
          className="w-20 h-20 rounded-xl border border-[#EAE0D2] shrink-0"
        />

        <div className="flex-1 min-w-0 space-y-2">
          {mode === 'upload' && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={compressing}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#231A16] hover:bg-[#3A2C25] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {compressing ? 'Mengompres...' : 'Pilih Foto dari Perangkat'}
                </button>
                {value && (
                  <button
                    type="button"
                    onClick={() => onChange(getDefaultImageByCategory(category))}
                    className="px-2.5 py-2 rounded-lg border border-[#EAE0D2] bg-white text-[11px] font-medium text-[#6B5B53] hover:text-[#231A16] cursor-pointer"
                  >
                    Pakai Default
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[#6B5B53]">
                Foto otomatis dikompres agar ringan di HP pelanggan dan langsung tayang di Katalog Online.
              </p>
            </>
          )}

          {mode === 'url' && (
            <>
              <input
                type="url"
                value={value.startsWith('data:') ? '' : value}
                onChange={(e) => onChange(e.target.value)}
                placeholder="https://contoh.com/foto-kue.jpg"
                className="w-full rounded-lg border border-[#E2D6C5] bg-white px-3 py-2 text-xs outline-none focus:border-[#C26D1F]"
              />
              <p className="text-[11px] text-[#6B5B53]">
                Tempel URL gambar berakhiran <code>https://</code> dari hosting foto atau Google Drive publik.
              </p>
            </>
          )}

          {mode === 'preset' && (
            <>
              <select
                value={PRODUCT_IMAGE_PRESETS.some((p) => p.url === value) ? value : PRODUCT_IMAGE_PRESETS[0].url}
                onChange={(e) => onChange(e.target.value)}
                className="w-full rounded-lg border border-[#E2D6C5] bg-white px-3 py-2 text-xs outline-none focus:border-[#C26D1F]"
              >
                {PRODUCT_IMAGE_PRESETS.map((preset) => (
                  <option key={preset.url} value={preset.url}>
                    {preset.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-[#6B5B53]">
                Pilih salah satu foto studio bawaan BuyaNoor.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

interface InventoryViewProps {
  subTab: StockSubTab;
  onChangeSubTab: (sub: StockSubTab) => void;
  categories: string[];
  products: PublicProduct[];
  costs: Record<string, ProductCost>;
  bmhpItems: BmhpItem[];
  bmhpMovements: BmhpMovement[];
  onAddCategory: (categoryName: string) => Promise<void>;
  onDeleteCategory: (categoryName: string, moveToCategory: string) => Promise<void>;
  onAddProduct: (payload: {
    name: string;
    category: ProductCategory;
    price: number;
    hpp: number;
    stock: number;
    lowStockThreshold: number;
    description: string;
    imageUrl: string;
  }) => Promise<void>;
  onUpdateProduct: (
    product: PublicProduct,
    payload: {
      name: string;
      category: ProductCategory;
      price: number;
      hpp: number;
      stock: number;
      lowStockThreshold: number;
      description: string;
      imageUrl: string;
    }
  ) => Promise<void>;
  onAdjustProductStock: (product: PublicProduct, delta: number) => Promise<void>;
  onTogglePublish: (product: PublicProduct) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onAddBmhp: (payload: {
    name: string;
    type: BmhpType;
    unit: string;
    stock: number;
    minStock: number;
    unitCost: number;
    supplier: string;
  }) => Promise<void>;
  onAdjustBmhpStock: (payload: {
    item: BmhpItem;
    delta: number;
    reason: BmhpReason;
    note: string;
  }) => Promise<void>;
  onDeleteBmhp: (bmhpId: string) => Promise<void>;
  bmhpLimit?: number;
  isAdminKasir?: boolean;
  onLoadMoreBmhpMovements?: () => void;
  onSyncBmhpToSheets?: (
    movement: BmhpMovement,
    options?: { silent?: boolean }
  ) => Promise<{ ok: boolean; updated: boolean; error?: string; sheet?: string }>;
}

export function InventoryView({
  subTab,
  onChangeSubTab,
  categories,
  products,
  costs,
  bmhpItems,
  bmhpMovements,
  onAddCategory,
  onDeleteCategory,
  onAddProduct,
  onUpdateProduct,
  onAdjustProductStock,
  onTogglePublish,
  onDeleteProduct,
  onAddBmhp,
  onAdjustBmhpStock,
  onDeleteBmhp,
  bmhpLimit = 100,
  isAdminKasir = true,
  onLoadMoreBmhpMovements,
  onSyncBmhpToSheets,
}: InventoryViewProps) {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [bmhpFilter, setBmhpFilter] = useState<'all' | 'bahan' | 'kemasan'>('all');
  const [productStockFilter, setProductStockFilter] = useState<StockStatusFilter>('all');
  const [bmhpStockFilter, setBmhpStockFilter] = useState<StockStatusFilter>('all');
  const [productSort, setProductSort] = useState<ProductSortKey>(() =>
    readStoredSort(
      SORT_STORAGE_KEYS.stockProducts,
      PRODUCT_SORT_OPTIONS.map((o) => o.value),
      'name_asc'
    )
  );
  const [bmhpSort, setBmhpSort] = useState<BmhpSortKey>(() =>
    readStoredSort(
      SORT_STORAGE_KEYS.stockBmhp,
      BMHP_SORT_OPTIONS.map((o) => o.value),
      'name_asc'
    )
  );

  useEffect(() => {
    writeStoredSort(SORT_STORAGE_KEYS.stockProducts, productSort);
  }, [productSort]);

  useEffect(() => {
    writeStoredSort(SORT_STORAGE_KEYS.stockBmhp, bmhpSort);
  }, [bmhpSort]);

  // Panel Kelola Kategori
  const [showCatPanel, setShowCatPanel] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [catBusy, setCatBusy] = useState(false);
  const [deleteCatTarget, setDeleteCatTarget] = useState<string | null>(null);
  const [moveToCategory, setMoveToCategory] = useState<string>('');

  // Form tambah produk jadi
  const [showProdForm, setShowProdForm] = useState(false);
  const [pName, setPName] = useState('');
  const [pCat, setPCat] = useState<ProductCategory>(categories[0] || 'Cookies');
  const [pPrice, setPPrice] = useState(15000);
  const [pHpp, setPHpp] = useState(9000);
  const [pStock, setPStock] = useState(12);
  const [pMin, setPMin] = useState(5);
  const [pDesc, setPDesc] = useState('');
  const [pImg, setPImg] = useState<string>(PRODUCT_IMAGE_PRESETS[0].url);

  // Modal Edit Produk
  const [editTarget, setEditTarget] = useState<PublicProduct | null>(null);
  const [eName, setEName] = useState('');
  const [eCat, setECat] = useState<ProductCategory>(categories[0] || 'Cookies');
  const [ePrice, setEPrice] = useState(0);
  const [eHpp, setEHpp] = useState(0);
  const [eStock, setEStock] = useState(0);
  const [eMin, setEMin] = useState(5);
  const [eDesc, setEDesc] = useState('');
  const [eImg, setEImg] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Form BMHP
  const [showBmhpForm, setShowBmhpForm] = useState(false);
  const [bName, setBName] = useState('');
  const [bType, setBType] = useState<BmhpType>('bahan');
  const [bUnit, setBUnit] = useState('gr');
  const [bStock, setBStock] = useState(500);
  const [bMin, setBMin] = useState(200);
  const [bCost, setBCost] = useState(50);
  const [bSupplier, setBSupplier] = useState('');

  // Modal penyesuaian stok BMHP
  const [adjustTarget, setAdjustTarget] = useState<BmhpItem | null>(null);
  const [adjDelta, setAdjDelta] = useState(100);
  const [adjReason, setAdjReason] = useState<BmhpReason>('restock');
  const [adjNote, setAdjNote] = useState('');

  // Kontrol Riwayat Pergerakan Stok BMHP (Admin & Admin Kasir)
  const [showBmhpLog, setShowBmhpLog] = useState<boolean>(() => {
    try {
      return localStorage.getItem('buyanoor_hide_bmhp_log') !== '1';
    } catch {
      return true;
    }
  });
  const [bmhpTimeFilter, setBmhpTimeFilter] = useState<
    'all' | 'today' | '7d' | '30d' | 'custom'
  >('all');
  const [bmhpStartDate, setBmhpStartDate] = useState('');
  const [bmhpEndDate, setBmhpEndDate] = useState('');
  const [bmhpReasonFilter, setBmhpReasonFilter] = useState<'all' | BmhpReason>('all');
  const [bmhpLogSearch, setBmhpLogSearch] = useState('');
  const [bmhpLogLimit, setBmhpLogLimit] = useState<number | 'all'>(25);
  const [syncingBmhpId, setSyncingBmhpId] = useState<string | null>(null);
  const [bulkSyncingBmhp, setBulkSyncingBmhp] = useState(false);

  const toggleBmhpLog = () => {
    setShowBmhpLog((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('buyanoor_hide_bmhp_log', next ? '0' : '1');
      } catch {
        // Abaikan error penyimpanan lokal
      }
      return next;
    });
  };

  useEffect(() => {
    if (categories.length > 0 && !categories.includes(pCat)) {
      setPCat(categories[0]);
    }
  }, [categories, pCat]);

  const q = search.trim().toLowerCase();
  const filteredProducts = sortProducts(
    products.filter((p) => {
      const matchQ =
        !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
      return matchQ && matchesProductStockFilter(p, productStockFilter);
    }),
    productSort
  );
  const filteredBmhp = sortBmhpItems(
    bmhpItems.filter((b) => {
      const matchType = bmhpFilter === 'all' || b.type === bmhpFilter;
      const matchQ =
        !q ||
        b.name.toLowerCase().includes(q) ||
        b.supplier.toLowerCase().includes(q);
      return matchType && matchQ && matchesBmhpStockFilter(b, bmhpStockFilter);
    }),
    bmhpSort
  );

  const lowProdCount = products.filter((p) => p.stock <= p.lowStockThreshold).length;
  const lowBmhpCount = bmhpItems.filter((b) => b.stock <= b.minStock).length;

  const openEditModal = (p: PublicProduct) => {
    setEditTarget(p);
    setEName(p.name);
    setECat(p.category);
    setEPrice(p.price);
    setEHpp(costs[p.id]?.hpp ?? 0);
    setEStock(p.stock);
    setEMin(p.lowStockThreshold);
    setEDesc(p.description);
    setEImg(p.imageUrl || getDefaultImageByCategory(p.category));
  };

  const submitEditProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || !eName.trim()) return;
    setSavingEdit(true);
    try {
      await onUpdateProduct(editTarget, {
        name: eName.trim(),
        category: eCat,
        price: Math.max(0, Number(ePrice) || 0),
        hpp: Math.max(0, Number(eHpp) || 0),
        stock: Math.max(0, Number(eStock) || 0),
        lowStockThreshold: Math.max(0, Number(eMin) || 0),
        description: eDesc.trim() || `${eName.trim()} fresh homemade dari BuyaNoor.`,
        imageUrl: eImg.trim() || getDefaultImageByCategory(eCat),
      });
      setEditTarget(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAddCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newCatName.trim();
    if (!cleaned) return;
    if (cleaned.length > 40) {
      showToast('Nama kategori maksimal 40 karakter.', 'error');
      return;
    }
    if (categories.some((c) => c.toLowerCase() === cleaned.toLowerCase())) {
      showToast(`Kategori "${cleaned}" sudah tersedia.`, 'info');
      return;
    }
    setCatBusy(true);
    try {
      await onAddCategory(cleaned);
      setNewCatName('');
    } finally {
      setCatBusy(false);
    }
  };

  const handleRequestDeleteCategory = async (cat: string) => {
    if (categories.length <= 1) {
      showToast('Minimal 1 kategori harus tetap tersedia.', 'error');
      return;
    }
    const others = categories.filter((c) => c !== cat);
    const usedCount = products.filter((p) => p.category === cat).length;
    if (usedCount === 0) {
      setCatBusy(true);
      try {
        await onDeleteCategory(cat, others[0]);
      } finally {
        setCatBusy(false);
      }
      return;
    }
    setDeleteCatTarget(cat);
    setMoveToCategory(others[0]);
  };

  const confirmDeleteWithMigration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteCatTarget || !moveToCategory) return;
    setCatBusy(true);
    try {
      await onDeleteCategory(deleteCatTarget, moveToCategory);
      setDeleteCatTarget(null);
    } finally {
      setCatBusy(false);
    }
  };

  const submitProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    await onAddProduct({
      name: pName.trim(),
      category: pCat,
      price: Math.max(0, Number(pPrice) || 0),
      hpp: Math.max(0, Number(pHpp) || 0),
      stock: Math.max(0, Number(pStock) || 0),
      lowStockThreshold: Math.max(0, Number(pMin) || 0),
      description: pDesc.trim() || `${pName.trim()} fresh homemade dari BuyaNoor.`,
      imageUrl: pImg.trim() || getDefaultImageByCategory(pCat),
    });
    setPName('');
    setPDesc('');
    setPImg(getDefaultImageByCategory(pCat));
    setShowProdForm(false);
  };

  const submitBmhp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bName.trim()) return;
    await onAddBmhp({
      name: bName.trim(),
      type: bType,
      unit: bUnit.trim() || 'pcs',
      stock: Math.max(0, Number(bStock) || 0),
      minStock: Math.max(0, Number(bMin) || 0),
      unitCost: Math.max(0, Number(bCost) || 0),
      supplier: bSupplier.trim() || '-',
    });
    setBName('');
    setBSupplier('');
    setShowBmhpForm(false);
  };

  const submitBmhpAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const raw = Math.abs(Number(adjDelta) || 0);
    if (raw === 0) return;
    const signedDelta = adjReason === 'produksi' ? -raw : adjDelta;
    await onAdjustBmhpStock({
      item: adjustTarget,
      delta: signedDelta,
      reason: adjReason,
      note: adjNote.trim() || (adjReason === 'restock' ? 'Pembelian stok baru' : adjReason === 'produksi' ? 'Pemakaian dapur' : 'Koreksi opname'),
    });
    setAdjustTarget(null);
    setAdjNote('');
  };

  const editCategories = categories.includes(eCat) ? categories : [eCat, ...categories];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#9C5312]">Kontrol Ketersediaan &amp; Bahan</p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#231A16] tracking-tight mt-0.5">
            Stok &amp; Inventaris
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {subTab === 'products' && (
            <button
              type="button"
              onClick={() => setShowCatPanel((v) => !v)}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                showCatPanel
                  ? 'bg-[#231A16] border-[#231A16] text-white'
                  : 'bg-white border-[#EAE0D2] hover:bg-[#F7F1E7] text-[#231A16]'
              }`}
            >
              <Tags className="w-3.5 h-3.5" />
              Kelola Kategori ({categories.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => (subTab === 'products' ? setShowProdForm((v) => !v) : setShowBmhpForm((v) => !v))}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C26D1F] hover:bg-[#9C5312] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {subTab === 'products' ? 'Tambah Produk Jadi' : 'Tambah Item BMHP'}
          </button>
        </div>
      </div>

      {/* Sub-Tab Selector: Produk Jadi vs BMHP */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-[#F7F1E7] border border-[#EAE0D2]">
          <button
            type="button"
            onClick={() => onChangeSubTab('products')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              subTab === 'products'
                ? 'bg-white text-[#231A16] shadow-xs'
                : 'text-[#6B5B53] hover:text-[#231A16]'
            }`}
          >
            <Package className="w-4 h-4" />
            Produk Jadi
            <span className="text-xs tabular-nums opacity-75">
              ({products.length}{lowProdCount > 0 ? ` · ${lowProdCount} menipis` : ''})
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSubTab('bmhp')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              subTab === 'bmhp'
                ? 'bg-white text-[#231A16] shadow-xs'
                : 'text-[#6B5B53] hover:text-[#231A16]'
            }`}
          >
            <Boxes className="w-4 h-4" />
            BMHP / Bahan Baku
            <span className="text-xs tabular-nums opacity-75">
              ({bmhpItems.length}{lowBmhpCount > 0 ? ` · ${lowBmhpCount} menipis` : ''})
            </span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative sm:w-56">
            <Search className="w-4 h-4 text-[#8E7D74] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={subTab === 'products' ? 'Cari produk jadi...' : 'Cari bahan / supplier...'}
              className="w-full rounded-xl border border-[#EAE0D2] bg-white pl-9 pr-3 py-2 text-xs sm:text-sm text-[#231A16] outline-none focus:border-[#C26D1F]"
            />
          </div>

          {subTab === 'products' ? (
            <>
              <select
                value={productStockFilter}
                onChange={(e) => setProductStockFilter(e.target.value as StockStatusFilter)}
                aria-label="Filter status stok produk"
                className="rounded-xl border border-[#EAE0D2] bg-white px-3 py-2 text-xs font-semibold text-[#231A16] outline-none focus:border-[#C26D1F] cursor-pointer whitespace-nowrap"
              >
                <option value="all">Semua Status</option>
                <option value="in_stock">Tersedia</option>
                <option value="low">Menipis</option>
                <option value="out">Habis</option>
              </select>
              <select
                value={productSort}
                onChange={(e) => setProductSort(e.target.value as ProductSortKey)}
                aria-label="Urutkan produk jadi"
                className="rounded-xl border border-[#EAE0D2] bg-white px-3 py-2 text-xs font-semibold text-[#231A16] outline-none focus:border-[#C26D1F] cursor-pointer whitespace-nowrap"
              >
                {PRODUCT_SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    Urut: {opt.label}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <>
              <select
                value={bmhpStockFilter}
                onChange={(e) => setBmhpStockFilter(e.target.value as StockStatusFilter)}
                aria-label="Filter status stok BMHP"
                className="rounded-xl border border-[#EAE0D2] bg-white px-3 py-2 text-xs font-semibold text-[#231A16] outline-none focus:border-[#C26D1F] cursor-pointer whitespace-nowrap"
              >
                <option value="all">Semua Status</option>
                <option value="in_stock">Stok Aman</option>
                <option value="low">Menipis</option>
                <option value="out">Habis</option>
              </select>
              <select
                value={bmhpSort}
                onChange={(e) => setBmhpSort(e.target.value as BmhpSortKey)}
                aria-label="Urutkan stok BMHP"
                className="rounded-xl border border-[#EAE0D2] bg-white px-3 py-2 text-xs font-semibold text-[#231A16] outline-none focus:border-[#C26D1F] cursor-pointer whitespace-nowrap"
              >
                {BMHP_SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    Urut: {opt.label}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      </div>

      {/* Panel Kelola Kategori Dinamis */}
      {subTab === 'products' && showCatPanel && (
        <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-semibold text-sm text-[#231A16]">Kelola Kategori Produk</h3>
              <p className="text-xs text-[#6B5B53] mt-0.5">
                Tambah atau hapus kategori sesuai varian toko Anda. Perubahan langsung tampil di POS, Kalkulator HPP, Dashboard, dan Katalog Online.
              </p>
            </div>
            <button type="button" onClick={() => setShowCatPanel(false)} className="text-[#6B5B53] hover:text-[#231A16] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleAddCategorySubmit} className="flex flex-col sm:flex-row gap-2">
            <input
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              maxLength={40}
              placeholder="Nama kategori baru (mis. Brownies, Dessert Box, Bolu)"
              className="flex-1 rounded-xl border border-[#E2D6C5] bg-[#FDFBF7] px-3.5 py-2 text-sm outline-none focus:border-[#C26D1F]"
            />
            <button
              type="submit"
              disabled={catBusy || !newCatName.trim() || categories.length >= 20}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#231A16] hover:bg-[#C26D1F] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Kategori
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {categories.map((cat) => {
              const count = products.filter((p) => p.category === cat).length;
              return (
                <div
                  key={cat}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#231A16] truncate">{cat}</p>
                    <p className="text-[11px] text-[#6B5B53] tabular-nums">{count} produk</p>
                  </div>
                  <button
                    type="button"
                    disabled={catBusy || categories.length <= 1}
                    onClick={() => void handleRequestDeleteCategory(cat)}
                    title={
                      categories.length <= 1
                        ? 'Minimal 1 kategori harus tersisa'
                        : `Hapus kategori ${cat}`
                    }
                    className="p-1.5 rounded-lg text-[#8E7D74] hover:text-[#BE123C] hover:bg-rose-50 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                    aria-label={`Hapus kategori ${cat}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Form Tambah Produk Jadi */}
      {subTab === 'products' && showProdForm && (
        <form onSubmit={submitProduct} className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm text-[#231A16]">Tambah Produk Jadi Baru</h3>
            <button type="button" onClick={() => setShowProdForm(false)} className="text-[#6B5B53] hover:text-[#231A16] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Nama Produk</label>
              <input required value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Puding Mangga Vla" className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Kategori</label>
              <select value={pCat} onChange={(e) => setPCat(e.target.value)} className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3 py-2 text-sm outline-none focus:border-[#C26D1F]">
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Harga Jual (Rp)</label>
              <input type="number" min={0} value={pPrice} onChange={(e) => setPPrice(Number(e.target.value) || 0)} className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm tabular-nums outline-none focus:border-[#C26D1F]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Modal HPP (Rp)</label>
              <input type="number" min={0} value={pHpp} onChange={(e) => setPHpp(Number(e.target.value) || 0)} className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm tabular-nums outline-none focus:border-[#C26D1F]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Stok Awal</label>
              <input type="number" min={0} value={pStock} onChange={(e) => setPStock(Number(e.target.value) || 0)} className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm tabular-nums outline-none focus:border-[#C26D1F]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Batas Notif Menipis</label>
              <input type="number" min={0} value={pMin} onChange={(e) => setPMin(Number(e.target.value) || 0)} className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm tabular-nums outline-none focus:border-[#C26D1F]" />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Deskripsi Singkat</label>
              <input value={pDesc} onChange={(e) => setPDesc(e.target.value)} placeholder="Tampil di katalog online" className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]" />
            </div>
          </div>

          <ProductPhotoPicker
            value={pImg}
            category={pCat}
            name={pName}
            onChange={setPImg}
          />

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowProdForm(false)} className="px-4 py-2 rounded-xl border border-[#EAE0D2] text-sm font-medium text-[#6B5B53] cursor-pointer">
              Batal
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] text-white text-sm font-semibold cursor-pointer">
              Simpan Produk
            </button>
          </div>
        </form>
      )}

      {/* Form Tambah BMHP */}
      {subTab === 'bmhp' && showBmhpForm && (
        <form onSubmit={submitBmhp} className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm text-[#231A16]">Tambah Item BMHP / Bahan Baku &amp; Kemasan</h3>
            <button type="button" onClick={() => setShowBmhpForm(false)} className="text-[#6B5B53] hover:text-[#231A16] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Nama Bahan / Kemasan</label>
              <input required value={bName} onChange={(e) => setBName(e.target.value)} placeholder="Contoh: Butter Anchor" className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Jenis</label>
              <select value={bType} onChange={(e) => setBType(e.target.value as BmhpType)} className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3 py-2 text-sm outline-none focus:border-[#C26D1F]">
                <option value="bahan">Bahan Baku</option>
                <option value="kemasan">Kemasan / Packing</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Satuan</label>
              <input value={bUnit} onChange={(e) => setBUnit(e.target.value)} placeholder="gr / pcs / lbr / ml" className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Harga per Satuan (Rp)</label>
              <input type="number" min={0} value={bCost} onChange={(e) => setBCost(Number(e.target.value) || 0)} className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm tabular-nums outline-none focus:border-[#C26D1F]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Stok Saat Ini</label>
              <input type="number" min={0} value={bStock} onChange={(e) => setBStock(Number(e.target.value) || 0)} className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm tabular-nums outline-none focus:border-[#C26D1F]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Batas Minimum Alert</label>
              <input type="number" min={0} value={bMin} onChange={(e) => setBMin(Number(e.target.value) || 0)} className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm tabular-nums outline-none focus:border-[#C26D1F]" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Supplier (Opsional)</label>
              <input value={bSupplier} onChange={(e) => setBSupplier(e.target.value)} placeholder="Nama toko bahan kue / kemasan" className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowBmhpForm(false)} className="px-4 py-2 rounded-xl border border-[#EAE0D2] text-sm font-medium text-[#6B5B53] cursor-pointer">
              Batal
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] text-white text-sm font-semibold cursor-pointer">
              Simpan Item BMHP
            </button>
          </div>
        </form>
      )}

      {/* SUB-TAB 1: TABEL PRODUK JADI */}
      {subTab === 'products' && (
        <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left min-w-[700px]">
              <thead className="text-xs text-[#6B5B53] border-b border-[#EAE0D2]">
                <tr>
                  <th className="pb-3 font-medium">Produk</th>
                  <th className="pb-3 font-medium text-right">Harga / HPP</th>
                  <th className="pb-3 font-medium text-center">Sisa Stok</th>
                  <th className="pb-3 font-medium text-center">Terjual</th>
                  <th className="pb-3 font-medium">Status</th>
                  <th className="pb-3 font-medium text-center">Online</th>
                  <th className="pb-3 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECE1]">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-[#6B5B53] space-y-2">
                      <p>
                        {products.length === 0
                          ? 'Belum ada produk jadi. Tambahkan lewat tombol di atas atau dari Kalkulator HPP.'
                          : 'Tidak ada produk yang cocok dengan pencarian atau filter stok saat ini.'}
                      </p>
                      {products.length > 0 && (search.trim() || productStockFilter !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearch('');
                            setProductStockFilter('all');
                          }}
                          className="mt-2 inline-flex px-3 py-1.5 rounded-lg border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer"
                        >
                          Reset Filter
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => {
                    const hpp = costs[p.id]?.hpp ?? 0;
                    const isOut = p.stock <= 0;
                    const isLow = !isOut && p.stock <= p.lowStockThreshold;
                    return (
                      <tr key={p.id} className="hover:bg-[#FDFBF7] transition-colors">
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              title="Ubah foto & detail produk"
                              className="shrink-0 rounded-lg overflow-hidden cursor-pointer hover:opacity-85 transition-opacity"
                            >
                              <ProductImage
                                src={p.imageUrl}
                                alt={p.name}
                                category={p.category}
                                className="w-11 h-11 rounded-lg"
                              />
                            </button>
                            <div className="min-w-0">
                              <p className="font-semibold text-[#231A16] truncate">{p.name}</p>
                              <p className="text-xs text-[#6B5B53]">
                                {p.category} · Min alert {p.lowStockThreshold}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 text-right tabular-nums">
                          <p className="font-semibold text-[#231A16]">{formatRp(p.price)}</p>
                          <p className="text-xs text-[#6B5B53]">HPP {formatRp(hpp)}</p>
                        </td>
                        <td className="py-3 text-center">
                          <div className="inline-flex items-center gap-1 bg-[#FDFBF7] border border-[#EAE0D2] rounded-lg p-1">
                            <button
                              type="button"
                              onClick={() => onAdjustProductStock(p, -1)}
                              className="w-6 h-6 rounded bg-white hover:bg-rose-50 text-[#231A16] hover:text-[#BE123C] font-bold text-xs cursor-pointer"
                            >
                              -
                            </button>
                            <span className="w-9 text-center font-bold text-xs tabular-nums text-[#231A16]">
                              {p.stock}
                            </span>
                            <button
                              type="button"
                              onClick={() => onAdjustProductStock(p, 1)}
                              className="w-6 h-6 rounded bg-white hover:bg-emerald-50 text-[#231A16] hover:text-emerald-700 font-bold text-xs cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </td>
                        <td className="py-3 text-center tabular-nums font-medium text-[#231A16]">
                          {p.sold} pcs
                        </td>
                        <td className="py-3">
                          <span
                            className={`text-xs font-semibold ${
                              isOut
                                ? 'text-[#B91C1C]'
                                : isLow
                                  ? 'text-[#C26D1F]'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {isOut ? 'Habis' : isLow ? 'Menipis' : 'Tersedia'}
                          </span>
                        </td>
                        <td className="py-3 text-center">
                          <button
                            type="button"
                            onClick={() => onTogglePublish(p)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                              p.isPublished
                                ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                : 'bg-[#F7F1E7] text-[#6B5B53] hover:bg-[#EAE0D2]'
                            }`}
                          >
                            {p.isPublished ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            {p.isPublished ? 'Tampil' : 'Arsip'}
                          </button>
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              className="p-1.5 rounded-lg text-[#6B5B53] hover:text-[#C26D1F] hover:bg-[#F7F1E7] cursor-pointer"
                              aria-label={`Ubah foto dan detail ${p.name}`}
                              title="Edit produk & ganti foto"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteProduct(p.id)}
                              className="p-1.5 rounded-lg text-[#8E7D74] hover:text-[#B91C1C] hover:bg-rose-50 cursor-pointer"
                              aria-label={`Hapus ${p.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: BMHP / BAHAN BAKU & KEMASAN */}
      {subTab === 'bmhp' && (
        <div className="space-y-5">
          <div className="flex items-center gap-1.5">
            {[
              { id: 'all', label: 'Semua BMHP' },
              { id: 'bahan', label: 'Bahan Baku' },
              { id: 'kemasan', label: 'Kemasan / Packing' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setBmhpFilter(item.id as 'all' | 'bahan' | 'kemasan')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  bmhpFilter === item.id
                    ? 'bg-[#231A16] text-white'
                    : 'bg-white border border-[#EAE0D2] text-[#6B5B53] hover:text-[#231A16]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left min-w-[680px]">
                <thead className="text-xs text-[#6B5B53] border-b border-[#EAE0D2]">
                  <tr>
                    <th className="pb-3 font-medium">Bahan / Kemasan</th>
                    <th className="pb-3 font-medium">Jenis</th>
                    <th className="pb-3 font-medium text-right">Harga / Unit</th>
                    <th className="pb-3 font-medium text-right">Stok Saat Ini</th>
                    <th className="pb-3 font-medium text-right">Nilai Stok</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3ECE1]">
                  {filteredBmhp.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-sm text-[#6B5B53] space-y-2">
                        <p>
                          {bmhpItems.length === 0
                            ? 'Belum ada item BMHP. Tambahkan bahan baku & kemasan agar stok otomatis terpantau.'
                            : 'Tidak ada item BMHP yang cocok dengan pencarian atau filter saat ini.'}
                        </p>
                        {bmhpItems.length > 0 &&
                          (search.trim() || bmhpFilter !== 'all' || bmhpStockFilter !== 'all') && (
                            <button
                              type="button"
                              onClick={() => {
                                setSearch('');
                                setBmhpFilter('all');
                                setBmhpStockFilter('all');
                              }}
                              className="mt-2 inline-flex px-3 py-1.5 rounded-lg border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer"
                            >
                              Reset Filter
                            </button>
                          )}
                      </td>
                    </tr>
                  ) : (
                    filteredBmhp.map((b) => {
                      const isOut = b.stock <= 0;
                      const isLow = !isOut && b.stock <= b.minStock;
                      return (
                        <tr key={b.id} className="hover:bg-[#FDFBF7] transition-colors">
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-[#231A16]">{b.name}</p>
                            <p className="text-xs text-[#6B5B53]">
                              Supplier: {b.supplier || '-'} · Min {b.minStock} {b.unit}
                            </p>
                          </td>
                          <td className="py-3 text-[#6B5B53] text-xs">
                            {b.type === 'bahan' ? 'Bahan Baku' : 'Kemasan'}
                          </td>
                          <td className="py-3 text-right tabular-nums text-[#231A16]">
                            {formatRp(b.unitCost)}
                            <span className="text-xs text-[#6B5B53]"> / {b.unit}</span>
                          </td>
                          <td className="py-3 text-right tabular-nums font-bold text-[#231A16]">
                            {b.stock.toLocaleString('id-ID')} {b.unit}
                          </td>
                          <td className="py-3 text-right tabular-nums text-[#231A16]">
                            {formatRp(b.stock * b.unitCost)}
                          </td>
                          <td className="py-3">
                            <span
                              className={`text-xs font-semibold ${
                                isOut
                                  ? 'text-[#B91C1C]'
                                  : isLow
                                    ? 'text-[#C26D1F]'
                                    : 'text-emerald-700'
                              }`}
                            >
                              {isOut ? 'Habis' : isLow ? 'Restock' : 'Aman'}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setAdjustTarget(b);
                                  setAdjReason('restock');
                                  setAdjDelta(b.unit === 'gr' || b.unit === 'ml' ? 500 : 10);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer"
                              >
                                <ArrowUpDown className="w-3 h-3" />
                                Kelola
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteBmhp(b.id)}
                                className="p-1.5 text-[#8E7D74] hover:text-[#B91C1C] cursor-pointer"
                                aria-label={`Hapus ${b.name}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Riwayat Pergerakan BMHP (Admin & Admin Kasir) */}
          {isAdminKasir && (() => {
            const cleanLogQ = bmhpLogSearch.trim().toLowerCase();
            const byTime = (() => {
              if (bmhpTimeFilter === 'all') return bmhpMovements;
              const now = new Date();
              if (bmhpTimeFilter === 'today') {
                const start = new Date(now);
                start.setHours(0, 0, 0, 0);
                return bmhpMovements.filter((m) => {
                  const d = toDateObj(m.createdAt);
                  return d ? d >= start : false;
                });
              }
              if (bmhpTimeFilter === '7d') {
                const start = new Date(now);
                start.setDate(now.getDate() - 6);
                start.setHours(0, 0, 0, 0);
                return bmhpMovements.filter((m) => {
                  const d = toDateObj(m.createdAt);
                  return d ? d >= start : false;
                });
              }
              if (bmhpTimeFilter === '30d') {
                const start = new Date(now);
                start.setDate(now.getDate() - 29);
                start.setHours(0, 0, 0, 0);
                return bmhpMovements.filter((m) => {
                  const d = toDateObj(m.createdAt);
                  return d ? d >= start : false;
                });
              }
              const sObj = bmhpStartDate ? new Date(`${bmhpStartDate}T00:00:00`) : null;
              const eObj = bmhpEndDate ? new Date(`${bmhpEndDate}T23:59:59.999`) : null;
              return bmhpMovements.filter((m) => {
                const d = toDateObj(m.createdAt);
                if (!d) return false;
                if (sObj && d < sObj) return false;
                if (eObj && d > eObj) return false;
                return true;
              });
            })();

            const matchedMovements = byTime.filter((m) => {
              if (bmhpReasonFilter !== 'all' && m.reason !== bmhpReasonFilter) return false;
              if (!cleanLogQ) return true;
              return (
                m.bmhpName.toLowerCase().includes(cleanLogQ) ||
                m.note.toLowerCase().includes(cleanLogQ)
              );
            });

            const displayedMovements =
              bmhpLogLimit === 'all'
                ? matchedMovements
                : matchedMovements.slice(0, bmhpLogLimit);

            const handleBulkSyncBmhp = async () => {
              if (!onSyncBmhpToSheets || displayedMovements.length === 0) return;
              setBulkSyncingBmhp(true);
              let okCount = 0;
              let dupCount = 0;
              let failCount = 0;
              let lastError = '';
              try {
                for (const mov of displayedMovements) {
                  const res = await onSyncBmhpToSheets(mov, { silent: true });
                  if (res.ok) {
                    if (res.updated) dupCount += 1;
                    else okCount += 1;
                  } else {
                    failCount += 1;
                    if (res.error) lastError = res.error;
                  }
                }
                if (okCount > 0 || dupCount > 0) {
                  showToast(
                    `${okCount} log BMHP baru terkirim ke sheet Riwayat BMHP${dupCount > 0 ? ` (${dupCount} sudah tersedia)` : ''}${failCount > 0 ? ` · ${failCount} gagal` : ''}.`
                  );
                } else {
                  showToast(
                    lastError ||
                      'Gagal mengirim ke Google Sheets. Periksa URL Web App di menu Pengaturan.',
                    'error'
                  );
                }
              } finally {
                setBulkSyncingBmhp(false);
              }
            };

            return (
              <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-sm text-[#231A16]">
                      Riwayat Pergerakan Stok BMHP
                    </h3>
                    <p className="text-xs text-[#6B5B53] tabular-nums">
                      {showBmhpLog
                        ? `Menampilkan ${displayedMovements.length} dari ${matchedMovements.length} log pergerakan BMHP.`
                        : `Log disembunyikan · ${matchedMovements.length} log cocok pada filter.`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {showBmhpLog && onSyncBmhpToSheets && displayedMovements.length > 0 && (
                      <button
                        type="button"
                        disabled={bulkSyncingBmhp}
                        onClick={() => void handleBulkSyncBmhp()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 text-emerald-900 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {bulkSyncingBmhp ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                        )}
                        Kirim ke Sheets ({displayedMovements.length})
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={toggleBmhpLog}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] hover:bg-[#F7F1E7] text-[#231A16] text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {showBmhpLog ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5 text-[#6B5B53]" />
                          Sembunyikan Log
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5 text-[#C26D1F]" />
                          Tampilkan Log ({matchedMovements.length})
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {showBmhpLog && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1 bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-1">
                          {[
                            { id: 'all', label: 'Semua' },
                            { id: 'restock', label: 'Restock' },
                            { id: 'produksi', label: 'Produksi' },
                            { id: 'koreksi', label: 'Koreksi' },
                          ].map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => setBmhpReasonFilter(r.id as 'all' | BmhpReason)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                                bmhpReasonFilter === r.id
                                  ? 'bg-[#231A16] text-white'
                                  : 'text-[#6B5B53] hover:text-[#231A16]'
                              }`}
                            >
                              {r.label}
                            </button>
                          ))}
                        </div>

                        <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] px-2.5 py-1.5">
                          <Calendar className="w-3.5 h-3.5 text-[#9C5312] shrink-0" />
                          <select
                            value={bmhpTimeFilter}
                            onChange={(e) =>
                              setBmhpTimeFilter(
                                e.target.value as 'all' | 'today' | '7d' | '30d' | 'custom'
                              )
                            }
                            aria-label="Filter waktu log BMHP"
                            className="bg-transparent text-xs font-semibold text-[#231A16] outline-none cursor-pointer"
                          >
                            <option value="all">Semua Waktu</option>
                            <option value="today">Hari Ini</option>
                            <option value="7d">7 Hari Terakhir</option>
                            <option value="30d">30 Hari Terakhir</option>
                            <option value="custom">Rentang Tanggal</option>
                          </select>
                        </div>

                        {bmhpTimeFilter === 'custom' && (
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <input
                              type="date"
                              value={bmhpStartDate}
                              onChange={(e) => setBmhpStartDate(e.target.value)}
                              aria-label="Dari tanggal BMHP"
                              className="rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] px-2.5 py-1 text-xs text-[#231A16] outline-none focus:border-[#C26D1F]"
                            />
                            <span className="text-[#6B5B53]">s.d.</span>
                            <input
                              type="date"
                              value={bmhpEndDate}
                              onChange={(e) => setBmhpEndDate(e.target.value)}
                              aria-label="Sampai tanggal BMHP"
                              className="rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] px-2.5 py-1 text-xs text-[#231A16] outline-none focus:border-[#C26D1F]"
                            />
                          </div>
                        )}

                        <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] px-2.5 py-1.5">
                          <span className="text-[11px] text-[#6B5B53]">Tampil:</span>
                          <select
                            value={bmhpLogLimit === 'all' ? 'all' : String(bmhpLogLimit)}
                            onChange={(e) =>
                              setBmhpLogLimit(
                                e.target.value === 'all' ? 'all' : Number(e.target.value)
                              )
                            }
                            aria-label="Jumlah baris BMHP ditampilkan"
                            className="bg-transparent text-xs font-semibold text-[#231A16] outline-none cursor-pointer tabular-nums"
                          >
                            <option value="10">10 baris</option>
                            <option value="25">25 baris</option>
                            <option value="50">50 baris</option>
                            <option value="100">100 baris</option>
                            <option value="all">Semua ({matchedMovements.length})</option>
                          </select>
                        </div>
                      </div>

                      <div className="relative w-full sm:w-52">
                        <Search className="w-3.5 h-3.5 text-[#8E7D74] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={bmhpLogSearch}
                          onChange={(e) => setBmhpLogSearch(e.target.value)}
                          placeholder="Cari bahan / catatan..."
                          className="w-full rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] pl-8 pr-3 py-1.5 text-xs outline-none focus:border-[#C26D1F]"
                        />
                      </div>
                    </div>

                    {displayedMovements.length === 0 ? (
                      <p className="text-xs text-[#6B5B53] py-6 text-center">
                        Tidak ada log pergerakan BMHP yang cocok dengan filter ini.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#F3ECE1]">
                        {displayedMovements.map((m) => (
                          <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                            <div className="min-w-0">
                              <p className="font-semibold text-[#231A16] truncate">{m.bmhpName}</p>
                              <p className="text-[#6B5B53] truncate">
                                {m.reason === 'restock'
                                  ? 'Restock'
                                  : m.reason === 'produksi'
                                    ? 'Produksi'
                                    : 'Koreksi'}{' '}
                                · {m.note}
                              </p>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <div className="text-right tabular-nums">
                                <p
                                  className={`font-bold ${
                                    m.delta >= 0 ? 'text-emerald-700' : 'text-[#BE123C]'
                                  }`}
                                >
                                  {m.delta >= 0 ? `+${m.delta}` : m.delta} {m.unit}
                                </p>
                                <p className="text-[11px] text-[#8E7D74]">
                                  {formatDateTime(m.createdAt)}
                                </p>
                              </div>
                              {onSyncBmhpToSheets && (
                                <button
                                  type="button"
                                  disabled={syncingBmhpId === m.id || bulkSyncingBmhp}
                                  onClick={async () => {
                                    setSyncingBmhpId(m.id);
                                    try {
                                      await onSyncBmhpToSheets(m);
                                    } finally {
                                      setSyncingBmhpId(null);
                                    }
                                  }}
                                  title="Kirim log ini ke sheet Riwayat BMHP"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#EAE0D2] bg-white hover:bg-emerald-50 text-[11px] font-semibold text-emerald-800 cursor-pointer disabled:opacity-60"
                                >
                                  {syncingBmhpId === m.id ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <FileSpreadsheet className="w-3 h-3" />
                                  )}
                                  Sheets
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {(matchedMovements.length > displayedMovements.length ||
                      (onLoadMoreBmhpMovements && bmhpMovements.length >= bmhpLimit)) && (
                      <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                        {matchedMovements.length > displayedMovements.length && (
                          <button
                            type="button"
                            onClick={() => setBmhpLogLimit('all')}
                            className="px-4 py-2 rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer"
                          >
                            Tampilkan Semua di Filter ({matchedMovements.length} Log)
                          </button>
                        )}
                        {onLoadMoreBmhpMovements && bmhpMovements.length >= bmhpLimit && (
                          <button
                            type="button"
                            onClick={onLoadMoreBmhpMovements}
                            className="px-4 py-2 rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer"
                          >
                            Muat Lebih Banyak dari Cloud (+100 Log)
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* Modal Edit Produk & Upload Foto Kustom */}
      {editTarget && (
        <div className="fixed inset-0 z-[70] bg-[#231A16]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={submitEditProduct}
            className="bg-white border border-[#EAE0D2] rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#231A16]">
                  Edit Produk &amp; Foto Katalog
                </h3>
                <p className="text-xs text-[#6B5B53] mt-0.5">
                  Perubahan foto, kategori, harga, dan deskripsi langsung tayang di Katalog Online &amp; POS.
                </p>
              </div>
              <button type="button" onClick={() => setEditTarget(null)} className="text-[#6B5B53] hover:text-[#231A16] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <ProductPhotoPicker
              value={eImg}
              category={eCat}
              name={eName}
              onChange={setEImg}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[#6B5B53] mb-1">Nama Produk</label>
                <input
                  required
                  value={eName}
                  onChange={(e) => setEName(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B5B53] mb-1">Kategori</label>
                <select
                  value={eCat}
                  onChange={(e) => setECat(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3 py-2 text-sm outline-none focus:border-[#C26D1F]"
                >
                  {editCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B5B53] mb-1">Harga Jual (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={ePrice}
                  onChange={(e) => setEPrice(Number(e.target.value) || 0)}
                  className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm tabular-nums outline-none focus:border-[#C26D1F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B5B53] mb-1">Modal HPP (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={eHpp}
                  onChange={(e) => setEHpp(Number(e.target.value) || 0)}
                  className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm tabular-nums outline-none focus:border-[#C26D1F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B5B53] mb-1">Sisa Stok</label>
                <input
                  type="number"
                  min={0}
                  value={eStock}
                  onChange={(e) => setEStock(Number(e.target.value) || 0)}
                  className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm tabular-nums outline-none focus:border-[#C26D1F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B5B53] mb-1">Batas Notif Menipis</label>
                <input
                  type="number"
                  min={0}
                  value={eMin}
                  onChange={(e) => setEMin(Number(e.target.value) || 0)}
                  className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm tabular-nums outline-none focus:border-[#C26D1F]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#6B5B53] mb-1">Deskripsi Produk</label>
                <textarea
                  rows={2}
                  value={eDesc}
                  onChange={(e) => setEDesc(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="py-2.5 rounded-xl border border-[#EAE0D2] text-sm font-semibold text-[#231A16] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="py-2.5 rounded-xl bg-[#C26D1F] hover:bg-[#9C5312] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Migrasi & Hapus Kategori Terpakai */}
      {deleteCatTarget && (
        <div className="fixed inset-0 z-[75] bg-[#231A16]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={confirmDeleteWithMigration}
            className="bg-white border border-[#EAE0D2] rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#231A16]">
                  Pindahkan Produk &amp; Hapus Kategori
                </h3>
                <p className="text-xs text-[#6B5B53] mt-1">
                  Kategori <strong>{deleteCatTarget}</strong> masih dipakai oleh{' '}
                  <strong>{products.filter((p) => p.category === deleteCatTarget).length} produk</strong>. Pilih kategori tujuan sebelum dihapus.
                </p>
              </div>
              <button type="button" onClick={() => setDeleteCatTarget(null)} className="text-[#6B5B53] hover:text-[#231A16] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Pindahkan produk ke kategori</label>
              <select
                value={moveToCategory}
                onChange={(e) => setMoveToCategory(e.target.value)}
                className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#C26D1F]"
              >
                {categories
                  .filter((c) => c !== deleteCatTarget)
                  .map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setDeleteCatTarget(null)}
                className="py-2.5 rounded-xl border border-[#EAE0D2] text-sm font-semibold text-[#231A16] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={catBusy}
                className="py-2.5 rounded-xl bg-[#BE123C] hover:bg-[#9F1239] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {catBusy ? 'Memproses...' : 'Pindahkan & Hapus'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Kelola Stok BMHP */}
      {adjustTarget && (
        <div className="fixed inset-0 z-[70] bg-[#231A16]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form onSubmit={submitBmhpAdjust} className="bg-white border border-[#EAE0D2] rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#231A16]">
                  Kelola Stok BMHP
                </h3>
                <p className="text-xs text-[#6B5B53] mt-0.5">
                  {adjustTarget.name} · Sisa {adjustTarget.stock} {adjustTarget.unit}
                </p>
              </div>
              <button type="button" onClick={() => setAdjustTarget(null)} className="text-[#6B5B53] hover:text-[#231A16] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F7F1E7] rounded-xl">
              {[
                { id: 'restock', label: 'Restock' },
                { id: 'produksi', label: 'Pakai' },
                { id: 'koreksi', label: 'Koreksi' },
              ].map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setAdjReason(r.id as BmhpReason)}
                  className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    adjReason === r.id ? 'bg-white text-[#231A16] shadow-xs' : 'text-[#6B5B53]'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">
                Jumlah ({adjustTarget.unit}) {adjReason === 'koreksi' ? '(boleh minus)' : ''}
              </label>
              <input
                type="number"
                value={adjDelta}
                onChange={(e) => setAdjDelta(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2.5 text-sm font-bold tabular-nums outline-none focus:border-[#C26D1F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Catatan</label>
              <input
                type="text"
                value={adjNote}
                onChange={(e) => setAdjNote(e.target.value)}
                placeholder="Contoh: Beli di TBK Prima"
                className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2.5 text-sm outline-none focus:border-[#C26D1F]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button type="button" onClick={() => setAdjustTarget(null)} className="py-2.5 rounded-xl border border-[#EAE0D2] text-sm font-semibold text-[#231A16] cursor-pointer">
                Batal
              </button>
              <button type="submit" className="py-2.5 rounded-xl bg-[#C26D1F] hover:bg-[#9C5312] text-white text-sm font-semibold cursor-pointer">
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
