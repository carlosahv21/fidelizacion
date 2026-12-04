'use client';

import { useCallback, useEffect, useState } from 'react';
import { Keyboard, Loader2, ScanLine, Search } from 'lucide-react';
import { formatColombianMobile } from '@rebono/shared';
import { cardsApi, customersApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { usePanelSession } from '@/lib/session-context';
import { QrCamera } from '@/components/scanner/qr-camera';
import { ScanResult } from '@/components/scanner/scan-result';
import { StampPanel } from '@/components/stamps/stamp-panel';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

/** Buscar al cliente por nombre o celular cuando no trae la tarjeta. */
function CustomerSearch({ onPick, disabled }) {
    const [query, setQuery] = useState('');
    const [state, setState] = useState({ loading: false, items: [] });

    useEffect(() => {
        const q = query.trim();
        if (q.length < 2) {
            setState({ loading: false, items: [] });
            return undefined;
        }
        let alive = true;
        setState((s) => ({ ...s, loading: true }));
        const t = setTimeout(() => {
            customersApi
                .list({ q, pageSize: 10 })
                .then((data) => alive && setState({ loading: false, items: data.items.filter((c) => c.card) }))
                .catch(() => alive && setState({ loading: false, items: [] }));
        }, 300);
        return () => {
            alive = false;
            clearTimeout(t);
        };
    }, [query]);

    return (
        <div className="grid gap-2">
            <label htmlFor="scan-search" className="text-sm font-medium">
                Buscar cliente
            </label>
            <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                    id="scan-search"
                    type="search"
                    placeholder="Nombre o celular"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className="pl-10"
                    autoComplete="off"
                    disabled={disabled}
                />
                {state.loading && <Loader2 className="absolute top-1/2 right-10 size-4 -translate-y-1/2 animate-spin text-accent" aria-label="Buscando" />}
            </div>
            {query.trim().length >= 2 && !state.loading && (
                <ul className="max-h-64 divide-y overflow-y-auto rounded-xl border">
                    {state.items.length === 0 ? (
                        <li className="px-4 py-3 text-sm text-muted-foreground">Ningún cliente coincide.</li>
                    ) : (
                        state.items.map((c) => (
                            <li key={c.id}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setQuery('');
                                        onPick(c.card.id);
                                    }}
                                    className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-4 py-2.5 text-left transition hover:bg-muted/60"
                                >
                                    <span className="truncate font-semibold">{c.name}</span>
                                    <span className="text-sm text-muted-foreground">{formatColombianMobile(c.phone)}</span>
                                </button>
                            </li>
                        ))
                    )}
                </ul>
            )}
        </div>
    );
}

// Escáner de caja (FID-21): cámara, código manual o búsqueda → tarjeta del cliente.
export default function ScannerPage() {
    const { merchant } = usePanelSession();
    const [code, setCode] = useState('');
    const [lookup, setLookup] = useState({ loading: false, error: null, result: null });
    const [cameraKey, setCameraKey] = useState(0);

    // origin (FID-24): cómo se encontró la tarjeta, para el historial.
    const find = useCallback(async (value, origin) => {
        setLookup({ loading: true, error: null, result: null, origin });
        try {
            setLookup({ loading: false, error: null, result: await cardsApi.lookup(value), origin });
        } catch (err) {
            setLookup({ loading: false, error: err.message, result: null, origin });
        }
    }, []);

    const next = () => {
        setLookup({ loading: false, error: null, result: null });
        setCode('');
        setCameraKey((k) => k + 1);
    };

    const submitCode = (e) => {
        e.preventDefault();
        if (code.trim()) find(code, 'escaner_codigo');
    };

    // La cámara se apaga mientras se busca o se atiende a un cliente.
    const cameraActive = !lookup.loading && !lookup.result && !lookup.error;

    return (
        <div className="flex flex-col gap-[18px]">
            <div>
                <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">Escáner</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">Escanea el QR de la tarjeta del cliente en Google Wallet.</p>
            </div>

            <div className="grid items-start gap-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                {/* En el celular, al encontrar la tarjeta se oculta la cámara para dar espacio al cliente. */}
                <Card className={cn((lookup.result || lookup.loading) && 'hidden lg:flex')}>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <ScanLine className="size-5" aria-hidden /> Escanear
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-5">
                        <div className="relative mx-auto w-full max-w-sm">
                            <QrCamera key={cameraKey} active={cameraActive} onDetect={(value) => find(value, 'escaner_qr')} />
                            {!cameraActive && (
                                <div className="absolute inset-0 grid place-items-center rounded-2xl bg-navy/80">
                                    <Button type="button" onClick={next}>
                                        <ScanLine aria-hidden /> Escanear siguiente
                                    </Button>
                                </div>
                            )}
                        </div>

                        <form onSubmit={submitCode} className="grid gap-2">
                            <label htmlFor="scan-code" className="flex items-center gap-2 text-sm font-medium">
                                <Keyboard className="size-4" aria-hidden /> Código de la tarjeta
                            </label>
                            <div className="flex gap-2">
                                <Input
                                    id="scan-code"
                                    placeholder="Ej: F31434C1"
                                    value={code}
                                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                                    autoComplete="off"
                                    autoCapitalize="characters"
                                    spellCheck={false}
                                    maxLength={36}
                                    className="font-mono tracking-wider"
                                />
                                <Button type="submit" variant="navy" disabled={!code.trim() || lookup.loading}>
                                    Buscar
                                </Button>
                            </div>
                            <p className="text-xs text-muted-foreground">Son los 8 caracteres que aparecen debajo del QR en la tarjeta.</p>
                        </form>

                        <CustomerSearch onPick={(cardId) => find(cardId, 'escaner_busqueda')} disabled={lookup.loading} />
                    </CardContent>
                </Card>

                <div className="grid gap-3 lg:sticky lg:top-6">
                    {lookup.loading && (
                        <div className="flex items-center justify-center gap-2 rounded-2xl border bg-card py-16 text-muted-foreground">
                            <Loader2 className="size-5 animate-spin text-accent" aria-hidden /> Buscando la tarjeta…
                        </div>
                    )}
                    {lookup.error && (
                        <>
                            <Alert variant="destructive">{lookup.error}</Alert>
                            <Button type="button" variant="outline" onClick={next}>
                                <ScanLine aria-hidden /> Intentar de nuevo
                            </Button>
                        </>
                    )}
                    {lookup.result && (
                        <ScanResult result={lookup.result} merchant={merchant}>
                            <StampPanel
                                key={lookup.result.card.id}
                                result={lookup.result}
                                origin={lookup.origin}
                                onRefresh={(result) => setLookup((l) => ({ ...l, result }))}
                            />
                            <Button type="button" variant="outline" onClick={next}>
                                <ScanLine aria-hidden /> Escanear siguiente
                            </Button>
                        </ScanResult>
                    )}
                    {!lookup.loading && !lookup.error && !lookup.result && (
                        <div className="hidden rounded-2xl border border-dashed px-5 py-16 text-center text-sm text-muted-foreground lg:block">
                            Aquí aparecerá la tarjeta del cliente al escanearla.
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
