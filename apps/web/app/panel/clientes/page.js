'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Loader2, MessageCircle, Search } from 'lucide-react';
import { formatColombianMobile, formatShortDate, walletShareMessage, whatsappLink } from '@rebono/shared';
import { cardsApi, customersApi } from '@/lib/api';
import { copyText } from '@/lib/clipboard';
import { cn } from '@/lib/utils';
import { usePanelSession } from '@/lib/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

function CustomerResult({ customer, merchantName }) {
    const [busy, setBusy] = useState(null); // 'whatsapp' | 'copy'
    const [copied, setCopied] = useState(false);
    const [error, setError] = useState(null);
    const card = customer.card;
    const full = card && card.currentStamps >= card.stampsRequired;

    // El enlace se pide al momento: así siempre es el de la tarjeta actual.
    const getLink = async () => (await cardsApi.googleWalletLink(card.id)).saveUrl;

    const sendWhatsapp = async () => {
        setError(null);
        // Se abre la ventana antes de esperar al API: si no, el navegador la bloquea.
        const win = window.open('', '_blank');
        setBusy('whatsapp');
        try {
            const saveUrl = await getLink();
            const url = whatsappLink(customer.phone, walletShareMessage({ customerName: customer.name, merchantName, saveUrl }));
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
                {card ? (
                    <>
                        <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted/60 px-4 py-3 text-sm">
                            <div>
                                <div className="text-xs text-muted-foreground">Sellos</div>
                                <div className="text-lg font-bold">{full ? '¡Premio listo!' : `${card.currentStamps} de ${card.stampsRequired}`}</div>
                            </div>
                            {card.rewardExpiresAt && (
                                <div>
                                    <div className="text-xs text-muted-foreground">Premio disponible hasta</div>
                                    <div className="text-lg font-bold">{formatShortDate(card.rewardExpiresAt)}</div>
                                </div>
                            )}
                        </div>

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

const SOURCE_LABEL = { qr: 'QR', panel: 'Panel' };

const stampsText = (card) =>
    !card ? '—' : card.currentStamps >= card.stampsRequired ? '¡Premio listo!' : `${card.currentStamps} de ${card.stampsRequired}`;

/** Filtro por nombre (sin tildes ni mayúsculas) o por dígitos del celular. */
function matches(customer, query) {
    const q = query.trim();
    if (!q) return true;
    const plain = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const digits = q.replace(/\D/g, '');
    return plain(customer.name).includes(plain(q)) || (digits.length >= 3 && customer.phone.includes(digits));
}

// Clientes (FID-19): lista con búsqueda y reenvío de la tarjeta. Edición e historial: FID-28.
export default function CustomersPage() {
    const { merchant } = usePanelSession();
    const [state, setState] = useState({ loading: true, error: null, customers: [] });
    const [query, setQuery] = useState('');
    const [selectedId, setSelectedId] = useState(null);
    const detailRef = useRef(null);

    // En el celular el detalle queda debajo de la lista: se lleva a la vista.
    useEffect(() => {
        if (selectedId && window.innerWidth < 1024) detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, [selectedId]);

    useEffect(() => {
        customersApi
            .list()
            .then((customers) => setState({ loading: false, error: null, customers }))
            .catch((err) => setState({ loading: false, error: err.message, customers: [] }));
    }, []);

    const filtered = useMemo(() => state.customers.filter((c) => matches(c, query)), [state.customers, query]);
    const selected = state.customers.find((c) => c.id === selectedId);

    if (state.loading) {
        return (
            <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="size-5 animate-spin text-accent" aria-hidden /> Cargando clientes…
            </div>
        );
    }
    if (state.error) return <Alert variant="destructive" className="max-w-lg">{state.error}</Alert>;

    return (
        <div className="flex flex-col gap-[18px]">
            <div>
                <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">Clientes</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">
                    {state.customers.length === 1 ? '1 cliente' : `${state.customers.length} clientes`}. Toca uno para ver su tarjeta y reenviársela.
                </p>
            </div>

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
                        </div>
                    </div>

                    {filtered.length === 0 ? (
                        <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                            {state.customers.length === 0
                                ? 'Aún no tienes clientes. Comparte tu QR desde Material promocional.'
                                : 'Ningún cliente coincide con la búsqueda.'}
                        </p>
                    ) : (
                        <ul className="max-h-[60vh] divide-y overflow-y-auto">
                            {filtered.map((c) => (
                                <li key={c.id}>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedId(c.id)}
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
                </Card>

                <div ref={detailRef} className="scroll-mt-20 lg:sticky lg:top-6">
                    {selected ? (
                        <CustomerResult key={selected.id} customer={selected} merchantName={merchant.name} />
                    ) : (
                        <div className="rounded-2xl border border-dashed px-5 py-8 text-center text-sm text-muted-foreground">
                            Selecciona un cliente para ver su tarjeta.
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
