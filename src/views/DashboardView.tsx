import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import {
  ArrowRight,
  Download,
  ExternalLink,
  AlertTriangle,
  Database,
  TrendingUp,
  ShoppingBag,
  Boxes,
  Wallet,
  Search,
  Printer,
  FileSpreadsheet,
  Loader2,
} from 'lucide-react';
import type {
  AdminTab,
  BmhpItem,
  OnlineOrder,
  ProductCost,
  PublicProduct,
  ReceiptData,
  StockSubTab,
  TransactionRecord,
} from '../types';
import { exportCsv, formatCompactRp, formatDateTime, formatRp, toDateObj } from '../lib/format';
import { BAKERY_ASSETS } from '../data/assets';

interface DashboardViewProps {
  storeName?: string;
  storeImageUrl?: string;
  categories: string[];
  products: PublicProduct[];
  costs: Record<string, ProductCost>;
  bmhpItems: BmhpItem[];
  orders: OnlineOrder[];
  transactions: TransactionRecord[];
  txLimit?: number;
  onLoadMoreTransactions?: () => void;
  onSyncTxToSheets?: (tx: TransactionRecord) => Promise<void>;
  onOpenReceipt?: (receipt: ReceiptData) => void;
  onNavigateTab: (tab: AdminTab, subTab?: StockSubTab) => void;
  onOpenStorefront: () => void;
  onSeedDemo: () => Promise<void>;
  seeding: boolean;
}

type PeriodKey = 'today' | '7d' | '30d' | 'quarter' | 'semester' | 'year' | 'multi' | 'all';

const QUARTER_MONTH_RANGES: Record<number, { start: number; end: number; label: string }> = {
  1: { start: 0, end: 2, label: 'Q1 (Jan–Mar)' },
  2: { start: 3, end: 5, label: 'Q2 (Apr–Jun)' },
  3: { start: 6, end: 8, label: 'Q3 (Jul–Sep)' },
  4: { start: 9, end: 11, label: 'Q4 (Okt–Des)' },
};

const CATEGORY_COLORS: Record<string, string> = {
  Cookies: '#C26D1F',
  Puding: '#BE123C',
  Hampers: '#6B5B53',
};

const FALLBACK_CATEGORY_PALETTE = [
  '#047857',
  '#9C5312',
  '#B45309',
  '#7C4A22',
  '#881337',
  '#4A3D36',
];

function getCategoryColor(name: string, idx: number): string {
  return CATEGORY_COLORS[name] || FALLBACK_CATEGORY_PALETTE[idx % FALLBACK_CATEGORY_PALETTE.length];
}

