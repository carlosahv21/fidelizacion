import { describeProgramRules, formatShortDate } from '@rebono/shared';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Lo que el cliente ve al abrir el detalle del pase en Google Wallet (FID-15):
 * el premio, hasta cuándo puede reclamarlo y las condiciones.
 */
export function CardDetailsPreview({ values, filled }) {
    const required = Number(values.stampsRequired) || 0;
    const complete = required > 0 && filled >= required;
    const days = Number(values.rewardExpiryDays) || null;
    const rules = describeProgramRules(values);

    return (
        <div className="mx-auto grid w-full max-w-[360px] gap-3 rounded-xl border bg-card px-4 py-3.5 text-sm">
            <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Detalles del pase</div>
            <div>
                <div className="text-xs text-muted-foreground">Premio</div>
                <div className="font-medium break-words">{values.rewardDescription || '—'}</div>
            </div>
            {complete && days && (
                <div>
                    <div className="text-xs text-muted-foreground">Premio disponible hasta</div>
                    <div className="font-medium">{formatShortDate(Date.now() + days * DAY_MS)}</div>
                </div>
            )}
            <div>
                <div className="text-xs text-muted-foreground">Condiciones</div>
                <ul className="mt-0.5 grid gap-1">
                    {rules.map((line, i) => (
                        <li key={i} className="break-words whitespace-pre-line">
                            {line}
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}
