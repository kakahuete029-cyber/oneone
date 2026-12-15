import { useState, type ReactNode } from 'react';
import type { CareerClub, CareerState } from '../../career/CareerState';
import { getNextUserMatch, getTodaysUserMatch } from '../../career/CareerEngine';
import { Header } from './Header';
import { Sidebar, type CareerScreenId } from './Sidebar';

export interface ManagementLayoutProps {
  state: CareerState;
  userClub: CareerClub;
  activeScreen: CareerScreenId;
  statusBanner?: string | null;
  canGoBack?: boolean;
  canGoForward?: boolean;
  onBack?: () => void;
  onForward?: () => void;
  onNavigate: (screen: CareerScreenId) => void;
  onSelectPlayer: (playerId: string) => void;
  onContinue: () => void;
  children: ReactNode;
}

export function ManagementLayout({
  state,
  userClub,
  activeScreen,
  statusBanner,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  onNavigate,
  onSelectPlayer,
  onContinue,
  children,
}: ManagementLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const unreadInbox = state.inbox.filter((m) => !m.read && !m.archived).length;
  const todaysMatch = getTodaysUserMatch(state);
  const nextMatch = todaysMatch ?? getNextUserMatch(state);
  const hasMatchToday = Boolean(todaysMatch);

  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden bg-[#070C16] text-slate-100">
      <Header
        state={state}
        userClub={userClub}
        activeScreen={activeScreen}
        hasMatchToday={hasMatchToday}
        nextMatch={nextMatch}
        canGoBack={canGoBack}
        canGoForward={canGoForward}
        onBack={onBack}
        onForward={onForward}
        onToggleMobileMenu={() => setMobileOpen(true)}
        onContinue={onContinue}
        onSelectPlayer={onSelectPlayer}
        onOpenCompetitions={() => onNavigate('competitions')}
        onOpenInbox={() => onNavigate('inbox')}
        onOpenMatchCenter={() => onNavigate('matchCenter')}
      />

      <div className="flex min-h-0 flex-1">
        <Sidebar
          activeScreen={activeScreen}
          unreadInbox={unreadInbox}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
          onSelect={onNavigate}
        />

        <main className="min-w-0 flex-1 overflow-y-auto bg-[#070C16] p-3 sm:p-5">
          {statusBanner && (
            <div
              role="status"
              className="mb-4 rounded border border-emerald-500/40 bg-emerald-950/35 px-4 py-2 text-xs font-bold text-emerald-300"
            >
              {statusBanner}
            </div>
          )}
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
