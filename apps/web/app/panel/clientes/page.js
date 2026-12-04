'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    Check,
    ChevronLeft,
    ChevronRight,
    Copy,
    Loader2,
    MessageCircle,
    Pencil,
    Plus,
    QrCode,
    Search,
    Trash2,
} from 'lucide-react';
import {
    CUSTOMER_PAGE_SIZES,
    DEFAULT_CUSTOMER_PAGE_SIZE,
    ROLES,
    TRASH_RETENTION_DAYS,
    formatColombianMobile,
    formatRelativeDays,
    formatShortDate,
} from '@rebono/shared';
import { customersApi, programsApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { usePanelSession } from '@/lib/session-context';
import { CardPreview } from '@/components/program/card-preview';
import { CustomerFormDialog } from '@/components/customers/customer-form-dialog';
import { useCardShare } from '@/components/customers/use-card-share';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const SOURCE_LABEL = { qr: 'QR', panel: 'Panel' };
const PAGE_SIZE_KEY = 'rebono.customers.pageSize';

const FILTERS = [
    { id: 'all', label: 'Todos' },
    { id: 'ready', label: 'Con premio listo' },
    { id: 'new_month', label: 'Nuevos este mes' },
];

// Columnas de la tabla. sort = clave de orden del API (sin sort: no se ordena por ella).
const COLUMNS = [
    { id: 'name', label: 'Nombre', sort: 'name' },
    { id: 'phone', label: 'Celular' },
    { id: 'stamps', label: 'Sellos', sort: 'stamps', align: 'right' },
    { id: 'last_stamp', label: 'Último sello', sort: 'last_stamp' },
    { id: 'created_at', label: 'Registro', sort: 'created_at' },
    { id: 'source', label: 'Origen' },
];

// Para el celular: un selector en lugar de los encabezados.
const MOBILE_SORTS = [
    { value: 'created_at:desc', label: 'Registro más reciente' },
    { value: 'created_at:asc', label: 'Registro más antiguo' },
    { value: 'name:asc', label: 'Nombre (A–Z)' },
    { value: 'stamps:desc', label: 'Más sellos' },
    { value: 'last_stamp:desc', label: 'Último sello más reciente' },
    { value: 'last_stamp:asc', label: 'Sin venir hace más tiempo' },
];

const stampsText = (card) =>
    !card ? '—' : card.currentStamps >= card.stampsRequired ? '¡Premio listo!' : `${card.currentStamps} de ${card.stampsRequired}`;

const readPageSize = () => {
    try {
        const n = Number(window.localStorage.getItem(PAGE_SIZE_KEY));
        return CUSTOMER_PAGE_SIZES.includes(n) ? n : DEFAULT_CUSTOMER_PAGE_SIZE;
    } catch {
        return DEFAULT_CUSTOMER_PAGE_SIZE;
    }
};

/** Tarjeta del cliente (con el diseño real del programa), reenvío y acciones. */
function CustomerDetail({ customer, merchant, program, isOwner, onEdit, onTrash }) {
    const share = useCardShare(customer, merchant.name);
    const card = customer.card;

    return (
        <Card>
            <CardHeader>
                <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                        <CardTitle className="break-words">{customer.name}</CardTitle>
                        <CardDescription className="mt-1">
                            {formatColombianMobile(customer.phone)} · Cliente desde el {formatShortDate(customer.createdAt)}
                            {customer.birthDate ? ` · Cumpleaños: ${formatShortDate(`${customer.birthDate}T12:00:00`).slice(0, 5)}` : ''}
                        </CardDescription>
                    </div>
                    <div className="flex shrink-0 gap-1">
                        <Button type="button" variant="ghost" size="icon" onClick={onEdit} aria-label="Editar cliente" title="Editar">
                            <Pencil aria-hidden />
                        </Button>
                        {isOwner && (
                            <Button type="button" variant="ghost" size="icon" onClick={onTrash} aria-label="Mover a la papelera" title="Mover a la papelera">
                                <Trash2 aria-hidden />
                            </Button>
                        )}
                    </div>
                </div>
            </CardHeader>
            <CardContent className="grid gap-4">
                {card && program ? (
                    <>
                        <CardPreview merchant={merchant} values={program} filled={card.currentStamps} hideQr />
                        <div className="grid grid-cols-2 gap-3 text-sm">
                            <div>
                                <div className="text-xs text-muted-foreground">Último sello</div>
                                <div className="font-semibold">{formatRelativeDays(card.lastStampAt) ?? 'Aún no'}</div>
                            </div>
                            {card.rewardExpiresAt && (
                                <div>
                                    <div className="text-xs text-muted-foreground">Premio disponible hasta</div>
                                    <div className="font-semibold">{formatShortDate(card.rewardExpiresAt)}</div>
                                </div>
                            )}
                        </div>

                        {share.error && <Alert variant="destructive">{share.error}</Alert>}

                        <div className="grid gap-2">
                            <Button type="button" onClick={share.sendWhatsapp} disabled={Boolean(share.busy)}>
                                {share.busy === 'whatsapp' ? <Loader2 className="animate-spin" aria-hidden /> : <MessageCircle aria-hidden />}
                                Enviar tarjeta por WhatsApp
                            </Button>
                            <Button type="button" variant="outline" onClick={share.copyLink} disabled={Boolean(share.busy)}>
                                {share.busy === 'copy' ? (
                                    <Loader2 className="animate-spin" aria-hidden />
                                ) : share.copied ? (
                                    <Check className="text-success" aria-hidden />
                                ) : (
                                    <Copy aria-hidden />
                                )}
                                {share.copied ? 'Enlace copiado' : 'Copiar enlace de Wallet'}
                            </Button>
                        </div>
                    </>
                ) : (
                    <Alert>Este cliente no tiene tarjeta en el programa activo.</Alert>
                )}
            </CardContent>
        </Card>
    );
}

/** Sin clientes todavía: la tarjeta de ejemplo y cómo conseguir el primero. */
function EmptyDetail({ merchant, program }) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>Así verán tu tarjeta</CardTitle>
                <CardDescription>Cuando tus clientes se registren con el QR aparecerán aquí, con sus sellos.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
                {program && <CardPreview merchant={merchant} values={program} filled={Math.min(3, program.stampsRequired)} hideQr />}
                <Button asChild variant="navy">
                    <Link href="/panel/material">
                        <QrCode aria-hidden /> Ver mi QR de registro
                    </Link>
                </Button>
            </CardContent>
        </Card>
    );
}

