import { TRANSACTION_ORIGIN_LABELS, TRANSACTION_TYPE_LABELS, formatShortDate, formatTime } from '@rebono/shared';
import { cardsApi } from '@/lib/api';
import { cn } from '@/lib/utils';

const TYPE_STYLES = {
    stamp: 'bg-accent/10 text-accent',
    redemption: 'bg-success/10 text-success',
    expiration: 'bg-amber-100 text-amber-800',
    adjustment: 'bg-muted text-muted-foreground',
    migration: 'bg-sky-100 text-sky-800',
};

function TypeBadge({ type }) {
    return (
        <span className={cn('inline-flex rounded-full px-2 py-0.5 text-xs font-semibold', TYPE_STYLES[type])}>
            {TRANSACTION_TYPE_LABELS[type] ?? type}
        </span>
    );
}

/** FID-25: el dueño lo hizo sobre su propia tarjeta. */
function OwnBadge() {
    return (
        <span title="Lo hizo el dueño sobre su propia tarjeta" className="inline-flex rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
            Propia
        </span>
    );
}

/** Sellos que suma (+) o quita (−) el movimiento. Los ajustes ya traen su signo. */
const signedQuantity = (t) => {
    if (t.type === 'stamp' || t.type === 'migration') return `+${t.quantity}`;
    if (t.type === 'adjustment') return t.quantity > 0 ? `+${t.quantity}` : `−${Math.abs(t.quantity)}`;
    return `−${t.quantity}`;
};

/** FID-26: foto del cartón de una migración (se abre en otra pestaña, con la sesión). */
function PhotoLink({ t }) {
    return (
        <a href={cardsApi.migrationPhotoUrl(t.cardId, t.id)} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-accent hover:underline">
            Ver foto del cartón
        </a>
    );
}

/** Texto bajo un movimiento deshecho. */
const undoneText = (t) => `Deshecho por ${t.undone.by ?? 'Sistema'} a las ${formatTime(t.undone.at)}`;

const struck = (t) => (t.undone ? 'line-through opacity-60' : '');

/**
 * Columnas del historial (FID-24) para DataTable. `withCustomer`: en la página
 * Movimientos se muestra el cliente; en el historial de un cliente, no.
 */
export function transactionColumns({ withCustomer }) {
    return [
        {
            id: 'created_at',
            label: 'Fecha',
            sort: 'created_at',
            className: 'whitespace-nowrap',
            cell: (t) => (
                <span className={struck(t)}>
                    {formatShortDate(t.createdAt)} <span className="text-muted-foreground">{formatTime(t.createdAt)}</span>
                </span>
            ),
        },
        ...(withCustomer
            ? [
                  {
                      id: 'customer',
                      label: 'Cliente',
                      sort: 'customer',
                      firstDir: 'asc',
                      className: 'max-w-[200px] truncate font-semibold',
                      cell: (t) => (
                          <span className={struck(t)}>
                              {t.customer.name}
                              {t.customer.inTrash && <span className="ml-1 text-xs font-normal text-muted-foreground">(papelera)</span>}
                          </span>
                      ),
                  },
              ]
            : []),
        {
            id: 'type',
            label: 'Tipo',
            sort: 'type',
            firstDir: 'asc',
            cell: (t) => (
                <div className="grid gap-0.5">
                    <span className={cn('flex items-center gap-1.5', struck(t))}>
                        <TypeBadge type={t.type} />
                        {t.flag === 'self_stamp' && <OwnBadge />}
                    </span>
                    {t.undone && <span className="text-xs whitespace-nowrap text-muted-foreground">{undoneText(t)}</span>}
                    {(t.type === 'adjustment' || t.type === 'migration') && t.note && <span className="max-w-[260px] text-xs text-muted-foreground">{t.note}</span>}
                    {t.hasPhoto && <PhotoLink t={t} />}
                </div>
            ),
        },
        {
            id: 'quantity',
            label: 'Sellos',
            sort: 'quantity',
            align: 'right',
            className: 'font-semibold whitespace-nowrap',
            cell: (t) => <span className={struck(t)}>{signedQuantity(t)}</span>,
        },
        { id: 'user', label: 'Quién', className: 'max-w-[160px] truncate text-muted-foreground', cell: (t) => t.userName ?? 'Sistema' },
        {
            id: 'origin',
            label: 'Origen',
            className: 'whitespace-nowrap text-muted-foreground',
            cell: (t) => TRANSACTION_ORIGIN_LABELS[t.origin] ?? '—',
        },
    ];
}

/** Fila en el celular. */
export function transactionMobileRow(t, { withCustomer }) {
    return (
        <div className="grid gap-1">
            <div className="flex items-center justify-between gap-3">
                <span className={cn('flex items-center gap-2', struck(t))}>
                    <TypeBadge type={t.type} />
                    {t.flag === 'self_stamp' && <OwnBadge />}
                    {withCustomer && <span className="truncate font-semibold">{t.customer.name}</span>}
                </span>
                <span className={cn('font-semibold', struck(t))}>{signedQuantity(t)}</span>
            </div>
            <div className="text-xs text-muted-foreground">
                {formatShortDate(t.createdAt)} {formatTime(t.createdAt)} · {t.userName ?? 'Sistema'} · {TRANSACTION_ORIGIN_LABELS[t.origin] ?? '—'}
            </div>
            {t.undone && <div className="text-xs text-muted-foreground">{undoneText(t)}</div>}
            {(t.type === 'adjustment' || t.type === 'migration') && t.note && <div className="text-xs text-muted-foreground">{t.note}</div>}
            {t.hasPhoto && <PhotoLink t={t} />}
        </div>
    );
}
