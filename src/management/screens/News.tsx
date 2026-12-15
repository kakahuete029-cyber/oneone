import { Search } from 'lucide-react';
import { useState } from 'react';
import type { CareerState, NewsArticle } from '../../career/CareerState';
import { Tabs } from '../ui/Tabs';

export interface NewsProps {
  state: CareerState;
}

type CategoryFilter = 'all' | NewsArticle['category'];

const CATEGORY_LABELS: Record<NewsArticle['category'], string> = {
  partido: 'Partidos',
  fichaje: 'Mercado',
  lesion: 'Parte médico',
  directiva: 'Directiva',
  cantera: 'Cantera',
  competicion: 'Competición',
  contrato: 'Contratos',
  ojeador: 'Ojeo',
  cuerpo_tecnico: 'Cuerpo técnico',
  jugador: 'Jugadores',
};

export function News({ state }: NewsProps) {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const articles = state.news
    .filter((n) => (filter === 'all' ? true : n.category === filter))
    .filter((n) => !q || `${n.title} ${n.body}`.toLowerCase().includes(q));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
            ACTUALIDAD Y PRENSA
          </h1>
          <p className="text-xs text-slate-400">
            Crónicas de jornada, movimientos del mercado, renovaciones y comunicados oficiales
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded border border-slate-700 bg-[#0D1524] px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar noticia..."
            className="w-44 bg-transparent text-xs text-white outline-none"
          />
        </div>
      </div>

      <Tabs
        active={filter}
        onChange={setFilter}
        items={[
          { id: 'all', label: 'Todas' },
          { id: 'partido', label: 'Partidos' },
          { id: 'fichaje', label: 'Fichajes' },
          { id: 'competicion', label: 'Competiciones' },
          { id: 'lesion', label: 'Lesiones' },
          { id: 'cantera', label: 'Cantera' },
          { id: 'directiva', label: 'Directiva' },
        ]}
      />

      {articles.length === 0 ? (
        <div className="rounded-md border border-slate-800 bg-[#0D1524] p-6 text-center text-xs text-slate-400">
          No hay noticias registradas en esta categoría por el momento.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {articles.map((article) => (
            <article
              key={article.id}
              className="rounded-md border border-slate-800 bg-[#0D1524] p-4"
            >
              <div className="mb-1.5 flex items-center justify-between text-[10px]">
                <span className="rounded border border-sky-500/35 bg-sky-500/15 px-2 py-0.5 font-extrabold uppercase tracking-wider text-sky-300">
                  {CATEGORY_LABELS[article.category] ?? article.category}
                </span>
                <span className="tabular-nums text-slate-400">{article.date}</span>
              </div>
              <h2 className="text-sm font-extrabold text-white">{article.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{article.body}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
