// Historial de movimientos (FID-24).
import AppError from '#shared/utils/AppError.js';
import {
    ANONYMIZED_CUSTOMER_NAME,
    CUSTOMER_PAGE_SIZES,
    DEFAULT_CUSTOMER_PAGE_SIZE,
    TRANSACTION_ORIGIN_LABELS,
    TRANSACTION_TYPE_LABELS,
    TRANSACTION_TYPES,
    formatShortDate,
    formatTime,
    isUuid,
} from '@rebono/shared';
import { listTransactionsForExport, listTransactionsPage } from './transactions.repository.js';

const RANGES = ['all', 'today', '7d', '30d', 'custom'];
const SORTS = ['created_at', 'customer', 'type', 'quantity'];
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** Lee y valida los filtros de la query string. */
export function parseFilters(query, { cardId } = {}) {
    const range = RANGES.includes(query.range) ? query.range : 'all';
    // cardId de la ruta manda; en /transactions puede venir por query (enlaces de alertas, FID-25).
    const filters = { cardId: cardId ?? (isUuid(query.cardId) ? query.cardId : undefined), range };
    if (Object.values(TRANSACTION_TYPES).includes(query.type)) filters.type = query.type;
    if (query.userId === 'system' || isUuid(query.userId)) filters.userId = query.userId;
    if (range === 'custom') {
        if (query.from && !isDate(query.from)) throw new AppError('La fecha "desde" no es válida', 400, 'INVALID_DATE');
        if (query.to && !isDate(query.to)) throw new AppError('La fecha "hasta" no es válida', 400, 'INVALID_DATE');
        filters.from = query.from || null;
        filters.to = query.to || null;
    }
    return filters;
}

export function parsePaging(query) {
    const page = Number.parseInt(query.page, 10);
    const pageSize = Number(query.pageSize);
    return {
        sort: SORTS.includes(query.sort) ? query.sort : 'created_at',
        dir: query.dir === 'asc' ? 'asc' : 'desc',
        page: Number.isInteger(page) && page > 0 ? page : 1,
        pageSize: CUSTOMER_PAGE_SIZES.includes(pageSize) ? pageSize : DEFAULT_CUSTOMER_PAGE_SIZE,
    };
}

const customerLabel = (row) =>
    row.customer_anonymized_at ? ANONYMIZED_CUSTOMER_NAME : row.customer_name;

const toPayload = (row) => ({
    id: row.id,
    type: row.type,
    quantity: row.quantity,
    origin: row.origin,
    // 'self_stamp': el dueño se selló o canjeó su propia tarjeta (FID-25).
    flag: row.flag,
    // FID-26: la migración trae foto del cartón.
    hasPhoto: Boolean(row.has_photo),
    note: row.note,
    createdAt: row.created_at,
    cardId: row.card_id,
    customer: {
        id: row.customer_id,
        name: customerLabel(row),
        inTrash: Boolean(row.customer_deleted_at) && !row.customer_anonymized_at,
    },
    // null = lo hizo el sistema (vencimientos)
    userName: row.user_name,
    undone: row.undone_at ? { at: row.undone_at, by: row.undone_by } : null,
});

export async function getTransactions(merchantId, filters, paging) {
    const { rows, total } = await listTransactionsPage(merchantId, filters, paging);
    return { items: rows.map(toPayload), total, page: paging.page, pageSize: paging.pageSize };
}

// ── CSV ───────────────────────────────────────────────────────────────

const csvCell = (value) => {
    const text = String(value ?? '');
    // Comillas si hace falta; y se neutralizan fórmulas al abrir en Excel.
    const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
    return /[",;\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** CSV con BOM UTF-8 (Excel muestra bien las tildes) y separador ';' (Excel en español). */
export async function getTransactionsCsv(merchantId, filters) {
    const rows = await listTransactionsForExport(merchantId, filters);
    const header = ['Fecha', 'Hora', 'Cliente', 'Tipo', 'Cantidad', 'Quién', 'Origen', 'Estado'];
    const lines = rows.map((row) =>
        [
            formatShortDate(row.created_at),
            formatTime(row.created_at),
            customerLabel(row),
            TRANSACTION_TYPE_LABELS[row.type] ?? row.type,
            row.quantity,
            row.user_name ?? 'Sistema',
            TRANSACTION_ORIGIN_LABELS[row.origin] ?? '—',
            row.undone_at ? `Deshecho por ${row.undone_by ?? 'Sistema'} el ${formatShortDate(row.undone_at)} a las ${formatTime(row.undone_at)}` : '',
        ]
            .map(csvCell)
            .join(';')
    );
    return `﻿${[header.join(';'), ...lines].join('\r\n')}\r\n`;
}
