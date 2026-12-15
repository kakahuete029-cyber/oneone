import {
  Activity,
  Award,
  BarChart3,
  Briefcase,
  Building2,
  CalendarDays,
  Compass,
  Coins,
  Home,
  Inbox,
  Newspaper,
  SearchCheck,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Swords,
  Users,
  X,
} from 'lucide-react';
import type { ComponentType } from 'react';

export type CareerScreenId =
  | 'dashboard'
  | 'squad'
  | 'playerProfile'
  | 'tactics'
  | 'training'
  | 'calendar'
  | 'matchCenter'
  | 'competitions'
  | 'transfers'
  | 'scouting'
  | 'academy'
  | 'staff'
  | 'finances'
  | 'club'
  | 'statistics'
  | 'news'
  | 'inbox'
  | 'history'
  | 'settings';

export const SCREEN_LABELS: Record<CareerScreenId, string> = {
  dashboard: 'Inicio',
  squad: 'Plantilla',
  playerProfile: 'Perfil de jugador',
  tactics: 'Tácticas',
  training: 'Entrenamiento',
  calendar: 'Calendario',
  matchCenter: 'Partidos',
  competitions: 'Competiciones',
  transfers: 'Fichajes',
  scouting: 'Ojeo',
  academy: 'Cantera',
  staff: 'Cuerpo técnico',
  finances: 'Finanzas',
  club: 'Club',
  statistics: 'Estadísticas',
  news: 'Noticias',
  inbox: 'Bandeja de entrada',
  history: 'Historia del club',
  settings: 'Configuración',
};

interface NavGroup {
  heading?: string;
  items: { id: CareerScreenId; label: string; icon: ComponentType<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    items: [{ id: 'dashboard', label: 'Inicio', icon: Home }],
  },
  {
    heading: 'PRIMER EQUIPO',
    items: [
      { id: 'squad', label: 'Plantilla', icon: Users },
      { id: 'tactics', label: 'Tácticas', icon: Sliders },
      { id: 'training', label: 'Entrenamiento', icon: Activity },
      { id: 'calendar', label: 'Calendario', icon: CalendarDays },
      { id: 'matchCenter', label: 'Partidos', icon: Swords },
    ],
  },
  {
    heading: 'MERCADO Y FUTURO',
    items: [
      { id: 'competitions', label: 'Competiciones', icon: Award },
      { id: 'transfers', label: 'Fichajes', icon: Briefcase },
      { id: 'scouting', label: 'Ojeo', icon: SearchCheck },
      { id: 'academy', label: 'Cantera', icon: Sparkles },
    ],
  },
  {
    heading: 'ESTRUCTURA',
    items: [
      { id: 'staff', label: 'Cuerpo técnico', icon: Shield },
      { id: 'finances', label: 'Finanzas', icon: Coins },
      { id: 'club', label: 'Club', icon: Building2 },
    ],
  },
  {
    heading: 'MEDIOS Y DATOS',
    items: [
      { id: 'statistics', label: 'Estadísticas', icon: BarChart3 },
      { id: 'news', label: 'Noticias', icon: Newspaper },
      { id: 'inbox', label: 'Bandeja de entrada', icon: Inbox },
      { id: 'history', label: 'Historia del club', icon: Compass },
    ],
  },
  {
    items: [{ id: 'settings', label: 'Configuración', icon: Settings }],
  },
];

export interface SidebarProps {
  activeScreen: CareerScreenId;
  unreadInbox: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelect: (screen: CareerScreenId) => void;
}

export function Sidebar({
  activeScreen,
  unreadInbox,
  mobileOpen,
  onCloseMobile,
  onSelect,
}: SidebarProps) {
  const navContent = (
    <nav
      aria-label="Menú principal del club"
      className="flex h-full flex-col gap-2.5 overflow-y-auto bg-[#0A111E] px-2.5 py-3 text-xs select-none"
    >
      <div className="flex items-center justify-between px-2 pb-1 lg:hidden">
        <span className="font-display text-sm font-extrabold tracking-widest text-[#10B981]">
          11 CONTRA 11
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Cerrar menú"
          className="cursor-pointer rounded p-1 text-[#94A3B8] hover:bg-[#131E31] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {NAV_GROUPS.map((group, gIdx) => (
        <div
          key={gIdx}
          className={gIdx > 0 ? 'space-y-0.5 border-t border-slate-800/80 pt-2' : 'space-y-0.5'}
        >
          {group.heading && (
            <div className="px-2.5 pb-1 text-[9px] font-bold tracking-[0.12em] text-slate-500">
              {group.heading}
            </div>
          )}
          {group.items.map((item) => {
            const Icon = item.icon;
            const selected =
              activeScreen === item.id || (activeScreen === 'playerProfile' && item.id === 'squad');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelect(item.id);
                  onCloseMobile();
                }}
                className={`relative flex w-full cursor-pointer items-center justify-between rounded px-2.5 py-1.5 text-left font-semibold transition-colors ${
                  selected
                    ? 'bg-[#132238] text-white'
                    : 'text-[#94A3B8] hover:bg-[#101B2E] hover:text-slate-100'
                }`}
              >
                {selected && (
                  <span
                    className="absolute left-0 top-1 bottom-1 w-0.5 rounded-r bg-[#10B981]"
                    aria-hidden="true"
                  />
                )}
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${selected ? 'text-[#10B981]' : 'text-slate-400'}`}
                  />
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                </span>
                {item.id === 'inbox' && unreadInbox > 0 && (
                  <span className="ml-1.5 shrink-0 rounded bg-[#F43F5E] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-white">
                    {unreadInbox}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <>
      <aside className="hidden w-56 shrink-0 border-r border-slate-800/80 bg-[#0A111E] lg:block">
        {navContent}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/75 lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <aside className="h-full w-64 border-r border-slate-800 bg-[#0A111E] shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
