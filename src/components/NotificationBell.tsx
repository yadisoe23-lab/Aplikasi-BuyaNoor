import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Package, ShoppingBag, Boxes, X } from 'lucide-react';
import type { NotificationItem, NotificationTargetTab } from '../types';
import { formatDateTime } from '../lib/format';

interface NotificationBellProps {
  notifications: NotificationItem[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onNavigate: (tab: NotificationTargetTab, targetId: string) => void;
}

type NotifFilter = 'all' | 'orders' | 'products' | 'bmhp';

export function NotificationBell({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onNavigate,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<NotifFilter>('all');
  const containerRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const filtered = notifications.filter((n) => {
    if (filter === 'orders') return n.type === 'online_order';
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
        onClick={() => setOpen((v) => !v)}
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
        <div className="fixed sm:absolute right-3 sm:right-0 left-3 sm:left-auto top-16 sm:top-12 z-[60] sm:w-[390px] bg-white border border-[#EAE0D2] rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[75vh]">
          <div className="px-4 py-3.5 border-b border-[#EAE0D2] flex items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold text-sm text-[#231A16]">Notifikasi Toko</h3>
              <p className="text-xs text-[#6B5B53] tabular-nums">
                {unreadCount} belum dibaca
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#C26D1F] hover:bg-amber-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Tandai semua
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-[#6B5B53] hover:bg-[#F7F1E7] cursor-pointer"
                aria-label="Tutup panel notifikasi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="px-3 py-2 border-b border-[#EAE0D2] bg-[#FDFBF7] flex items-center gap-1 overflow-x-auto no-scrollbar">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'orders', label: 'Pesanan' },
              { id: 'products', label: 'Produk' },
              { id: 'bmhp', label: 'BMHP' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id as NotifFilter)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  filter === item.id
                    ? 'bg-[#231A16] text-white'
                    : 'text-[#6B5B53] hover:bg-[#EAE0D2]/50 hover:text-[#231A16]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="overflow-y-auto divide-y divide-[#F0E8DC] flex-1">
            {filtered.length === 0 ? (
              <div className="py-10 px-6 text-center text-sm text-[#6B5B53]">
                Belum ada notifikasi pada kategori ini.
              </div>
            ) : (
              filtered.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    if (!n.isRead) onMarkRead(n.id);
                    onNavigate(n.targetTab, n.targetId);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-4 py-3.5 flex items-start gap-3 transition-colors cursor-pointer hover:bg-[#FDFBF7] ${
                    !n.isRead ? 'bg-amber-50/40' : 'bg-white'
                  }`}
                >
                  {renderIcon(n.type)}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className={`text-sm leading-snug ${!n.isRead ? 'font-semibold text-[#231A16]' : 'font-medium text-[#4A3D36]'}`}>
                        {n.title}
                      </p>
                      {!n.isRead && (
                        <span className="text-[10px] font-semibold text-[#BE123C] shrink-0">
                          Baru
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#6B5B53] mt-0.5 leading-relaxed">
                      {n.message}
                    </p>
                    <p className="text-[11px] text-[#8E7D74] mt-1 tabular-nums">
                      {formatDateTime(n.createdAt)}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
