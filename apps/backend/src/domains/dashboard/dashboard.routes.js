import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { ROLES } from '@rebono/shared';
import { getDashboard } from './dashboard.service.js';

// GET /api/dashboard?range=today|7d|30d|month (el empleado siempre recibe hoy).
const router = Router();

router.get('/', asyncHandler(async (req, res) => {
    const data = await getDashboard(req.merchantId, {
        range: req.query.range,
        isOwner: req.user.role === ROLES.OWNER,
        userId: req.user.id,
    });
    ApiResponse.success(res, 200, 'Dashboard', data);
}));

export default router;
