import { Archive, ArchiveRestore } from 'lucide-react';
import { useState } from 'react';
import type { CareerState } from '../../career/CareerState';
import { markAllInboxRead, toggleInboxArchive } from '../../career/NewsEngine';
import type { CareerScreenId } from '../layout/Sidebar';
import { Tabs } from '../ui/Tabs';

export interface InboxProps {
  state: CareerState;
  onNavigate: (screen: CareerScreenId) => void;
  onRefresh: () => void;
}

export function Inbox({ state, onNavigate, onRefresh }: InboxProps) {
  const [tab, setTab] = useState<'active' | 'archived' | 'all'>('active');

  const unreadCount = state.inbox.filter((m) => !m.read && !m.archived).length;
  const visibleMessages = state.inbox.filter((m) => {
    if (tab === 'active') return !m.archived;
    if (tab === 'archived') return Boolean(m.archived);
    return true;
  });

  const handleMarkAllRead = () => {
    markAllInboxRead(state);
    onRefresh();
  };

  const toggleRead = (id: string) => {
    const target = state.inbox.find((m) => m.id === id);
    if (!target) return;
    target.read = !target.read;
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
            BANDEJA DE ENTRADA
          </h1>
          <p className="text-xs text-slate-400">
            {unreadCount} mensajes sin leer · Comunicaciones del cuerpo técnico, ojeadores y directiva
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="cursor-pointer rounded border border-slate-700 bg-[#131E31] px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-[#1B2B45]"
          >
            Marcar todo como leído
          </button>
        )}
      </div>

      <Tabs
        active={tab}
        onChange={setTab}
        items={[
          { id: 'active', label: `Activos (${state.inbox.filter((m) => !m.archived).length})` },
          { id: 'archived', label: `Archivados (${state.inbox.filter((m) => m.archived).length})` },
          { id: 'all', label: `Todos (${state.inbox.length})` },
        ]}
      />

      {visibleMessages.length === 0 ? (
        <div className="rounded-md border border-slate-800 bg-[#0D1524] p-6 text-center text-xs text-slate-400">
          No hay mensajes en esta carpeta.
        </div>
      ) : (
        <div className="space-y-2">
          {visibleMessages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-md border p-4 transition-colors ${
                msg.read
                  ? 'border-slate-800 bg-[#0D1524]'
                  : 'border-emerald-500/35 bg-[#121F34]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  {!msg.read && (
                    <span className="h-2 w-2 rounded-full bg-[#10B981]" aria-label="No leído" />
                  )}
                  <strong className="text-sky-400">{msg.from}</strong>
                  <span className="tabular-nums text-slate-400">· {msg.date}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {msg.actionScreen && (
                    <button
                      type="button"
                      onClick={() => {
                        msg.read = true;
                        onRefresh();
                        onNavigate(msg.actionScreen as CareerScreenId);
                      }}
                      className="cursor-pointer rounded bg-[#10B981] px-2.5 py-1 text-[11px] font-extrabold text-slate-950"
                    >
                      Abrir sección →
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleRead(msg.id)}
                    className="cursor-pointer rounded border border-slate-700 bg-[#131E31] px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:text-white"
                  >
                    {msg.read ? 'No leído' : 'Leído'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      toggleInboxArchive(state, msg.id);
                      onRefresh();
                    }}
                    title={msg.archived ? 'Restaurar a activos' : 'Archivar mensaje'}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-700 bg-[#131E31] px-2 py-1 text-[11px] font-bold text-slate-300 hover:text-white"
                  >
                    {msg.archived ? (
                      <ArchiveRestore className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Archive className="h-3.5 w-3.5 text-slate-400" />
                    )}
                    <span>{msg.archived ? 'Restaurar' : 'Archivar'}</span>
                  </button>
                </div>
              </div>
              <h2 className="mt-1.5 text-sm font-extrabold text-white">{msg.subject}</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">{msg.body}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
