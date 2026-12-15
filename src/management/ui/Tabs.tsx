export interface TabItem<T extends string> {
  id: T;
  label: string;
}

export interface TabsProps<T extends string> {
  items: readonly TabItem<T>[];
  active: T;
  onChange: (id: T) => void;
}

export function Tabs<T extends string>({ items, active, onChange }: TabsProps<T>) {
  return (
    <div className="flex flex-wrap gap-1 border-b border-slate-800/90 pb-2">
      {items.map((item) => {
        const isActive = active === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            className={`cursor-pointer rounded px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
              isActive
                ? 'border border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                : 'border border-transparent bg-[#0F182A] text-slate-400 hover:bg-[#16233A] hover:text-slate-100'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
