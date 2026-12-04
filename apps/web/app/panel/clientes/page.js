'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronLeft, ChevronRight, Copy, Loader2, MessageCircle, QrCode, Search } from 'lucide-react';
import { formatColombianMobile, formatShortDate, walletShareMessage, whatsappLink } from '@rebono/shared';
import { cardsApi, customersApi, programsApi } from '@/lib/api';
import { copyText } from '@/lib/clipboard';
import { cn } from '@/lib/utils';
import { usePanelSession } from '@/lib/session-context';
import { CardPreview } from '@/components/program/card-preview';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

const PAGE_SIZE = 20;
const SOURCE_LABEL = { qr: 'QR', panel: 'Panel' };

const stampsText = (card) =>
    !card ? '—' : card.currentStamps >= card.stampsRequired ? '¡Premio listo!' : `${card.currentStamps} de ${card.stampsRequired}`;

/** Tarjeta del cliente (con el diseño real del programa) y acciones para reenviarla. */
function CustomerDetail({ customer, merchant, program }) {
    const [busy, setBusy] = useState(null); // 'whatsapp' | 'copy'
    const [copied, setCopied] = useState(false);
    const [error, setError] = useState(null);
    const card = customer.card;

    // El enlace se pide al momento: así siempre es el de la tarjeta actual.
    const getLink = async () => (await cardsApi.googleWalletLink(card.id)).saveUrl;

    const sendWhatsapp = async () => {
        setError(null);
        // Se abre la ventana antes de esperar al API: si no, el navegador la bloquea.
        const win = window.open('', '_blank');
        setBusy('whatsapp');
        try {
            const saveUrl = await getLink();
            const url = whatsappLink(customer.phone, walletShareMessage({ customerName: customer.name, merchantName: merchant.name, saveUrl }));
            if (win) win.location.href = url;
            else window.location.href = url;
        } catch (err) {
            win?.close();
            setError(err.message);
        } finally {
            setBusy(null);
        }
    };

    const copyLink = async () => {
        setError(null);
        setBusy('copy');
        try {
            await copyText(await getLink());
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            setError(err.message || 'No se pudo copiar el enlace');
        } finally {
            setBusy(null);
        }
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle>{customer.name}</CardTitle>
                <CardDescription>
                    {formatColombianMobile(customer.phone)} · Cliente desde el {formatShortDate(customer.createdAt)}
                    {customer.source === 'qr' ? ' · Se registró con el QR' : ''}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
                {card && program ? (
                    <>
                        <CardPreview merchant={merchant} values={program} filled={card.currentStamps} hideQr />
                        {card.rewardExpiresAt && (
                            <p className="text-center text-sm">
                                Premio disponible hasta el <span className="font-semibold">{formatShortDate(card.rewardExpiresAt)}</span>
                            </p>
                        )}

                        {error && <Alert variant="destructive">{error}</Alert>}

                        <div className="grid gap-2">
                            <Button type="button" onClick={sendWhatsapp} disabled={Boolean(busy)}>
                                {busy === 'whatsapp' ? <Loader2 className="animate-spin" aria-hidden /> : <MessageCircle aria-hidden />}
                                Enviar tarjeta por WhatsApp
                            </Button>
                            <Button type="button" variant="outline" onClick={copyLink} disabled={Boolean(busy)}>
                                {busy === 'copy' ? (
                                    <Loader2 className="animate-spin" aria-hidden />
                                ) : copied ? (
                                    <Check className="text-success" aria-hidden />
                                ) : (
                                    <Copy aria-hidden />
                                )}
                                {copied ? 'Enlace copiado' : 'Copiar enlace de Wallet'}
                            </Button>
                        </div>
                        <p className="text-xs text-muted-foreground">
                            WhatsApp se abre con el mensaje listo para el cliente; solo tienes que enviarlo. El enlace agrega la tarjeta a Google Wallet.
                        </p>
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

function Pager({ page, pageSize, total, onChange, loading }) {
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
    const to = Math.min(page * pageSize, total);
    return (
        <div className="flex items-center justify-between gap-3 border-t px-4 py-3 text-sm">
            <span className="text-muted-foreground">
                {from}–{to} de {total}
            </span>
            <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => onChange(page - 1)} disabled={loading || page <= 1}>
                    <ChevronLeft aria-hidden /> Anterior
                </Button>
                <span className="hidden text-muted-foreground sm:inline">
                    Página {page} de {pages}
                </span>
                <Button type="button" variant="outline" size="sm" onClick={() => onChange(page + 1)} disabled={loading || page >= pages}>
                    Siguiente <ChevronRight aria-hidden />
                </Button>
            </div>
        </div>
    );
}

// Clientes (FID-19): lista paginada con búsqueda y reenvío de la tarjeta. Edición e historial: FID-28.
export default function CustomersPage() {
    const { merchant } = usePanelSession();
    const [program, setProgram] = useState(null);
    const [query, setQuery] = useState('');
    const [search, setSearch] = useState(''); // query con espera, la que se envía al API
    const [page, setPage] = useState(1);
    const [state, setState] = useState({ loading: true, error: null, items: [], total: 0, firstLoad: true });
    const [selectedId, setSelectedId] = useState(null);
    const detailRef = useRef(null);

    useEffect(() => {
        programsApi.getActive().then(setProgram).catch(() => setProgram(null));
    }, []);

    // Espera a que deje de escribir antes de buscar.
    useEffect(() => {
        const t = setTimeout(() => {
            setSearch(query);
            setPage(1);
        }, 300);
        return () => clearTimeout(t);
    }, [query]);

    useEffect(() => {
        let alive = true;
        setState((s) => ({ ...s, loading: true, error: null }));
        customersApi
            .list({ q: search, page, pageSize: PAGE_SIZE })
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
    }, [search, page]);

    const select = (id) => {
        setSelectedId(id);
        // En el celular el detalle queda debajo de la lista: se lleva a la vista.
        if (window.innerWidth < 1024) setTimeout(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
    };

    if (state.firstLoad) {
        return (
            <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="size-5 animate-spin text-accent" aria-hidden /> Cargando clientes…
            </div>
        );
    }

    const selected = state.items.find((c) => c.id === selectedId);
    const noCustomersAtAll = state.total === 0 && !search;

    return (
        <div className="flex flex-col gap-[18px]">
            <div>
                <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">Clientes</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">Toca un cliente para ver su tarjeta y reenviársela.</p>
            </div>

            {state.error && <Alert variant="destructive" className="max-w-lg">{state.error}</Alert>}

            <div className="grid items-start gap-3.5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                <Card className="gap-0 overflow-hidden py-0">
                    <div className="border-b p-3">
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
                                <Loader2 className="absolute top-1/2 right-3.5 size-4 -translate-y-1/2 animate-spin text-accent" aria-label="Buscando" />
                            )}
                        </div>
                    </div>

                    {state.items.length === 0 ? (
                        <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                            {noCustomersAtAll ? 'Aún no tienes clientes. Comparte tu QR para que se registren.' : 'Ningún cliente coincide con la búsqueda.'}
                        </p>
                    ) : (
                        <ul className={cn('divide-y transition-opacity', state.loading && 'opacity-60')}>
                            {state.items.map((c) => (
                                <li key={c.id}>
                                    <button
                                        type="button"
                                        onClick={() => select(c.id)}
                                        aria-pressed={c.id === selectedId}
                                        className={cn(
                                            'grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-4 py-3 text-left transition hover:bg-muted/60 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_6.5rem_7.5rem]',
                                            c.id === selectedId && 'bg-muted'
                                        )}
                                    >
                                        <span className="truncate font-semibold">{c.name}</span>
                                        <span className="text-right text-sm font-semibold sm:order-3">{stampsText(c.card)}</span>
                                        <span className="text-sm text-muted-foreground sm:order-2">{formatColombianMobile(c.phone)}</span>
                                        <span className="text-right text-xs whitespace-nowrap text-muted-foreground sm:order-4">
                                            {formatShortDate(c.createdAt)} · {SOURCE_LABEL[c.source] ?? c.source}
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}

                    {state.total > 0 && <Pager page={page} pageSize={PAGE_SIZE} total={state.total} onChange={setPage} loading={state.loading} />}
                </Card>

                <div ref={detailRef} className="scroll-mt-20 lg:sticky lg:top-6">
                    {selected ? (
                        <CustomerDetail key={selected.id} customer={selected} merchant={merchant} program={program} />
                    ) : (
                        <EmptyDetail merchant={merchant} program={program} />
                    )}
                </div>
            </div>
        </div>
    );
}
