import { useState } from 'react';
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
import { formatDateTime, formatRp } from '../lib/format';
import { ProductImage } from '../components/ProductImage';
import { getDefaultImageByCategory, PRODUCT_IMAGE_PRESETS } from '../data/assets';

interface InventoryViewProps {
  subTab: StockSubTab;
  onChangeSubTab: (sub: StockSubTab) => void;
  products: PublicProduct[];
  costs: Record<string, ProductCost>;
  bmhpItems: BmhpItem[];
  bmhpMovements: BmhpMovement[];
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
}

export function InventoryView({
  subTab,
  onChangeSubTab,
  products,
  costs,
  bmhpItems,
  bmhpMovements,
  onAddProduct,
  onAdjustProductStock,
  onTogglePublish,
  onDeleteProduct,
  onAddBmhp,
  onAdjustBmhpStock,
  onDeleteBmhp,
}: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const [bmhpFilter, setBmhpFilter] = useState<'all' | 'bahan' | 'kemasan'>('all');

  // Form produk jadi
  const [showProdForm, setShowProdForm] = useState(false);
  const [pName, setPName] = useState('');
  const [pCat, setPCat] = useState<ProductCategory>('Cookies');
  const [pPrice, setPPrice] = useState(15000);
  const [pHpp, setPHpp] = useState(9000);
  const [pStock, setPStock] = useState(12);
  const [pMin, setPMin] = useState(5);
  const [pDesc, setPDesc] = useState('');
  const [pImg, setPImg] = useState<string>(PRODUCT_IMAGE_PRESETS[0].url);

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

  const q = search.trim().toLowerCase();
  const filteredProducts = products.filter(
    (p) => !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
  );
  const filteredBmhp = bmhpItems.filter((b) => {
    const matchType = bmhpFilter === 'all' || b.type === bmhpFilter;
    const matchQ =
      !q ||
      b.name.toLowerCase().includes(q) ||
      b.supplier.toLowerCase().includes(q);
    return matchType && matchQ;
  });

  const lowProdCount = products.filter((p) => p.stock <= p.lowStockThreshold).length;
  const lowBmhpCount = bmhpItems.filter((b) => b.stock <= b.minStock).length;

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
      description: pDesc.trim() || `${pName.trim()} fresh homemade dari ManisKala.id.`,
      imageUrl: pImg || getDefaultImageByCategory(pCat),
    });
    setPName('');
    setPDesc('');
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#9C5312]">Kontrol Ketersediaan &amp; Bahan</p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#231A16] tracking-tight mt-0.5">
            Stok &amp; Inventaris
          </h2>
        </div>

        <button
          type="button"
          onClick={() => (subTab === 'products' ? setShowProdForm((v) => !v) : setShowBmhpForm((v) => !v))}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C26D1F] hover:bg-[#9C5312] text-white text-sm font-semibold transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          {subTab === 'products' ? 'Tambah Produk Jadi' : 'Tambah Item BMHP'}
        </button>
      </div>

      {/* Sub-Tab Selector: Produk Jadi vs BMHP / Bahan Baku & Kemasan */}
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

        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-[#8E7D74] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={subTab === 'products' ? 'Cari produk jadi...' : 'Cari bahan / supplier...'}
            className="w-full rounded-xl border border-[#EAE0D2] bg-white pl-9 pr-3 py-2 text-sm text-[#231A16] outline-none focus:border-[#C26D1F]"
          />
        </div>
      </div>

      {/* Form Tambah Produk Jadi */}
      {subTab === 'products' && showProdForm && (
        <form onSubmit={submitProduct} className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm text-[#231A16]">Tambah Produk Jadi Baru</h3>
            <button type="button" onClick={() => setShowProdForm(false)} className="text-[#6B5B53] hover:text-[#231A16] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Nama Produk</label>
              <input required value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Puding Mangga Vla" className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Kategori</label>
              <select value={pCat} onChange={(e) => setPCat(e.target.value as ProductCategory)} className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3 py-2 text-sm outline-none focus:border-[#C26D1F]">
                <option value="Cookies">Cookies</option>
                <option value="Puding">Puding</option>
                <option value="Hampers">Hampers</option>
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
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Foto Produk</label>
              <select value={pImg} onChange={(e) => setPImg(e.target.value)} className="w-full rounded-xl border border-[#E2D6C5] bg-white px-3 py-2 text-sm outline-none focus:border-[#C26D1F]">
                {PRODUCT_IMAGE_PRESETS.map((preset) => (
                  <option key={preset.url} value={preset.url}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5B53] mb-1">Deskripsi Singkat</label>
              <input value={pDesc} onChange={(e) => setPDesc(e.target.value)} placeholder="Tampil di katalog online" className="w-full rounded-xl border border-[#E2D6C5] px-3 py-2 text-sm outline-none focus:border-[#C26D1F]" />
            </div>
          </div>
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
            <table className="w-full text-sm text-left min-w-[680px]">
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
                    <td colSpan={7} className="py-10 text-center text-sm text-[#6B5B53]">
                      Belum ada produk jadi. Tambahkan lewat tombol di atas atau dari Kalkulator HPP.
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
                            <ProductImage
                              src={p.imageUrl}
                              alt={p.name}
                              category={p.category}
                              className="w-11 h-11 rounded-lg shrink-0"
                            />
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
                          <button
                            type="button"
                            onClick={() => onDeleteProduct(p.id)}
                            className="p-1.5 text-[#8E7D74] hover:text-[#B91C1C] cursor-pointer"
                            aria-label={`Hapus ${p.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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
                      <td colSpan={7} className="py-10 text-center text-sm text-[#6B5B53]">
                        Belum ada item BMHP. Tambahkan bahan baku &amp; kemasan agar stok otomatis terpantau.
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

          {/* Riwayat Pergerakan BMHP */}
          <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5">
            <h3 className="font-semibold text-sm text-[#231A16] mb-3">
              Riwayat Pergerakan Stok BMHP
            </h3>
            {bmhpMovements.length === 0 ? (
              <p className="text-xs text-[#6B5B53] py-4 text-center">
                Belum ada log restock atau pemakaian produksi.
              </p>
            ) : (
              <div className="divide-y divide-[#F3ECE1]">
                {bmhpMovements.slice(0, 10).map((m) => (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#231A16] truncate">{m.bmhpName}</p>
                      <p className="text-[#6B5B53] truncate">
                        {m.reason === 'restock' ? 'Restock' : m.reason === 'produksi' ? 'Produksi' : 'Koreksi'} · {m.note}
                      </p>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p className={`font-bold ${m.delta >= 0 ? 'text-emerald-700' : 'text-[#BE123C]'}`}>
                        {m.delta >= 0 ? `+${m.delta}` : m.delta} {m.unit}
                      </p>
                      <p className="text-[11px] text-[#8E7D74]">{formatDateTime(m.createdAt)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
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
