import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Boxes,
  CheckCheck,
  Package,
  ReceiptText,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import type { NotificationItem, NotificationTargetTab, UserRole } from '../types';
import { formatDateTime } from '../lib/format';

interface NotificationBellProps {
  notifications: NotificationItem[];
  userRole: UserRole | null;
  currentEmailKey: string;
  canDelete: boolean;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onDelete: (id: string) => void;
  onClearRead: (ids: string[]) => void;
  onNavigate: (tab: NotificationTargetTab, targetId: string) => void;
}

type NotifFilter = 'all' | 'orders' | 'pos' | 'products' | 'bmhp';

const KASIR_ALLOWED_TYPES = new Set<NotificationItem['type']>([
  'online_order',
  'pos_sale',
  'product_low',
  'product_out',
]);

export function NotificationBell({
  notifications,
  userRole,
  currentEmailKey,
  canDelete,
  onMarkRead,
  onMarkAllRead,
  onDelete,
  onClearRead,
  onNavigate,
}: NotificationBellProps) {
  const isKasir = userRole === 'kasir';
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<NotifFilter>(isKasir ? 'orders' : 'all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isKasir && (filter === 'all' || filter === 'bmhp')) {
      setFilter('orders');
    } else if (!isKasir && filter !== 'all' && filter !== 'orders' && filter !== 'pos' && filter !== 'products' && filter !== 'bmhp') {
      setFilter('all');
    }
  }, [isKasir, filter]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setConfirmClearOpen(false);
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const isReadByMe = (n: NotificationItem): boolean => {
    if (Array.isArray(n.readBy)) {
      return currentEmailKey ? n.readBy.includes(currentEmailKey) : Boolean(n.isRead);
    }
    return Boolean(n.isRead);
  };

  // Defense-in-depth: never expose BMHP notifications to Kasir
  const visibleByRole = isKasir
    ? notifications.filter((n) => KASIR_ALLOWED_TYPES.has(n.type))
    : notifications;

  const unreadCount = visibleByRole.filter((n) => !isReadByMe(n)).length;
  const readItems = visibleByRole.filter((n) => isReadByMe(n));

  const tabs: Array<{ id: NotifFilter; label: string }> = isKasir
    ? [
        { id: 'orders', label: 'Pesanan Online' },
        { id: 'pos', label: 'POS' },
        { id: 'products', label: 'Produk' },
      ]
    : [
        { id: 'all', label: 'Semua' },
        { id: 'orders', label: 'Pesanan Online' },
        { id: 'pos', label: 'POS' },
        { id: 'products', label: 'Produk' },
        { id: 'bmhp', label: 'BMHP' },
      ];

  const countForTab = (tabId: NotifFilter): number =>
    visibleByRole.filter((n) => {
      if (isReadByMe(n)) return false;
      if (tabId === 'orders') return n.type === 'online_order';
      if (tabId === 'pos') return n.type === 'pos_sale';
      if (tabId === 'products') return n.type === 'product_low' || n.type === 'product_out';
      if (tabId === 'bmhp') return n.type === 'bmhp_low' || n.type === 'bmhp_out';
      return true;
    }).length;

  const filtered = visibleByRole.filter((n) => {
    if (filter === 'orders') return n.type === 'online_order';
    if (filter === 'pos') return n.type === 'pos_sale';
    if (filter === 'products') return n.type === 'product_low' || n.type === 'product_out';
    if (filter === 'bmhp') return n.type === 'bmhp_low' || n.type === 'bmhp_out';
    return true;
  });

  const renderIcon = (type: NotificationItem['type']) => {
    if (type === 'online_order') {
      return (
        <div className="w-8 h-8 rounded-lg bg-rose-50 text-[#BE123C] flex items-center justify-center shrink-0">
          <ShoppingBag className="w-4 h-4" />
        </div>
      );
    }
    if (type === 'pos_sale') {
      return (
        <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
          <ReceiptText className="w-4 h-4" />
        </div>
      );
    }
    if (type === 'product_low' || type === 'product_out') {
      return (
        <div className="w-8 h-8 rounded-lg bg-amber-50 text-[#C26D1F] flex items-center justify-center shrink-0">
          <Package className="w-4 h-4" />
        </div>
      );
    }
    return (
      <div className="w-8 h-8 rounded-lg bg-stone-100 text-[#6B5B53] flex items-center justify-center shrink-0">
        <Boxes className="w-4 h-4" />
      </div>
    );
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setConfirmClearOpen(false);
        }}
        className="relative inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] text-[#231A16] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C26D1F]"
        aria-label={`Notifikasi (${unreadCount} belum dibaca)`}
      >
        <Bell className="w-[18px] h-[18px]" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[#BE123C] text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute right-3 sm:right-0 left-3 sm:left-auto top-16 sm:top-12 z-[60] sm:w-[410px] bg-white border border-[#EAE0D2] rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[78vh]">
          <div className="px-4 py-3.5 border-b border-[#EAE0D2] flex items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold text-sm text-[#231A16]">Notifikasi Toko</h3>
              <p className="text-xs text-[#6B5B53] tabular-nums">
                {unreadCount} belum dibaca · status akun Anda
              </p>
            </div>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-[#C26D1F] hover:bg-amber-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Tandai semua
                </button>
              )}
              {canDelete && readItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmClearOpen((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-[#B91C1C] hover:bg-rose-50 transition-colors cursor-pointer whitespace-nowrap"
                  title="Hapus semua notifikasi yang sudah dibaca"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Bersihkan
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setConfirmClearOpen(false);
                }}
                className="p-1.5 rounded-lg text-[#6B5B53] hover:bg-[#F7F1E7] cursor-pointer"
                aria-label="Tutup panel notifikasi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {canDelete && confirmClearOpen && readItems.length > 0 && (
            <div className="px-4 py-2.5 bg-rose-50 border-b border-rose-200 flex items-center justify-between gap-2 text-xs">
              <span className="text-[#9F1239] font-medium">
                Hapus {readItems.length} log notifikasi yang sudah dibaca?
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmClearOpen(false)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-[#4A3D36] font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearRead(readItems.map((n) => n.id));
                    setConfirmClearOpen(false);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold cursor-pointer"
                >
                  Ya, Hapus
                </button>
              </div>
            </div>
          )}

          <div className="px-3 py-2 border-b border-[#EAE0D2] bg-[#FDFBF7] flex items-center gap-1 overflow-x-auto no-scrollbar">
            {tabs.map((item) => {
              const tabUnread = countForTab(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    filter === item.id
                      ? 'bg-[#231A16] text-white'
                      : 'text-[#6B5B53] hover:bg-[#EAE0D2]/50 hover:text-[#231A16]'
                  }`}
                >
                  <span>{item.label}</span>
                  {tabUnread > 0 && (
                    <span
                      className={`text-[10px] font-bold tabular-nums ${
                        filter === item.id ? 'text-amber-300' : 'text-[#BE123C]'
                      }`}
                    >
                      {tabUnread}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="overflow-y-auto divide-y divide-[#F0E8DC] flex-1">
            {filtered.length === 0 ? (
              <div className="py-10 px-6 text-center text-sm text-[#6B5B53]">
                Belum ada notifikasi pada kategori ini.
              </div>
            ) : (
              filtered.map((n) => {
                const isRead = isReadByMe(n);
                return (
                  <div
                    key={n.id}
                    className={`flex items-start gap-2.5 px-4 py-3.5 transition-colors hover:bg-[#FDFBF7] ${
                      !isRead ? 'bg-amber-50/40' : 'bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (!isRead) onMarkRead(n.id);
                        onNavigate(n.targetTab, n.targetId);
                        setOpen(false);
                        setConfirmClearOpen(false);
                      }}
                      className="flex items-start gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      {renderIcon(n.type)}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={`text-sm leading-snug ${
                              !isRead
                                ? 'font-semibold text-[#231A16]'
                                : 'font-medium text-[#6B5B53]'
                            }`}
                          >
                            {n.title}
                          </p>
                          <span
                            className={`text-[10px] font-semibold shrink-0 ${
                              !isRead ? 'text-[#BE123C]' : 'text-[#8E7D74]'
                            }`}
                          >
                            {!isRead ? 'Baru' : 'Dibaca'}
                          </span>
                        </div>
                        <p
                          className={`text-xs mt-0.5 leading-relaxed ${
                            !isRead ? 'text-[#4A3D36]' : 'text-[#8E7D74]'
                          }`}
                        >
                          {n.message}
                        </p>
                        <p className="text-[11px] text-[#8E7D74] mt-1 tabular-nums">
                          {formatDateTime(n.createdAt)}
                        </p>
                      </div>
                    </button>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(n.id);
                        }}
                        aria-label={`Hapus notifikasi ${n.title}`}
                        title="Hapus notifikasi"
                        className="p-1.5 rounded-lg text-[#8E7D74] hover:text-[#B91C1C] hover:bg-rose-50 transition-colors shrink-0 cursor-pointer mt-0.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
