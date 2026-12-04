'use client';

import { formatColombianMobile, formatRelativeDays, formatShortDate, stampsLabel } from '@rebono/shared';
import { CardPreview } from '@/components/program/card-preview';
import { Alert } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/** Aviso según el estado de la tarjeta (lo calcula el servidor en /cards/lookup). */
function StateNotice({ result }) {
    const { state, card, today } = result;
    if (state === 'trash') return <Alert variant="destructive">Este cliente está en la papelera. Restáuralo desde la Papelera para darle sellos.</Alert>;
    if (state === 'blocked') return <Alert variant="destructive">Esta tarjeta está bloqueada.</Alert>;
    if (state === 'old_program') return <Alert variant="destructive">Esta tarjeta es de un programa anterior que ya no está activo.</Alert>;
    if (state === 'reward_pending') {
        return (
            <Alert className="border-success/30 bg-success/5 text-success">
                <strong>Tiene el premio listo para canjear.</strong>
                {card.rewardExpiresAt ? ` Puede reclamarlo hasta el ${formatShortDate(card.rewardExpiresAt)}.` : ''}
            </Alert>
        );
    }
    if (today.available === 0) {
        return <Alert>Este cliente ya recibió {stampsLabel(today.stamps)} hoy: es el máximo del día.</Alert>;
    }
    return null;
}

/** Tarjeta encontrada por el escáner: diseño real, datos del cliente y del día. */
export function ScanResult({ result, merchant, children }) {
    const { customer, card, program, today } = result;
    return (
        <Card>
            <CardHeader>
                <CardTitle className="break-words">{customer.name}</CardTitle>
                <CardDescription>
                    {formatColombianMobile(customer.phone)} · Tarjeta {card.shortCode}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
                <CardPreview merchant={merchant} values={program} filled={card.currentStamps} hideQr />
                <div className="grid grid-cols-3 gap-3 text-sm">
                    <div>
                        <div className="text-xs text-muted-foreground">Hoy</div>
                        <div className="font-semibold">
                            {today.stamps} de {stampsLabel(today.dailyMax)} permitidos
                        </div>
                    </div>
                    <div>
                        <div className="text-xs text-muted-foreground">Último sello</div>
                        <div className="font-semibold">{formatRelativeDays(card.lastStampAt) ?? 'Aún no'}</div>
                    </div>
                    <div>
                        <div className="text-xs text-muted-foreground">Premios canjeados</div>
                        <div className="font-semibold">{card.rewardsRedeemed ?? 0}</div>
                    </div>
                </div>
                <StateNotice result={result} />
                {children}
            </CardContent>
        </Card>
    );
}