export function DashboardView({
  storeName = 'BuyaNoor',
  storeImageUrl,
  categories,
  products,
  costs,
  bmhpItems,
  orders,
  transactions,
  txLimit = 100,
  onLoadMoreTransactions,
  onSyncTxToSheets,
  onOpenReceipt,
  onNavigateTab,
  onOpenStorefront,
  onSeedDemo,
  seeding,
}: DashboardViewProps) {
  const currentYear = new Date().getFullYear();
  const currentQuarter = Math.floor(new Date().getMonth() / 3) + 1;
  const currentSemester = new Date().getMonth() < 6 ? 1 : 2;

  const [period, setPeriod] = useState<PeriodKey>('30d');
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedQuarter, setSelectedQuarter] = useState<number>(currentQuarter);
  const [selectedSemester, setSelectedSemester] = useState<1 | 2>(currentSemester);
  const [startYear, setStartYear] = useState<number>(currentYear - 1);
  const [endYear, setEndYear] = useState<number>(currentYear);
  const [txSearch, setTxSearch] = useState('');
  const [txSourceFilter, setTxSourceFilter] = useState<'all' | 'pos' | 'online'>('all');
  const [syncingTxId, setSyncingTxId] = useState<string | null>(null);

  const availableYears = useMemo(() => {
    const set = new Set<number>([currentYear, currentYear - 1, currentYear - 2]);
    transactions.forEach((tx) => {
      const d = toDateObj(tx.createdAt);
      if (d) set.add(d.getFullYear());
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [transactions, currentYear]);

  const periodRangeLabel = useMemo(() => {
    if (period === 'today') return 'Hari Ini';
    if (period === '7d') return '7 Hari Terakhir';
    if (period === '30d') return '30 Hari Terakhir';
    if (period === 'quarter') return `${QUARTER_MONTH_RANGES[selectedQuarter].label} ${selectedYear}`;
    if (period === 'semester') return `Semester ${selectedSemester} (${selectedSemester === 1 ? 'Jan–Jun' : 'Jul–Des'}) ${selectedYear}`;
    if (period === 'year') return `Tahun ${selectedYear}`;
    if (period === 'multi') {
      const lo = Math.min(startYear, endYear);
      const hi = Math.max(startYear, endYear);
      return `Multi-Tahun ${lo}–${hi}`;
    }
    return 'Semua Periode';
  }, [period, selectedQuarter, selectedSemester, selectedYear, startYear, endYear]);

  const filteredTx = useMemo(() => {
    if (period === 'all') return transactions;
    const now = new Date();
    let start: Date;
    let end: Date | null = null;

    if (period === 'today') {
      start = new Date(now);
      start.setHours(0, 0, 0, 0);
    } else if (period === '7d') {
      start = new Date(now);
      start.setDate(now.getDate() - 6);
      start.setHours(0, 0, 0, 0);
    } else if (period === '30d') {
      start = new Date(now);
      start.setDate(now.getDate() - 29);
      start.setHours(0, 0, 0, 0);
    } else if (period === 'quarter') {
      const qRange = QUARTER_MONTH_RANGES[selectedQuarter];
      start = new Date(selectedYear, qRange.start, 1, 0, 0, 0, 0);
      end = new Date(selectedYear, qRange.end + 1, 0, 23, 59, 59, 999);
    } else if (period === 'semester') {
      const sStart = selectedSemester === 1 ? 0 : 6;
      const sEnd = selectedSemester === 1 ? 5 : 11;
      start = new Date(selectedYear, sStart, 1, 0, 0, 0, 0);
      end = new Date(selectedYear, sEnd + 1, 0, 23, 59, 59, 999);
    } else if (period === 'year') {
      start = new Date(selectedYear, 0, 1, 0, 0, 0, 0);
      end = new Date(selectedYear, 11, 31, 23, 59, 59, 999);
    } else {
      const lo = Math.min(startYear, endYear);
      const hi = Math.max(startYear, endYear);
      start = new Date(lo, 0, 1, 0, 0, 0, 0);
      end = new Date(hi, 11, 31, 23, 59, 59, 999);
    }

    return transactions.filter((tx) => {
      const d = toDateObj(tx.createdAt);
      if (!d) return false;
      if (d < start) return false;
      if (end && d > end) return false;
      return true;
    });
  }, [transactions, period, selectedQuarter, selectedSemester, selectedYear, startYear, endYear]);

  const getTxProfit = (tx: TransactionRecord): number => {
    if (tx.estimatedProfit !== 0) return tx.estimatedProfit;
    return Math.round(
      (tx.items || []).reduce((sum, it) => {
        const hpp = costs[it.productId]?.hpp ?? Math.round(it.price * 0.6);
        return sum + (it.price - hpp) * it.qty;
      }, 0)
    );
  };

  const metrics = useMemo(() => {
    const revenue = filteredTx.reduce((s, tx) => s + (tx.total || 0), 0);
    const profit = filteredTx.reduce((s, tx) => s + getTxProfit(tx), 0);
    const avgMargin = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;
    const pendingOrders = orders.filter(
      (o) => o.status === 'pending' || o.status === 'processing' || o.status === 'ready'
    ).length;
    const newOnlineCount = orders.filter((o) => o.status === 'pending').length;

    const totalProductUnits = products.reduce((s, p) => s + (p.stock || 0), 0);
    const stockValue = products.reduce((s, p) => {
      const hpp = costs[p.id]?.hpp ?? Math.round(p.price * 0.6);
      return s + (p.stock || 0) * hpp;
    }, 0);

    const lowProducts = products.filter((p) => (p.stock || 0) <= (p.lowStockThreshold || 5));
    const lowBmhp = bmhpItems.filter((b) => (b.stock || 0) <= (b.minStock || 0));

    return {
      revenue,
      profit,
      avgMargin,
      txCount: filteredTx.length,
      pendingOrders,
      newOnlineCount,
      totalProductUnits,
      stockValue,
      lowProducts,
      lowBmhp,
      alertCount: lowProducts.length + lowBmhp.length,
    };
  }, [filteredTx, orders, products, costs, bmhpItems]);

  const trendData = useMemo(() => {
    const bucket = new Map<string, { label: string; omzet: number; laba: number; sortKey: string }>();
    const multiSpan = Math.abs(endYear - startYear) + 1;

    filteredTx.forEach((tx) => {
      const d = toDateObj(tx.createdAt) ?? new Date();
      let sortKey: string;
      let label: string;

      if (period === 'multi') {
        if (multiSpan <= 2) {
          const q = Math.floor(d.getMonth() / 3) + 1;
          sortKey = `${d.getFullYear()}-Q${q}`;
          label = `Q${q} ${d.getFullYear()}`;
        } else {
          sortKey = `${d.getFullYear()}`;
          label = `${d.getFullYear()}`;
        }
      } else if (period === 'quarter' || period === 'semester' || period === 'year') {
        sortKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        label = d.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' });
      } else if (period === 'all') {
        sortKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        label = d.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' });
      } else {
        sortKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        label = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
      }

      const prev = bucket.get(sortKey) ?? { label, omzet: 0, laba: 0, sortKey };
      prev.omzet += tx.total || 0;
      prev.laba += getTxProfit(tx);
      bucket.set(sortKey, prev);
    });
    return Array.from(bucket.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }, [filteredTx, period, startYear, endYear, costs]);

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    const activeList = categories.length > 0 ? categories : ['Cookies', 'Puding', 'Hampers'];
    activeList.forEach((cat) => map.set(cat, 0));
    products.forEach((p) => {
      if (p.category && !map.has(p.category)) map.set(p.category, 0);
    });
    filteredTx.forEach((tx) => {
      (tx.items || []).forEach((it) => {
        const cat =
          it.category ||
          products.find((p) => p.id === it.productId)?.category ||
          activeList[0] ||
          'Cookies';
        map.set(cat, (map.get(cat) || 0) + (it.price || 0) * (it.qty || 0));
      });
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [filteredTx, products, categories]);

  const topProducts = useMemo(() => {
    return [...products]
      .sort((a, b) => (b.sold || 0) - (a.sold || 0))
      .slice(0, 5)
      .map((p) => {
        const hpp = costs[p.id]?.hpp ?? Math.round(p.price * 0.6);
        const unitProfit = p.price - hpp;
        const marginPct = p.price > 0 ? Math.round((unitProfit / p.price) * 100) : 0;
        return { ...p, hpp, unitProfit, marginPct };
      });
  }, [products, costs]);

  const handleExportReport = () => {
    const headers = ['No. Order', 'Tanggal', 'Sumber', 'Pelanggan', 'Metode', 'Total (Rp)', 'Estimasi Laba (Rp)'];
    const rows = filteredTx.map((tx) => [
      tx.orderNumber,
      formatDateTime(tx.createdAt),
      tx.source === 'online' ? 'Online' : 'POS Kasir',
      tx.customerName,
      tx.paymentMethod.toUpperCase(),
      tx.total,
      getTxProfit(tx),
    ]);
    const slug = periodRangeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    exportCsv(`laporan-buyanoor-${slug}.csv`, headers, rows);
  };

  const isCompletelyEmpty = products.length === 0 && bmhpItems.length === 0 && transactions.length === 0;

  return (
    <div className="space-y-6">
      {/* Header & Filter Bar */}
      <div className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-16 h-12 sm:w-24 sm:h-16 rounded-2xl overflow-hidden border border-[#EAE0D2] bg-white shrink-0">
              <img
                src={storeImageUrl || BAKERY_ASSETS.hero}
                alt={storeName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#9C5312] truncate">
                {storeName} · {periodRangeLabel}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#231A16] tracking-tight mt-0.5">
                Dashboard &amp; KPI
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportReport}
              disabled={filteredTx.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] disabled:opacity-50 text-xs font-semibold text-[#231A16] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor CSV
            </button>

            <button
              type="button"
              onClick={onOpenStorefront}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#231A16] hover:bg-[#3A2C25] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Katalog Online
            </button>
          </div>
        </div>

        {/* Filter Periode Lengkap */}
        <div className="bg-white border border-[#EAE0D2] rounded-2xl p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1">
            {[
              { id: 'today', label: 'Hari Ini' },
              { id: '7d', label: '7 Hari' },
              { id: '30d', label: '30 Hari' },
              { id: 'quarter', label: 'Triwulan' },
              { id: 'semester', label: 'Semester' },
              { id: 'year', label: 'Tahunan' },
              { id: 'multi', label: 'Multi-Tahun' },
              { id: 'all', label: 'Semua' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPeriod(item.id as PeriodKey)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  period === item.id
                    ? 'bg-[#231A16] text-white'
                    : 'bg-[#F7F1E7]/70 text-[#6B5B53] hover:bg-[#F7F1E7] hover:text-[#231A16]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {(period === 'quarter' || period === 'semester' || period === 'year' || period === 'multi') && (
            <div className="flex flex-wrap items-center gap-2 pt-2 xl:pt-0 border-t xl:border-t-0 border-[#F3ECE1]">
              {period === 'quarter' && (
                <select
                  value={selectedQuarter}
                  onChange={(e) => setSelectedQuarter(Number(e.target.value))}
                  aria-label="Pilih Triwulan"
                  className="rounded-lg border border-[#E2D6C5] bg-[#FDFBF7] px-2.5 py-1.5 text-xs font-medium text-[#231A16] outline-none focus:border-[#C26D1F]"
                >
                  <option value={1}>Q1 (Jan–Mar)</option>
                  <option value={2}>Q2 (Apr–Jun)</option>
                  <option value={3}>Q3 (Jul–Sep)</option>
                  <option value={4}>Q4 (Okt–Des)</option>
                </select>
              )}

              {period === 'semester' && (
                <select
                  value={selectedSemester}
                  onChange={(e) => setSelectedSemester(Number(e.target.value) as 1 | 2)}
                  aria-label="Pilih Semester"
                  className="rounded-lg border border-[#E2D6C5] bg-[#FDFBF7] px-2.5 py-1.5 text-xs font-medium text-[#231A16] outline-none focus:border-[#C26D1F]"
                >
                  <option value={1}>Semester 1 (Jan–Jun)</option>
                  <option value={2}>Semester 2 (Jul–Des)</option>
                </select>
              )}

              {(period === 'quarter' || period === 'semester' || period === 'year') && (
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  aria-label="Pilih Tahun"
                  className="rounded-lg border border-[#E2D6C5] bg-[#FDFBF7] px-2.5 py-1.5 text-xs font-medium text-[#231A16] tabular-nums outline-none focus:border-[#C26D1F]"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              )}

              {period === 'multi' && (
                <div className="flex items-center gap-1.5 text-xs text-[#6B5B53]">
                  <select
                    value={startYear}
                    onChange={(e) => setStartYear(Number(e.target.value))}
                    aria-label="Tahun Awal"
                    className="rounded-lg border border-[#E2D6C5] bg-[#FDFBF7] px-2.5 py-1.5 text-xs font-medium text-[#231A16] tabular-nums outline-none focus:border-[#C26D1F]"
                  >
                    {availableYears.map((yr) => (
                      <option key={`s-${yr}`} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                  <span>s.d.</span>
                  <select
                    value={endYear}
                    onChange={(e) => setEndYear(Number(e.target.value))}
                    aria-label="Tahun Akhir"
                    className="rounded-lg border border-[#E2D6C5] bg-[#FDFBF7] px-2.5 py-1.5 text-xs font-medium text-[#231A16] tabular-nums outline-none focus:border-[#C26D1F]"
                  >
                    {availableYears.map((yr) => (
                      <option key={`e-${yr}`} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Empty state seed CTA */}
      {isCompletelyEmpty && (
        <div className="bg-white border border-[#EAE0D2] rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-xl">
            <h3 className="font-display text-xl font-semibold text-[#231A16]">
              Selamat datang di BuyaNoor
            </h3>
            <p className="text-sm text-[#6B5B53] leading-relaxed">
              Database cloud Anda masih kosong. Muat data contoh cookies, puding, hampers, BMHP bahan baku, dan transaksi untuk langsung mencoba seluruh fitur Dashboard, Kalkulator HPP, POS, dan Katalog Online.
            </p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={onSeedDemo}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#C26D1F] hover:bg-[#9C5312] disabled:opacity-60 text-white text-sm font-semibold transition-colors shrink-0 cursor-pointer"
          >
            <Database className="w-4 h-4" />
            {seeding ? 'Memuat Data...' : 'Muat Data Contoh'}
          </button>
        </div>
      )}

      {/* 4 KPI Utama */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between text-[#6B5B53]">
            <span className="text-xs font-medium">Total Omzet</span>
            <Wallet className="w-4 h-4 text-[#C26D1F]" />
          </div>
          <div>
            <p className="text-2xl font-bold text-[#231A16] tabular-nums tracking-tight">
              {formatRp(metrics.revenue)}
            </p>
            <p className="text-xs text-[#6B5B53] mt-1 tabular-nums">
              {metrics.txCount} transaksi lunas
            </p>
          </div>
        </div>

        <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between text-[#6B5B53]">
            <span className="text-xs font-medium">Estimasi Laba Bersih</span>
            <TrendingUp className="w-4 h-4 text-emerald-700" />
          </div>
          <div>
            <p className="text-2xl font-bold text-emerald-800 tabular-nums tracking-tight">
              {formatRp(metrics.profit)}
            </p>
            <p className="text-xs text-[#6B5B53] mt-1 tabular-nums">
              Margin rata-rata {metrics.avgMargin}%
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('orders')}
          className="text-left bg-white border border-[#EAE0D2] hover:border-[#C26D1F]/60 rounded-2xl p-5 flex flex-col gap-3 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#6B5B53]">
            <span className="text-xs font-medium">Pesanan Online Aktif</span>
            <ShoppingBag className="w-4 h-4 text-[#BE123C]" />
          </div>
          <div>
            <p className="text-2xl font-bold text-[#231A16] tabular-nums tracking-tight">
              {metrics.pendingOrders} pesanan
            </p>
            <p className="text-xs text-[#BE123C] font-medium mt-1 tabular-nums">
              {metrics.newOnlineCount > 0
                ? `${metrics.newOnlineCount} menunggu konfirmasi`
                : 'Semua pesanan terkendali'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('stock', metrics.lowBmhp.length > metrics.lowProducts.length ? 'bmhp' : 'products')}
          className="text-left bg-white border border-[#EAE0D2] hover:border-[#C26D1F]/60 rounded-2xl p-5 flex flex-col gap-3 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#6B5B53]">
            <span className="text-xs font-medium">Nilai Stok &amp; Peringatan</span>
            <Boxes className="w-4 h-4 text-[#9C5312]" />
          </div>
          <div>
            <p className="text-2xl font-bold text-[#231A16] tabular-nums tracking-tight">
              {formatCompactRp(metrics.stockValue)}
            </p>
            <p className="text-xs text-[#6B5B53] mt-1 tabular-nums">
              {metrics.totalProductUnits} pcs jadi ·{' '}
              <span className={metrics.alertCount > 0 ? 'text-[#B91C1C] font-semibold' : 'text-emerald-700'}>
                {metrics.alertCount} peringatan
              </span>
            </p>
          </div>
        </button>
      </div>

      {/* Grafik Utama */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-8 bg-white border border-[#EAE0D2] rounded-2xl p-5 flex flex-col">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <div>
              <h3 className="font-semibold text-base text-[#231A16]">Tren Omzet &amp; Laba</h3>
              <p className="text-xs text-[#6B5B53]">Berdasarkan transaksi POS dan pesanan online selesai</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#6B5B53]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#C26D1F]" /> Omzet
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#047857]" /> Laba
              </span>
            </div>
          </div>

          {trendData.length === 0 ? (
            <div className="flex-1 min-h-[240px] flex items-center justify-center text-sm text-[#6B5B53] bg-[#FDFBF7] rounded-xl border border-dashed border-[#EAE0D2]">
              Belum ada transaksi pada periode ini.
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="omzetGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#C26D1F" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#C26D1F" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="labaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#047857" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#047857" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F0E8DC" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6B5B53' }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={(v) => formatCompactRp(Number(v)).replace('Rp ', '')}
                    tick={{ fontSize: 11, fill: '#6B5B53' }}
                    axisLine={false}
                    tickLine={false}
                    width={54}
                  />
                  <Tooltip
                    formatter={(val: unknown) => formatRp(Number(val))}
                    contentStyle={{
                      backgroundColor: '#231A16',
                      border: 'none',
                      borderRadius: '12px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                  />
                  <Area type="monotone" dataKey="omzet" name="Omzet" stroke="#C26D1F" strokeWidth={2.2} fill="url(#omzetGrad)" />
                  <Area type="monotone" dataKey="laba" name="Estimasi Laba" stroke="#047857" strokeWidth={2} fill="url(#labaGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="xl:col-span-4 bg-white border border-[#EAE0D2] rounded-2xl p-5 flex flex-col">
          <div className="mb-4">
            <h3 className="font-semibold text-base text-[#231A16]">Komposisi Kategori</h3>
            <p className="text-xs text-[#6B5B53]">Kontribusi omzet per jenis produk</p>
          </div>

          <div className="h-[220px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} layout="vertical" margin={{ top: 4, right: 16, left: 6, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F0E8DC" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => formatCompactRp(Number(v)).replace('Rp ', '')}
                  tick={{ fontSize: 11, fill: '#6B5B53' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 12, fill: '#231A16', fontWeight: 600 }} axisLine={false} tickLine={false} width={72} />
                <Tooltip
                  formatter={(val: unknown) => formatRp(Number(val))}
                  contentStyle={{
                    backgroundColor: '#231A16',
                    border: 'none',
                    borderRadius: '12px',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="value" name="Omzet" radius={[0, 8, 8, 0]} barSize={26}>
                  {categoryData.map((entry, idx) => (
                    <Cell key={entry.name} fill={getCategoryColor(entry.name, idx)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Baris Bawah: Produk Terlaris & Panel Perlu Tindakan */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7 bg-white border border-[#EAE0D2] rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-semibold text-base text-[#231A16]">Produk Terlaris &amp; Margin</h3>
              <p className="text-xs text-[#6B5B53]">Berdasarkan jumlah terjual dan modal HPP tersimpan</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('stock', 'products')}
              className="text-xs font-semibold text-[#C26D1F] hover:text-[#9C5312] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              Kelola Stok
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left min-w-[460px]">
              <thead className="text-xs text-[#6B5B53] border-b border-[#EAE0D2]">
                <tr>
                  <th className="pb-2.5 font-medium">Produk</th>
                  <th className="pb-2.5 font-medium text-right">Harga</th>
                  <th className="pb-2.5 font-medium text-right">Laba / pcs</th>
                  <th className="pb-2.5 font-medium text-right">Terjual</th>
                  <th className="pb-2.5 font-medium text-right">Sisa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECE1]">
                {topProducts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-[#6B5B53]">
                      Belum ada produk tersimpan.
                    </td>
                  </tr>
                ) : (
                  topProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-[#FDFBF7] transition-colors">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-[#231A16]">{p.name}</p>
                        <p className="text-xs text-[#6B5B53]">
                          {p.category} · HPP {formatRp(p.hpp)}
                        </p>
                      </td>
                      <td className="py-3 text-right tabular-nums text-[#231A16]">{formatRp(p.price)}</td>
                      <td className="py-3 text-right tabular-nums text-emerald-800 font-medium">
                        {formatRp(p.unitProfit)}
                        <span className="block text-[11px] text-[#6B5B53]">{p.marginPct}%</span>
                      </td>
                      <td className="py-3 text-right tabular-nums font-semibold text-[#231A16]">
                        {p.sold} pcs
                      </td>
                      <td className="py-3 text-right tabular-nums">
                        <span className={p.stock <= p.lowStockThreshold ? 'text-[#B91C1C] font-semibold' : 'text-[#231A16]'}>
                          {p.stock} pcs
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-5 bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-base text-[#231A16]">Perlu Tindakan</h3>
              <p className="text-xs text-[#6B5B53]">Peringatan stok produk, BMHP, dan pesanan baru</p>
            </div>
            <AlertTriangle className={`w-4 h-4 ${metrics.alertCount + metrics.newOnlineCount > 0 ? 'text-[#BE123C]' : 'text-[#8E7D74]'}`} />
          </div>

          <div className="divide-y divide-[#F3ECE1]">
            {metrics.newOnlineCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigateTab('orders')}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FDFBF7] px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-[#BE123C]">
                    {metrics.newOnlineCount} pesanan online baru menunggu konfirmasi
                  </p>
                  <p className="text-xs text-[#6B5B53]">Segera proses dan siapkan pesanan pelanggan.</p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#BE123C] shrink-0" />
              </button>
            )}

            {metrics.lowProducts.slice(0, 4).map((p) => (
              <button
                key={`lp-${p.id}`}
                type="button"
                onClick={() => onNavigateTab('stock', 'products')}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FDFBF7] px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
              >
                <div>
                  <p className="text-sm font-medium text-[#231A16]">{p.name}</p>
                  <p className="text-xs text-[#6B5B53] tabular-nums">
                    Produk jadi · sisa {p.stock} pcs (min {p.lowStockThreshold})
                  </p>
                </div>
                <span className={`text-xs font-semibold shrink-0 ${p.stock === 0 ? 'text-[#B91C1C]' : 'text-[#C26D1F]'}`}>
                  {p.stock === 0 ? 'Habis' : 'Menipis'}
                </span>
              </button>
            ))}

            {metrics.lowBmhp.slice(0, 4).map((b) => (
              <button
                key={`lb-${b.id}`}
                type="button"
                onClick={() => onNavigateTab('stock', 'bmhp')}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FDFBF7] px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
              >
                <div>
                  <p className="text-sm font-medium text-[#231A16]">{b.name}</p>
                  <p className="text-xs text-[#6B5B53] tabular-nums">
                    BMHP {b.type === 'bahan' ? 'bahan baku' : 'kemasan'} · sisa {b.stock} {b.unit} (min {b.minStock})
                  </p>
                </div>
                <span className={`text-xs font-semibold shrink-0 ${b.stock === 0 ? 'text-[#B91C1C]' : 'text-[#C26D1F]'}`}>
                  {b.stock === 0 ? 'Habis' : 'Restock'}
                </span>
              </button>
            ))}

            {metrics.newOnlineCount === 0 && metrics.alertCount === 0 && (
              <p className="py-6 text-sm text-[#6B5B53] text-center">
                Semua stok produk, BMHP, dan pesanan online dalam kondisi aman.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Riwayat Transaksi Lengkap (Cloud POS & Online) */}
      {(() => {
        const cleanQuery = txSearch.trim().toLowerCase();
        const historyList = filteredTx.filter((tx) => {
          if (txSourceFilter !== 'all' && tx.source !== txSourceFilter) return false;
          if (!cleanQuery) return true;
          const itemsStr = (tx.items || []).map((it) => it.name).join(' ').toLowerCase();
          return (
            tx.orderNumber.toLowerCase().includes(cleanQuery) ||
            tx.customerName.toLowerCase().includes(cleanQuery) ||
            itemsStr.includes(cleanQuery)
          );
        });

        return (
          <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-base text-[#231A16]">
                  Riwayat Transaksi Lengkap ({periodRangeLabel})
                </h3>
                <p className="text-xs text-[#6B5B53]">
                  Log seluruh penjualan lunas POS Kasir &amp; Online tersimpan di Cloud ({historyList.length} ditampilkan).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 bg-[#FDFBF7] border border-[#EAE0D2] rounded-xl p-1">
                  {[
                    { id: 'all', label: 'Semua' },
                    { id: 'pos', label: 'Kasir POS' },
                    { id: 'online', label: 'Online' },
                  ].map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => setTxSourceFilter(src.id as 'all' | 'pos' | 'online')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                        txSourceFilter === src.id
                          ? 'bg-[#231A16] text-white'
                          : 'text-[#6B5B53] hover:text-[#231A16]'
                      }`}
                    >
                      {src.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-[#8E7D74] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    placeholder="Cari no. order / pelanggan..."
                    className="w-full rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] pl-8 pr-3 py-1.5 text-xs outline-none focus:border-[#C26D1F]"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left min-w-[740px]">
                <thead className="text-[#6B5B53] border-b border-[#EAE0D2]">
                  <tr>
                    <th className="pb-2.5 font-medium">No. Order &amp; Waktu</th>
                    <th className="pb-2.5 font-medium">Sumber</th>
                    <th className="pb-2.5 font-medium">Pelanggan &amp; Menu</th>
                    <th className="pb-2.5 font-medium">Metode</th>
                    <th className="pb-2.5 font-medium text-right">Total</th>
                    <th className="pb-2.5 font-medium text-right">Est. Laba</th>
                    <th className="pb-2.5 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3ECE1]">
                  {historyList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#6B5B53]">
                        Tidak ada riwayat transaksi yang cocok pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    historyList.map((tx) => {
                      const profitVal = getTxProfit(tx);
                      const matchedOrder =
                        tx.source === 'online'
                          ? orders.find((o) => o.orderNumber === tx.orderNumber)
                          : undefined;
                      const itemsSummary = (tx.items || [])
                        .map((it) => `${it.name} (${it.qty}x)`)
                        .join(', ');
                      return (
                        <tr key={tx.id} className="hover:bg-[#FDFBF7] transition-colors">
                          <td className="py-3 pr-3 align-top">
                            <p className="font-mono font-bold text-[#231A16]">#{tx.orderNumber}</p>
                            <p className="text-[11px] text-[#6B5B53] tabular-nums">
                              {formatDateTime(tx.createdAt)}
                            </p>
                          </td>
                          <td className="py-3 pr-3 align-top whitespace-nowrap">
                            <span
                              className={`font-semibold ${
                                tx.source === 'online' ? 'text-sky-800' : 'text-[#9C5312]'
                              }`}
                            >
                              {tx.source === 'online' ? 'Online' : 'Kasir POS'}
                            </span>
                          </td>
                          <td className="py-3 pr-3 align-top max-w-[240px]">
                            <p className="font-semibold text-[#231A16] truncate">{tx.customerName}</p>
                            <p className="text-[11px] text-[#6B5B53] line-clamp-2">{itemsSummary}</p>
                          </td>
                          <td className="py-3 pr-3 align-top uppercase font-medium text-[#4A3D36]">
                            {tx.paymentMethod.replace('_', ' ')}
                          </td>
                          <td className="py-3 pr-3 align-top text-right tabular-nums font-bold text-[#231A16] whitespace-nowrap">
                            {formatRp(tx.total)}
                          </td>
                          <td className="py-3 pr-3 align-top text-right tabular-nums font-semibold text-emerald-800 whitespace-nowrap">
                            {formatRp(profitVal)}
                            {tx.profitPending && (
                              <span className="block text-[10px] font-normal text-amber-700">
                                Sinkronisasi...
                              </span>
                            )}
                          </td>
                          <td className="py-3 align-top text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {onOpenReceipt && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenReceipt({
                                      orderNumber: tx.orderNumber,
                                      date: formatDateTime(tx.createdAt),
                                      customerName: tx.customerName,
                                      customerPhone: matchedOrder?.customerPhone,
                                      items: tx.items || [],
                                      subtotal: matchedOrder?.subtotal,
                                      shippingFee: matchedOrder?.shippingFee,
                                      total: tx.total,
                                      paymentMethod: tx.paymentMethod,
                                      statusLabel: 'LUNAS',
                                      source: tx.source,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-[11px] font-semibold text-[#231A16] cursor-pointer"
                                >
                                  <Printer className="w-3 h-3" />
                                  Struk
                                </button>
                              )}
                              {onSyncTxToSheets && (
                                <button
                                  type="button"
                                  disabled={syncingTxId === tx.id}
                                  onClick={async () => {
                                    setSyncingTxId(tx.id);
                                    try {
                                      await onSyncTxToSheets(tx);
                                    } finally {
                                      setSyncingTxId(null);
                                    }
                                  }}
                                  title="Kirim ulang transaksi ini ke Google Sheets"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#EAE0D2] bg-white hover:bg-emerald-50 text-[11px] font-semibold text-emerald-800 cursor-pointer disabled:opacity-60"
                                >
                                  {syncingTxId === tx.id ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <FileSpreadsheet className="w-3 h-3" />
                                  )}
                                  Sheets
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {onLoadMoreTransactions && transactions.length >= txLimit && (
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={onLoadMoreTransactions}
                  className="px-4 py-2 rounded-xl border border-[#EAE0D2] bg-[#FDFBF7] hover:bg-[#F7F1E7] text-xs font-semibold text-[#231A16] cursor-pointer"
                >
                  Muat Lebih Banyak (+100 Transaksi)
                </button>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
