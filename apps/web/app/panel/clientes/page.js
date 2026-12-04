'use client';

import { useState } from 'react';
import { Check, Copy, Loader2, MessageCircle, Search } from 'lucide-react';
import { formatColombianMobile, formatShortDate, normalizeColombianMobile, walletShareMessage, whatsappLink } from '@rebono/shared';
import { cardsApi, customersApi } from '@/lib/api';
import { usePanelSession } from '@/lib/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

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
            await navigator.clipboard.writeText(await getLink());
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

                        <div className="grid gap-2 sm:grid-cols-2">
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

// Clientes (FID-19): buscar por celular y reenviar la tarjeta. La lista completa es FID-28.
export default function CustomersPage() {
    const { merchant } = usePanelSession();
    const [phone, setPhone] = useState('');
    const [state, setState] = useState({ loading: false, error: null, customer: null });

    const search = async (e) => {
        e.preventDefault();
        if (!normalizeColombianMobile(phone)) {
            setState({ loading: false, error: 'Escribe un celular colombiano de 10 dígitos (empieza por 3)', customer: null });
            return;
        }
        setState({ loading: true, error: null, customer: null });
        try {
            setState({ loading: false, error: null, customer: await customersApi.lookup(phone) });
        } catch (err) {
            setState({ loading: false, error: err.message, customer: null });
        }
    };

    return (
        <div className="flex max-w-2xl flex-col gap-[18px]">
            <div>
                <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">Clientes</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">
                    Busca a un cliente por su celular para ver su tarjeta y reenviársela si la perdió o no la guardó.
                </p>
            </div>

            <form onSubmit={search} className="grid gap-2">
                <Label htmlFor="phone">Celular del cliente</Label>
                <div className="flex gap-2">
                    <Input
                        id="phone"
                        type="tel"
                        inputMode="tel"
                        placeholder="300 123 4567"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        autoComplete="off"
                    />
                    <Button type="submit" variant="navy" disabled={state.loading}>
                        {state.loading ? <Loader2 className="animate-spin" aria-hidden /> : <Search aria-hidden />}
                        Buscar
                    </Button>
                </div>
            </form>

            {state.error && <Alert variant="destructive">{state.error}</Alert>}
            {state.customer && <CustomerResult key={state.customer.id} customer={state.customer} merchantName={merchant.name} />}
        </div>
    );
}
