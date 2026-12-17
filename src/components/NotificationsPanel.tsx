import { AlertTriangle, Bell, CheckCheck, Info, X, XCircle } from 'lucide-react';
import type { NotificationItem } from '../types/svms';
import { formatShortDate } from '../utils/fleetMetrics';

interface NotificationsPanelProps {
  open: boolean;
  notifications: NotificationItem[];
  onClose: () => void;
  onMarkAllRead: () => void;
  onSelectNotification: (item: NotificationItem) => void;
}

export function NotificationsPanel({
  open,
  notifications,
  onClose,
  onMarkAllRead,
  onSelectNotification,
}: NotificationsPanelProps) {
  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50">
      <div className="w-full max-w-md bg-white dark:bg-[#0D182D] h-full border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-[#0B162C] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Bell className="h-4 w-4 text-cyan-400" />
            <h2 className="font-display text-base font-bold">
              Notifications ({unreadCount} Unread)
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-xs font-medium text-cyan-200"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md text-slate-300 hover:text-white"
              aria-label="Close notifications"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {notifications.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No fleet alerts or notifications at this time.
            </div>
          ) : (
            notifications.map((n) => {
              const Icon =
                n.severity === 'critical'
                  ? XCircle
                  : n.severity === 'warning'
                    ? AlertTriangle
                    : Info;
              const iconColor =
                n.severity === 'critical'
                  ? 'text-red-600 dark:text-red-400'
                  : n.severity === 'warning'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-cyan-600 dark:text-cyan-400';

              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => onSelectNotification(n)}
                  className={`w-full text-left px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-start gap-3 ${
                    n.read ? 'opacity-75' : 'bg-cyan-50/35 dark:bg-cyan-950/30'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${iconColor}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        {n.title}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
                        {formatShortDate(n.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {n.message}
                    </p>
                    <p className="mt-1.5 text-[11px] font-medium text-cyan-800 dark:text-cyan-400">
                      {n.category} Alert · Open module
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
