import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import AppError from '#shared/utils/AppError.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { requireUuidParam } from '#shared/utils/params.js';
import { findCustomerById, listCustomersPage } from './customers.repository.js';

const router = Router();
const NOT_FOUND = 'Cliente no encontrado';

/** Fila de cliente + tarjeta → lo que ve el panel (lista y búsqueda, FID-19). */
const toCustomerPayload = (row) => ({
    id: row.id,
    name: row.name,
    phone: row.phone,
    birthDate: row.birth_date,
    source: row.source,
    createdAt: row.created_at,
    card: row.card_id
        ? {
              id: row.card_id,
              currentStamps: row.current_stamps,
              stampsRequired: row.stamps_required,
              status: row.card_status,
              rewardExpiresAt: row.reward_expires_at,
              walletLinkCreated: Boolean(row.google_wallet_object_id),
          }
        : null,
});

const PAGE_SIZE_MAX = 50;

/** Entero positivo de la query string, con valor por defecto y tope. */
const intParam = (value, fallback, max = Infinity) => {
    const n = Number.parseInt(value, 10);
    return Number.isInteger(n) && n > 0 ? Math.min(n, max) : fallback;
};

// FID-19: lista paginada con búsqueda (nombre o celular), para reenviar la tarjeta.
// ?q=&page=1&pageSize=20 — dueño y empleado.
router.get('/', asyncHandler(async (req, res) => {
    const page = intParam(req.query.page, 1);
    const pageSize = intParam(req.query.pageSize, 20, PAGE_SIZE_MAX);
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 60) : '';

    const { rows, total } = await listCustomersPage(req.merchantId, { q, page, pageSize });
    ApiResponse.success(res, 200, 'Clientes del comercio', {
        items: rows.map(toCustomerPayload),
        total,
        page,
        pageSize,
    });
}));

router.get('/:id', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    const customer = await findCustomerById(req.merchantId, id);
    if (!customer) throw new AppError(NOT_FOUND, 404, 'NOT_FOUND');
    ApiResponse.success(res, 200, 'Cliente', customer);
}));

export default router;
