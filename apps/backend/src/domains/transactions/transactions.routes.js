import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { formatShortDate } from '@rebono/shared';
import { getTransactions, getTransactionsCsv, parseFilters, parsePaging } from './transactions.service.js';

// Montado en /api/transactions, solo dueño (auditoría de todo el comercio).
// ?range=all|today|7d|30d|custom&from&to&type&userId(uuid|system)&sort&dir&page&pageSize
const router = Router();

router.get('/', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Movimientos', await getTransactions(req.merchantId, parseFilters(req.query), parsePaging(req.query)));
}));

router.get('/export.csv', asyncHandler(async (req, res) => {
    const csv = await getTransactionsCsv(req.merchantId, parseFilters(req.query));
    const stamp = formatShortDate(new Date()).split('/').reverse().join('-');
    res.set('Cache-Control', 'no-store').attachment(`movimientos-${stamp}.csv`).type('text/csv; charset=utf-8').send(csv);
}));

export default router;
