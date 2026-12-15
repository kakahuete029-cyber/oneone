import { Search } from 'lucide-react';
import { useState } from 'react';
import type { CareerState } from '../../career/CareerState';

export interface GlobalSearchProps {
  state: CareerState;
  onSelectPlayer: (playerId: string) => void;
  onNavigateClub: () => void;
}

export function GlobalSearch({ state, onSelectPlayer, onNavigateClub }: GlobalSearchProps) {
  const [query, setQuery] = useState('');
  const trimmed = query.trim().toLowerCase();

  const playerMatches =
    trimmed.length >= 2
      ? state.players
          .filter((p) => `${p.firstName} ${p.lastName} ${p.displayName}`.toLowerCase().includes(trimmed))
          .slice(0, 6)
      : [];

  const clubMatches =
    trimmed.length >= 2
      ? state.clubs
          .filter((c) => `${c.id} ${c.name}`.toLowerCase().includes(trimmed))
          .slice(0, 4)
      : [];

  return (
    <div className="relative w-40 md:w-56">
      <div className="flex items-center gap-1.5 rounded border border-slate-800 bg-[#131E31] px-2.5 py-1.5">
        <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        <input
          type="search"
          aria-label="Buscar jugadores o clubes"
          placeholder="Buscar jugador o club..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-500 outline-none"
        />
      </div>

      {trimmed.length >= 2 && (playerMatches.length > 0 || clubMatches.length > 0) && (
        <div className="absolute right-0 left-0 top-full z-40 mt-1 overflow-hidden rounded border border-slate-700 bg-[#0D1524] shadow-2xl">
          {playerMatches.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                onSelectPlayer(p.id);
                setQuery('');
              }}
              className="flex w-full cursor-pointer items-center justify-between border-b border-slate-800/70 px-3 py-2 text-left text-xs hover:bg-[#192841]"
            >
              <span className="truncate font-semibold text-slate-100">
                {p.firstName} {p.lastName}
              </span>
              <span className="ml-2 shrink-0 font-mono text-[10px] font-bold text-[#10B981]">
                {p.primaryPosition} · {p.clubId ?? 'Libre'}
              </span>
            </button>
          ))}
          {clubMatches.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                onNavigateClub();
                setQuery('');
              }}
              className="flex w-full cursor-pointer items-center justify-between border-b border-slate-800/70 px-3 py-2 text-left text-xs hover:bg-[#192841]"
            >
              <span className="truncate font-semibold text-sky-400">{c.name}</span>
              <span className="ml-2 shrink-0 text-[10px] text-slate-400">{c.division}ª Div</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
