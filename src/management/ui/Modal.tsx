import type { ReactNode } from 'react';

export interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  maxWidthClass?: string;
}

export function Modal({ title, onClose, children, maxWidthClass = 'max-w-2xl' }: ModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-label={title}
        className={`flex max-h-[88vh] w-full ${maxWidthClass} flex-col overflow-hidden rounded-md border border-slate-700/80 bg-[#0D1524] text-slate-100 shadow-2xl`}
      >
        <header className="flex items-center justify-between border-b border-slate-800 bg-[#0A111E] px-4 py-2.5">
          <strong className="text-xs font-extrabold uppercase tracking-wider text-slate-100">
            {title}
          </strong>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded border border-slate-700/80 bg-[#131E31] px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:bg-[#1E2E49] hover:text-white"
          >
            Cerrar ✕
          </button>
        </header>
        <div className="overflow-y-auto p-4">{children}</div>
      </section>
    </div>
  );
}
