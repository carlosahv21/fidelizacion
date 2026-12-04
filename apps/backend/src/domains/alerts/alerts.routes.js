import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { getAlerts, reviewAlert } from './alerts.service.js';

// Montado en /api/alerts, solo dueño (FID-25).
const router = Router();

router.get('/', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Actividad para revisar', await getAlerts(req.merchantId));
}));

router.post('/review', asyncHandler(async (req, res) => {
    await reviewAlert(req.merchantId, req.body?.key, req.user.id);
    ApiResponse.success(res, 200, 'Marcada como revisada', null);
}));

export default router;
