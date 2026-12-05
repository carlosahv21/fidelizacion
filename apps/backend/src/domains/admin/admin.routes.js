import { Router } from 'express';
import { MERCHANT_STATUS, adminCreateMerchantSchema, noticeSchema, suspendMerchantSchema } from '@rebono/shared';
import { validateBody } from '#shared/middlewares/validate.js';
import { requireUuidParam } from '#shared/utils/params.js';
import ApiResponse from '#shared/utils/apiResponse.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import {
    createMerchant,
    createNotice,
    deleteNotice,
    getActions,
    getIncidents,
    getMerchant,
    getMerchants,
    getMetrics,
    getNotices,
    resetOwnerPassword,
    retryWallet,
    setStatus,
} from './admin.service.js';

// Montado en /api/admin (FID-35): solo superadmin (ver app.js).
const router = Router();
const merchantId = (req) => requireUuidParam(req.params.id, 'Comercio no encontrado');

router.get('/metrics', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Métricas', await getMetrics());
}));

router.get('/merchants', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Comercios', await getMerchants(req.query));
}));

router.post('/merchants', validateBody(adminCreateMerchantSchema), asyncHandler(async (req, res) => {
    ApiResponse.success(res, 201, 'Comercio creado', await createMerchant(req.body, req.user.id));
}));

router.get('/merchants/:id', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Comercio', await getMerchant(merchantId(req)));
}));

router.post('/merchants/:id/suspend', validateBody(suspendMerchantSchema), asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Comercio suspendido', await setStatus(merchantId(req), MERCHANT_STATUS.SUSPENDED, req.body.reason, req.user.id));
}));

router.post('/merchants/:id/reactivate', validateBody(suspendMerchantSchema), asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Comercio reactivado', await setStatus(merchantId(req), MERCHANT_STATUS.ACTIVE, req.body.reason, req.user.id));
}));

router.post('/merchants/:id/reset-owner-password', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Contraseña restablecida', await resetOwnerPassword(merchantId(req), req.user.id));
}));

router.post('/merchants/:id/wallet-retry', asyncHandler(async (req, res) => {
    const result = await retryWallet(merchantId(req), req.user.id);
    ApiResponse.success(res, 200, result.message, result);
}));

router.get('/incidents', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Incidencias', await getIncidents());
}));

router.get('/notices', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Avisos', await getNotices());
}));

router.post('/notices', validateBody(noticeSchema), asyncHandler(async (req, res) => {
    ApiResponse.success(res, 201, 'Aviso enviado', await createNotice(req.body, req.user.id));
}));

router.delete('/notices/:id', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, 'Aviso no encontrado');
    ApiResponse.success(res, 200, 'Aviso borrado', await deleteNotice(id, req.user.id));
}));

router.get('/actions', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Registro', await getActions(req.query));
}));

export default router;
