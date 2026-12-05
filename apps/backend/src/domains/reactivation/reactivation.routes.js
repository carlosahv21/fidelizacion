import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { previewManual, sendManual } from './reactivation.service.js';

// Montado en /api/reactivation, solo dueño (FID-30).
const router = Router();

router.get('/preview', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Clientes inactivos', await previewManual(req.merchantId));
}));

router.post('/send', asyncHandler(async (req, res) => {
    const result = await sendManual(req.merchantId, req.user.id);
    const message =
        result.sent === 0 && result.failed === 0
            ? 'No había recordatorios para enviar'
            : result.sent === 0
              ? `No se pudieron enviar (${result.failed}): Google no respondió. Intenta de nuevo en unos minutos`
              : `Enviamos ${result.sent} recordatorio${result.sent === 1 ? '' : 's'}${result.failed ? `; ${result.failed} fallaron (Google no respondió)` : ''}`;
    ApiResponse.success(res, 200, message, result);
}));

export default router;
