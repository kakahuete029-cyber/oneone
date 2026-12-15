import { Bell } from 'lucide-react';
import type { CareerState } from '../../career/CareerState';

export interface NotificationsProps {
  state: CareerState;
  onOpenInbox: () => void;
}

export function Notifications({ state, onOpenInbox }: NotificationsProps) {
  const unread = state.inbox.filter((m) => !m.read && !m.archived).length;

  return (
    <button
      type="button"
      onClick={onOpenInbox}
      aria-label={`Bandeja de entrada (${unread} sin leer)`}
      className="relative inline-flex cursor-pointer items-center justify-center rounded border border-slate-800 bg-[#131E31] p-1.5 text-slate-100 transition-colors hover:bg-[#1C2C46]"
    >
      <Bell className="h-4 w-4 text-sky-400" />
      {unread > 0 && (
        <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded bg-[#F43F5E] px-1 text-[10px] font-extrabold tabular-nums text-white">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </button>
  );
}
