'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Download, ExternalLink, FileText, Loader2, RefreshCw } from 'lucide-react';
import { ROLES } from '@rebono/shared';
import { programsApi, registrationApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { copyText } from '@/lib/clipboard';
import { usePanelSession } from '@/lib/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

function RegenerateDialog({ open, onOpenChange, onConfirm, busy }) {
    return (
        <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>¿Regenerar el enlace?</DialogTitle>
                    <DialogDescription>
                        El enlace actual y los QR que ya imprimiste dejarán de funcionar. Tendrás que descargar e imprimir el afiche nuevo.
                    </DialogDescription>
                </DialogHeader>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
                        Cancelar
                    </Button>
                    <Button variant="navy" onClick={onConfirm} disabled={busy}>
                        {busy && <Loader2 className="animate-spin" aria-hidden />}
                        Sí, regenerar
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

// Material promocional (FID-17): QR del mostrador, enlace y afiche para imprimir.
export default function MaterialPage() {
    const { user } = usePanelSession();
    const isOwner = user.role === ROLES.OWNER;

    const [state, setState] = useState({ loading: true, error: null, program: null, link: null });
    const [qrUrl, setQrUrl] = useState(null);
    const [copied, setCopied] = useState(false);
    const [downloading, setDownloading] = useState(null); // 'qr' | 'poster'
    const [notice, setNotice] = useState(null);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [regenerating, setRegenerating] = useState(false);

    const loadQr = useCallback(async (programId) => {
        const blob = await registrationApi.qrBlob(programId);
        setQrUrl((old) => {
            if (old) URL.revokeObjectURL(old);
            return URL.createObjectURL(blob);
        });
    }, []);

    useEffect(() => {
        (async () => {
            try {
                const program = await programsApi.getActive();
                if (!program) return setState({ loading: false, error: null, program: null, link: null });
                const link = await registrationApi.getLink(program.id);
                setState({ loading: false, error: null, program, link });
                await loadQr(program.id);
            } catch (err) {
                setState({ loading: false, error: err.message, program: null, link: null });
            }
        })();
    }, [loadQr]);

    useEffect(() => () => qrUrl && URL.revokeObjectURL(qrUrl), [qrUrl]);

    if (state.loading) {
        return (
            <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="size-5 animate-spin text-accent" aria-hidden /> Cargando material…
            </div>
        );
    }
    if (state.error) return <Alert variant="destructive" className="max-w-lg">{state.error}</Alert>;

    if (!state.program) {
        return (
            <Alert className="max-w-lg">
                Primero crea tu programa de fidelización.{' '}
                {isOwner ? (
                    <Link href="/panel/programas" className="font-semibold underline">
                        Crear programa
                    </Link>
                ) : (
                    'El dueño puede crearlo desde Programas.'
                )}
            </Alert>
        );
    }

    const { program, link } = state;

    const copy = async () => {
        try {
            await copyText(link.url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            setNotice({ type: 'error', text: 'No se pudo copiar. Selecciona el enlace y cópialo a mano.' });
        }
    };

    const download = async (kind) => {
        setNotice(null);
        setDownloading(kind);
        try {
            if (kind === 'qr') await registrationApi.downloadQr(program.id, `qr-${link.code}.png`);
            else await registrationApi.downloadPoster(program.id, `afiche-${link.code}.pdf`);
        } catch (err) {
            setNotice({ type: 'error', text: err.message });
        } finally {
            setDownloading(null);
        }
    };

    const regenerate = async () => {
        setRegenerating(true);
        setNotice(null);
        try {
            const next = await registrationApi.regenerate(program.id);
            setState((s) => ({ ...s, link: next }));
            await loadQr(program.id);
            setConfirmOpen(false);
            setNotice({ type: 'success', text: 'Enlace regenerado. Descarga e imprime el afiche nuevo: el anterior ya no funciona.' });
        } catch (err) {
            setConfirmOpen(false);
            setNotice({ type: 'error', text: err.message });
        } finally {
            setRegenerating(false);
        }
    };

    return (
        <div className="flex flex-col gap-[18px]">
            <div>
                <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">Material promocional</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">
                    Tus clientes escanean este código, dejan su nombre y celular, y reciben la tarjeta de «{program.name}».
                </p>
            </div>

            {notice && (
                <Alert
                    variant={notice.type === 'error' ? 'destructive' : 'default'}
                    className={cn('max-w-3xl', notice.type === 'success' && 'border-success/30 bg-success/5 text-success')}
                >
                    {notice.text}
                </Alert>
            )}

            <div className="grid max-w-5xl items-start gap-3.5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
                <Card>
                    <CardHeader>
                        <CardTitle>Tu código QR</CardTitle>
                        <CardDescription>Llévalo a la caja o a la puerta: donde el cliente lo vea al pagar.</CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-5">
                        <div className="mx-auto grid size-56 place-items-center rounded-2xl border bg-white p-2">
                            {qrUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={qrUrl} alt={`Código QR de ${link.url}`} className="size-full" />
                            ) : (
                                <Loader2 className="size-6 animate-spin text-accent" aria-hidden />
                            )}
                        </div>

                        <div className="grid gap-2">
                            <label htmlFor="registration-url" className="text-sm font-medium">
                                Enlace de registro
                            </label>
                            <div className="flex gap-2">
                                <Input id="registration-url" readOnly value={link.url} onFocus={(e) => e.target.select()} />
                                <Button type="button" variant="outline" size="icon" onClick={copy} aria-label="Copiar enlace">
                                    {copied ? <Check className="text-success" aria-hidden /> : <Copy aria-hidden />}
                                </Button>
                                <Button asChild variant="outline" size="icon" aria-label="Abrir enlace">
                                    <a href={link.url} target="_blank" rel="noreferrer">
                                        <ExternalLink aria-hidden />
                                    </a>
                                </Button>
                            </div>
                            <p className="text-xs text-muted-foreground">También puedes compartirlo en Instagram o por WhatsApp.</p>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-2">
                            <Button type="button" onClick={() => download('poster')} disabled={Boolean(downloading)}>
                                {downloading === 'poster' ? <Loader2 className="animate-spin" aria-hidden /> : <FileText aria-hidden />}
                                Afiche para imprimir (PDF)
                            </Button>
                            <Button type="button" variant="outline" onClick={() => download('qr')} disabled={Boolean(downloading)}>
                                {downloading === 'qr' ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}
                                Solo el QR (PNG)
                            </Button>
                        </div>
                    </CardContent>
                </Card>

                <div className="grid gap-3.5">
                    <Card>
                        <CardHeader>
                            <CardTitle>Cómo usarlo</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <ol className="grid list-decimal gap-2 pl-5 text-sm">
                                <li>Imprime el afiche en tamaño carta y ponlo junto a la caja.</li>
                                <li>Cuando un cliente pague, invítalo a escanearlo: le toma menos de un minuto.</li>
                                <li>Su tarjeta queda en Google Wallet y tu equipo le pone los sellos en cada compra.</li>
                            </ol>
                        </CardContent>
                    </Card>

                    {isOwner && (
                        <Card>
                            <CardHeader>
                                <CardTitle>Regenerar enlace</CardTitle>
                                <CardDescription>
                                    Úsalo solo si alguien está usando tu QR por fuera del local. El enlace actual y los afiches impresos dejarán de funcionar.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <Button type="button" variant="outline" onClick={() => setConfirmOpen(true)}>
                                    <RefreshCw aria-hidden /> Regenerar enlace
                                </Button>
                            </CardContent>
                        </Card>
                    )}
                </div>
            </div>

            <RegenerateDialog open={confirmOpen} onOpenChange={setConfirmOpen} onConfirm={regenerate} busy={regenerating} />
        </div>
    );
}
