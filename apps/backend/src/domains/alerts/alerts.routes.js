import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { getAlerts, getReviews, reviewAlert } from './alerts.service.js';

// Montado en /api/alerts, solo dueño (FID-25).
const router = Router();

router.get('/', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Actividad para revisar', await getAlerts(req.merchantId));
}));

// Para el aviso de Inicio y el número del menú.
router.get('/count', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Pendientes', { pending: (await getAlerts(req.merchantId)).length });
}));

router.get('/reviewed', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Revisadas', await getReviews(req.merchantId));
}));

// { key, outcome: 'ok' | 'problem', note?, removeStamps? }
router.post('/review', asyncHandler(async (req, res) => {
    const result = await reviewAlert(req.merchantId, req.body ?? {}, req.user.id);
    ApiResponse.success(res, 200, result.removed ? `Revisada. Se quitaron ${result.removed.removed} sellos.` : 'Revisada', result);
}));

export default router;
