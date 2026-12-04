import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import AppError from '#shared/utils/AppError.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { requireUuidParam } from '#shared/utils/params.js';
import { findCustomerById, listCustomersWithCard } from './customers.repository.js';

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

// FID-19: lista con su tarjeta, para buscar y reenviar la tarjeta (dueño y empleado).
router.get('/', asyncHandler(async (req, res) => {
    const rows = await listCustomersWithCard(req.merchantId);
    ApiResponse.success(res, 200, 'Clientes del comercio', rows.map(toCustomerPayload));
}));

router.get('/:id', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    const customer = await findCustomerById(req.merchantId, id);
    if (!customer) throw new AppError(NOT_FOUND, 404, 'NOT_FOUND');
    ApiResponse.success(res, 200, 'Cliente', customer);
}));

export default router;
