'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Loader2, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

export const PAGE_SIZES = [10, 25, 50];

/**
 * Estado de una tabla paginada en el servidor: búsqueda con espera, orden,
 * página y tamaño de página (recordado en el navegador con `storageKey`).
 */
export function useTableParams({ storageKey, defaults }) {
    const [query, setQuery] = useState(defaults.q ?? '');
    const [params, setParams] = useState({ q: '', page: 1, pageSize: 25, ...defaults });

    // Tamaño de página recordado (solo en el navegador).
    useEffect(() => {
        try {
            const n = Number(window.localStorage.getItem(storageKey));
            if (PAGE_SIZES.includes(n)) setParams((p) => ({ ...p, pageSize: n }));
        } catch {
            // Sin almacenamiento: se usa el valor por defecto.
        }
    }, [storageKey]);

    // Espera a que deje de escribir antes de buscar.
    useEffect(() => {
        const t = setTimeout(() => setParams((p) => (p.q === query ? p : { ...p, q: query, page: 1 })), 300);
        return () => clearTimeout(t);
    }, [query]);

    /** Cambia filtros u orden y vuelve a la primera página. */
    const update = useCallback((changes) => setParams((p) => ({ ...p, page: 1, ...changes })), []);

    /** Clic en un encabezado: misma columna invierte la dirección; otra columna empieza en `firstDir`. */
    const toggleSort = useCallback(
        (sort, firstDir = 'desc') =>
            setParams((p) => ({ ...p, page: 1, sort, dir: p.sort === sort ? (p.dir === 'asc' ? 'desc' : 'asc') : firstDir })),
        []
    );

    const setPage = useCallback((page) => setParams((p) => ({ ...p, page })), []);

    const setPageSize = useCallback(
        (pageSize) => {
            try {
                window.localStorage.setItem(storageKey, String(pageSize));
            } catch {
                // Sin almacenamiento: solo dura esta visita.
            }
            setParams((p) => ({ ...p, page: 1, pageSize }));
        },
        [storageKey]
    );

    return { query, setQuery, params, update, toggleSort, setPage, setPageSize };
}

/** Buscador de la barra de herramientas de la tabla. */
export function TableSearch({ value, onChange, placeholder, loading }) {
    return (
        <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className="pl-10" />
            {loading && <Loader2 className="absolute top-1/2 right-10 size-4 -translate-y-1/2 animate-spin text-accent" aria-label="Buscando" />}
        </div>
    );
}

function SortHeader({ column, sort, dir, onSort }) {
    const alignClass = column.align === 'right' ? 'text-right' : 'text-left';
    if (!column.sort) {
        return (
            <th scope="col" className={cn('px-4 py-2.5 font-medium text-muted-foreground', alignClass)}>
                {column.label}
            </th>
        );
    }
    const active = sort === column.sort;
    const Icon = !active ? ArrowUpDown : dir === 'asc' ? ArrowUp : ArrowDown;
    return (
        <th scope="col" aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={cn('px-2 py-1.5', alignClass)}>
            <button
                type="button"
                onClick={() => onSort(column.sort, column.firstDir)}
                className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-medium transition hover:bg-muted',
                    active ? 'text-foreground' : 'text-muted-foreground'
                )}
            >
                {column.label}
                <Icon className={cn('size-3.5', !active && 'opacity-50')} aria-hidden />
            </button>
        </th>
    );
}

export function Pager({ page, pageSize, total, onPage, onPageSize, loading }) {
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
    const to = Math.min(page * pageSize, total);
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm">
            <div className="flex items-center gap-2 text-muted-foreground">
                <span>Mostrar</span>
                <Select aria-label="Filas por página" value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))} className="h-9 w-[76px] py-1">
                    {PAGE_SIZES.map((n) => (
                        <option key={n} value={n}>
                            {n}
                        </option>
                    ))}
                </Select>
                <span>
                    · {from}–{to} de {total}
                </span>
            </div>
            <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => onPage(page - 1)} disabled={loading || page <= 1}>
                    <ChevronLeft aria-hidden /> Anterior
                </Button>
                <span className="hidden text-muted-foreground sm:inline">
                    {page} de {pages}
                </span>
                <Button type="button" variant="outline" size="sm" onClick={() => onPage(page + 1)} disabled={loading || page >= pages}>
                    Siguiente <ChevronRight aria-hidden />
                </Button>
            </div>
        </div>
    );
}

/**
 * Tabla del panel: encabezados ordenables en escritorio y lista en el celular.
 *
 * columns: [{ id, label, sort?, firstDir?, align?, className?, cell(row) }]
 * renderMobileRow(row): contenido de cada fila en el celular.
 * onRowClick(row) y selectedKey: filas seleccionables (opcional).
 */
export function DataTable({ columns, rows, rowKey = (r) => r.id, sort, dir, onSort, onRowClick, selectedKey, loading, emptyText, renderMobileRow }) {
    if (rows.length === 0) {
        return <p className="px-4 py-10 text-center text-sm text-muted-foreground">{emptyText}</p>;
    }

    const clickable = Boolean(onRowClick);

    return (
        <>
            <div className={cn('hidden overflow-x-auto md:block', loading && 'opacity-60')}>
                <table className="w-full text-sm">
                    <thead className="border-b bg-muted/40 text-xs">
                        <tr>
                            {columns.map((col) => (
                                <SortHeader key={col.id} column={col} sort={sort} dir={dir} onSort={onSort} />
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {rows.map((row) => {
                            const key = rowKey(row);
                            return (
                                <tr
                                    key={key}
                                    onClick={clickable ? () => onRowClick(row) : undefined}
                                    aria-selected={clickable ? key === selectedKey : undefined}
                                    className={cn(clickable && 'cursor-pointer transition hover:bg-muted/60', key === selectedKey && 'bg-muted')}
                                >
                                    {columns.map((col) => (
                                        <td key={col.id} className={cn('px-4 py-3', col.align === 'right' && 'text-right', col.className)}>
                                            {col.cell(row)}
                                        </td>
                                    ))}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            <ul className={cn('divide-y md:hidden', loading && 'opacity-60')}>
                {rows.map((row) => {
                    const key = rowKey(row);
                    return (
                        <li key={key}>
                            {clickable ? (
                                <button
                                    type="button"
                                    onClick={() => onRowClick(row)}
                                    aria-pressed={key === selectedKey}
                                    className={cn('w-full px-4 py-3 text-left transition hover:bg-muted/60', key === selectedKey && 'bg-muted')}
                                >
                                    {renderMobileRow(row)}
                                </button>
                            ) : (
                                <div className="px-4 py-3">{renderMobileRow(row)}</div>
                            )}
                        </li>
                    );
                })}
            </ul>
        </>
    );
}
