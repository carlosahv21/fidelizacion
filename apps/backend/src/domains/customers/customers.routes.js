import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import AppError from '#shared/utils/AppError.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { requireUuidParam } from '#shared/utils/params.js';
import { normalizeColombianMobile } from '@rebono/shared';
import { listCustomers, findCustomerById, findCustomerWithCardByPhone } from './customers.repository.js';

const router = Router();
const NOT_FOUND = 'Cliente no encontrado';

router.get('/', asyncHandler(async (req, res) => {
    const customers = await listCustomers(req.merchantId);
    ApiResponse.success(res, 200, 'Clientes del comercio', customers);
}));

// FID-19: buscar un cliente por celular para reenviarle su tarjeta (dueño y empleado).
router.get('/lookup', asyncHandler(async (req, res) => {
    const phone = normalizeColombianMobile(req.query.phone);
    if (!phone) throw new AppError('Escribe un celular colombiano de 10 dígitos (empieza por 3)', 400, 'INVALID_PHONE');

    const row = await findCustomerWithCardByPhone(req.merchantId, phone);
    if (!row) throw new AppError('No hay ningún cliente con ese celular', 404, 'NOT_FOUND');

    ApiResponse.success(res, 200, 'Cliente', {
        id: row.id,
        name: row.name,
        phone: row.phone,
        birthDate: row.birth_date,
        source: row.source,
        createdAt: row.created_at,
        card: row.card_id && row.program_active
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
}));

router.get('/:id', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    const customer = await findCustomerById(req.merchantId, id);
    if (!customer) throw new AppError(NOT_FOUND, 404, 'NOT_FOUND');
    ApiResponse.success(res, 200, 'Cliente', customer);
}));

export default router;