function SortHeader({ column, sort, dir, onSort }) {
    if (!column.sort) {
        return (
            <th scope="col" className="px-4 py-2.5 text-left font-medium">
                {column.label}
            </th>
        );
    }
    const active = sort === column.sort;
    const Icon = !active ? ArrowUpDown : dir === 'asc' ? ArrowUp : ArrowDown;
    return (
        <th scope="col" aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={cn('px-2 py-1.5', column.align === 'right' ? 'text-right' : 'text-left')}>
            <button
                type="button"
                onClick={() => onSort(column.sort)}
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

function Pager({ page, pageSize, total, onPage, onPageSize, loading }) {
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
    const to = Math.min(page * pageSize, total);
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm">
            <div className="flex items-center gap-2 text-muted-foreground">
                <span>Mostrar</span>
                <Select aria-label="Clientes por página" value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))} className="h-9 w-[76px] py-1">
                    {CUSTOMER_PAGE_SIZES.map((n) => (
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

// Clientes (FID-19/28): tabla ordenable y paginada, filtros, crear, editar y papelera.
export default function CustomersPage() {
    const { user, merchant } = usePanelSession();
    const isOwner = user.role === ROLES.OWNER;

    const [program, setProgram] = useState(null);
    const [query, setQuery] = useState('');
    const [params, setParams] = useState({ q: '', filter: 'all', sort: 'created_at', dir: 'desc', page: 1, pageSize: DEFAULT_CUSTOMER_PAGE_SIZE });
    const [state, setState] = useState({ loading: true, error: null, items: [], total: 0, firstLoad: true });
    const [selectedId, setSelectedId] = useState(null);
    const [notice, setNotice] = useState(null);
    const [form, setForm] = useState({ open: false, customer: null });
    const [trashTarget, setTrashTarget] = useState(null);
    const [trashing, setTrashing] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);
    const detailRef = useRef(null);

    const update = useCallback((changes) => setParams((p) => ({ ...p, page: 1, ...changes })), []);
    const reload = () => setReloadKey((k) => k + 1);

    useEffect(() => {
        programsApi.getActive().then(setProgram).catch(() => setProgram(null));
        setParams((p) => ({ ...p, pageSize: readPageSize() }));
    }, []);

    // Espera a que deje de escribir antes de buscar.
    useEffect(() => {
        const t = setTimeout(() => setParams((p) => (p.q === query ? p : { ...p, q: query, page: 1 })), 300);
        return () => clearTimeout(t);
    }, [query]);

    useEffect(() => {
        let alive = true;
        setState((s) => ({ ...s, loading: true, error: null }));
        customersApi
            .list(params)
            .then((data) => {
                if (!alive) return;
                setState({ loading: false, error: null, items: data.items, total: data.total, firstLoad: false });
                // Siempre hay una tarjeta a la vista: se conserva la elegida o se toma la primera.
                setSelectedId((id) => (data.items.some((c) => c.id === id) ? id : data.items[0]?.id ?? null));
            })
            .catch((err) => alive && setState((s) => ({ ...s, loading: false, error: err.message, firstLoad: false })));
        return () => {
            alive = false;
        };
    }, [params, reloadKey]);

    const onSort = (column) =>
        update(params.sort === column ? { dir: params.dir === 'asc' ? 'desc' : 'asc' } : { sort: column, dir: column === 'name' ? 'asc' : 'desc' });

    const onPageSize = (pageSize) => {
        try {
            window.localStorage.setItem(PAGE_SIZE_KEY, String(pageSize));
        } catch {
            // Sin almacenamiento: solo dura esta visita.
        }
        update({ pageSize });
    };

    const select = (id) => {
        setSelectedId(id);
        // En el celular el detalle queda debajo de la lista: se lleva a la vista.
        if (window.innerWidth < 1024) setTimeout(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
    };

    const onSaved = (customer) => {
        setSelectedId(customer.id);
        reload();
    };

    const moveToTrash = async () => {
        setTrashing(true);
        try {
            const { walletSync } = await customersApi.moveToTrash(trashTarget.id);
            setNotice({
                type: walletSync === 'failed' ? 'warning' : 'success',
                text:
                    walletSync === 'failed'
                        ? `${trashTarget.name} se movió a la papelera, pero no se pudo desactivar su tarjeta en Google Wallet.`
                        : `${trashTarget.name} se movió a la papelera.`,
                undoId: trashTarget.id,
            });
            setTrashTarget(null);
            reload();
        } catch (err) {
            setTrashTarget(null);
            setNotice({ type: 'error', text: err.message });
        } finally {
            setTrashing(false);
        }
    };

    const undoTrash = async (id) => {
        try {
            await customersApi.restore(id);
            setNotice({ type: 'success', text: 'Cliente restaurado.' });
            setSelectedId(id);
            reload();
        } catch (err) {
            setNotice({ type: 'error', text: err.message });
        }
    };

    if (state.firstLoad) {
        return (
            <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="size-5 animate-spin text-accent" aria-hidden /> Cargando clientes…
            </div>
        );
    }

    const selected = state.items.find((c) => c.id === selectedId);
    const filtering = Boolean(params.q) || params.filter !== 'all';
    const emptyText = filtering ? 'Ningún cliente coincide con la búsqueda o el filtro.' : 'Aún no tienes clientes. Comparte tu QR o créalos con "Nuevo cliente".';

    return (
        <div className="flex flex-col gap-[18px]">
            <div className="flex flex-wrap items-end gap-3">
                <div className="flex-1">
                    <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">Clientes</h1>
                    <p className="mt-1.5 text-sm text-muted-foreground">Toca un cliente para ver su tarjeta, editarlo o reenviársela.</p>
                </div>
                <Button type="button" onClick={() => setForm({ open: true, customer: null })}>
                    <Plus aria-hidden /> Nuevo cliente
                </Button>
            </div>

            {notice && (
                <Alert
                    variant={notice.type === 'error' ? 'destructive' : 'default'}
                    className={cn(
                        'flex flex-wrap items-center gap-3',
                        notice.type === 'success' && 'border-success/30 bg-success/5 text-success',
                        notice.type === 'warning' && 'border-amber-300 bg-amber-50 text-amber-900'
                    )}
                >
                    <span className="flex-1">{notice.text}</span>
                    {notice.undoId && (
                        <Button type="button" variant="outline" size="sm" onClick={() => undoTrash(notice.undoId)}>
                            Deshacer
                        </Button>
                    )}
                </Alert>
            )}
            {state.error && <Alert variant="destructive">{state.error}</Alert>}

            <div className="grid items-start gap-3.5 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
                <Card className="gap-0 overflow-hidden py-0">
                    <div className="grid gap-3 border-b p-3">
                        <div className="relative">
                            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                            <Input
                                type="search"
                                aria-label="Buscar por nombre o celular"
                                placeholder="Buscar por nombre o celular"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                className="pl-10"
                            />
                            {state.loading && (
                                <Loader2 className="absolute top-1/2 right-10 size-4 -translate-y-1/2 animate-spin text-accent" aria-label="Buscando" />
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {FILTERS.map((f) => (
                                <button
                                    key={f.id}
                                    type="button"
                                    aria-pressed={params.filter === f.id}
                                    onClick={() => update({ filter: f.id })}
                                    className={cn(
                                        'rounded-full border px-3 py-1.5 text-sm font-medium transition',
                                        params.filter === f.id ? 'border-navy bg-navy text-white' : 'bg-card hover:bg-muted'
                                    )}
                                >
                                    {f.label}
                                </button>
                            ))}
                            <div className="md:hidden">
                                <Select
                                    aria-label="Ordenar por"
                                    value={`${params.sort}:${params.dir}`}
                                    onChange={(e) => {
                                        const [sort, dir] = e.target.value.split(':');
                                        update({ sort, dir });
                                    }}
                                    className="h-9 py-1"
                                >
                                    {!MOBILE_SORTS.some((o) => o.value === `${params.sort}:${params.dir}`) && (
                                        <option value={`${params.sort}:${params.dir}`}>Orden de la tabla</option>
                                    )}
                                    {MOBILE_SORTS.map((o) => (
                                        <option key={o.value} value={o.value}>
                                            {o.label}
                                        </option>
                                    ))}
                                </Select>
                            </div>
                        </div>
                    </div>

                    {state.items.length === 0 ? (
                        <p className="px-4 py-10 text-center text-sm text-muted-foreground">{emptyText}</p>
                    ) : (
                        <>
                            {/* Escritorio: tabla con encabezados ordenables. */}
                            <div className={cn('hidden overflow-x-auto md:block', state.loading && 'opacity-60')}>
                                <table className="w-full text-sm">
                                    <thead className="border-b bg-muted/40 text-xs">
                                        <tr>
                                            {COLUMNS.map((col) => (
                                                <SortHeader key={col.id} column={col} sort={params.sort} dir={params.dir} onSort={onSort} />
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {state.items.map((c) => (
                                            <tr
                                                key={c.id}
                                                onClick={() => select(c.id)}
                                                aria-selected={c.id === selectedId}
                                                className={cn('cursor-pointer transition hover:bg-muted/60', c.id === selectedId && 'bg-muted')}
                                            >
                                                <td className="max-w-[220px] truncate px-4 py-3 font-semibold">
                                                    <button type="button" className="text-left outline-none focus-visible:underline" onClick={() => select(c.id)}>
                                                        {c.name}
                                                    </button>
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{formatColombianMobile(c.phone)}</td>
                                                <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">{stampsText(c.card)}</td>
                                                <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{formatRelativeDays(c.card?.lastStampAt) ?? '—'}</td>
                                                <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{formatShortDate(c.createdAt)}</td>
                                                <td className="px-4 py-3 text-muted-foreground">{SOURCE_LABEL[c.source] ?? c.source}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            {/* Celular: lista. */}
                            <ul className={cn('divide-y md:hidden', state.loading && 'opacity-60')}>
                                {state.items.map((c) => (
                                    <li key={c.id}>
                                        <button
                                            type="button"
                                            onClick={() => select(c.id)}
                                            aria-pressed={c.id === selectedId}
                                            className={cn(
                                                'grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 px-4 py-3 text-left transition hover:bg-muted/60',
                                                c.id === selectedId && 'bg-muted'
                                            )}
                                        >
                                            <span className="truncate font-semibold">{c.name}</span>
                                            <span className="text-right text-sm font-semibold">{stampsText(c.card)}</span>
                                            <span className="text-sm text-muted-foreground">{formatColombianMobile(c.phone)}</span>
                                            <span className="text-right text-xs whitespace-nowrap text-muted-foreground">
                                                Último sello: {formatRelativeDays(c.card?.lastStampAt) ?? '—'}
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}

                    {state.total > 0 && (
                        <Pager
                            page={params.page}
                            pageSize={params.pageSize}
                            total={state.total}
                            onPage={(page) => setParams((p) => ({ ...p, page }))}
                            onPageSize={onPageSize}
                            loading={state.loading}
                        />
                    )}
                </Card>

                <div ref={detailRef} className="scroll-mt-20 xl:sticky xl:top-6">
                    {selected ? (
                        <CustomerDetail
                            key={selected.id}
                            customer={selected}
                            merchant={merchant}
                            program={program}
                            isOwner={isOwner}
                            onEdit={() => setForm({ open: true, customer: selected })}
                            onTrash={() => setTrashTarget(selected)}
                        />
                    ) : (
                        <EmptyDetail merchant={merchant} program={program} />
                    )}
                </div>
            </div>

            <CustomerFormDialog
                open={form.open}
                onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
                customer={form.customer}
                merchantName={merchant.name}
                isOwner={isOwner}
                onSaved={onSaved}
                onRestored={onSaved}
            />

            <ConfirmDialog
                open={Boolean(trashTarget)}
                onOpenChange={(open) => !open && setTrashTarget(null)}
                title="¿Mover a la papelera?"
                description={
                    trashTarget
                        ? `${trashTarget.name} sale de tu lista y su tarjeta queda bloqueada en Google Wallet. Puedes restaurarlo desde la Papelera durante ${TRASH_RETENTION_DAYS} días; después se borra definitivamente.`
                        : ''
                }
                confirmLabel="Mover a la papelera"
                onConfirm={moveToTrash}
                busy={trashing}
            />
        </div>
    );
}
