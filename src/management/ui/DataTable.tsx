import type { ReactNode } from 'react';

export interface DataColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'center' | 'right';
  render: (row: T, index: number) => ReactNode;
}

export interface DataTableProps<T> {
  rows: readonly T[];
  columns: readonly DataColumn<T>[];
  rowKey: (row: T, index: number) => string;
  onRowClick?: (row: T) => void;
  highlightRow?: (row: T) => boolean;
  emptyText?: string;
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  onRowClick,
  highlightRow,
  emptyText = 'Sin registros disponibles.',
}: DataTableProps<T>) {
  if (rows.length === 0) {
    return (
      <div className="rounded-md border border-slate-800 bg-[#0D1524] p-6 text-center text-xs text-slate-400">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-md border border-slate-800 bg-[#0D1524]">
      <table className="fm-table w-full border-collapse text-left text-xs">
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                className={`px-3 py-2 whitespace-nowrap ${
                  col.align === 'right'
                    ? 'text-right'
                    : col.align === 'center'
                      ? 'text-center'
                      : 'text-left'
                }`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => {
            const active = highlightRow?.(row);
            return (
              <tr
                key={rowKey(row, idx)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`transition-colors ${
                  active ? 'bg-emerald-950/35' : idx % 2 === 1 ? 'bg-[#0F182A]/55 hover:bg-[#18263E]' : 'hover:bg-[#18263E]'
                } ${onRowClick ? 'cursor-pointer' : ''}`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-3 py-1.5 text-slate-100 whitespace-nowrap ${
                      col.align === 'right'
                        ? 'text-right tabular-nums'
                        : col.align === 'center'
                          ? 'text-center tabular-nums'
                          : 'text-left'
                    }`}
                  >
                    {col.render(row, idx)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
