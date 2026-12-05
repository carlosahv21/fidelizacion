import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { getNotifications, getUnreadCount, markAllRead, markRead } from './notifications.service.js';

// Montado en /api/notifications (FID-48): dueño y empleado; cada uno ve lo suyo.
const router = Router();

router.get('/', asyncHandler(async (req, res) => {
    const { page, pageSize } = req.query;
    ApiResponse.success(res, 200, 'Notificaciones', await getNotifications(req, { page, pageSize }));
}));

router.get('/unread-count', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Sin leer', await getUnreadCount(req));
}));

router.post('/read-all', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Todas marcadas como leídas', await markAllRead(req));
}));

router.post('/:id/read', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Leída', await markRead(req, req.params.id));
}));

export default router;
