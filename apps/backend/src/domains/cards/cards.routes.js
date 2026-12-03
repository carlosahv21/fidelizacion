import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import AppError from '#shared/utils/AppError.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { requireUuidParam } from '#shared/utils/params.js';
import { listCards, findCardById } from './cards.repository.js';

const router = Router();
const NOT_FOUND = 'Tarjeta no encontrada';

router.get('/', asyncHandler(async (req, res) => {
    const cards = await listCards(req.merchantId);
    ApiResponse.success(res, 200, 'Tarjetas del comercio', cards);
}));

router.get('/:id', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    const card = await findCardById(req.merchantId, id);
    if (!card) throw new AppError(NOT_FOUND, 404, 'NOT_FOUND');
    ApiResponse.success(res, 200, 'Tarjeta', card);
}));

export default router;
