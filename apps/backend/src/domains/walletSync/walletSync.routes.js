// Estado de sincronización con Google Wallet (FID-20). Montado en /api/wallet-sync, solo dueño.
import { Router } from 'express';
import knex from '#config/knex.js';
import { scoped } from '#shared/db/scoped.js';
import ApiResponse from '#shared/utils/apiResponse.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { syncCardToWallet, syncProgramClass } from '#services/googleWallet/googleWallet.service.js';
import { retryNow } from '#services/googleWallet/walletSyncState.js';

const router = Router();

async function summary(merchantId) {
    const cards = await scoped('cards', merchantId)
        .whereNotNull('google_wallet_object_id')
        .select(
            knex.raw("count(*) FILTER (WHERE wallet_sync_status = 'error')::int AS errors"),
            knex.raw("count(*) FILTER (WHERE wallet_sync_status = 'pending')::int AS pending")
        )
        .first();
    const programs = await scoped('loyalty_programs', merchantId)
        .whereNotNull('google_wallet_class_id')
        .select(
            knex.raw("count(*) FILTER (WHERE wallet_sync_status = 'error')::int AS errors"),
            knex.raw("count(*) FILTER (WHERE wallet_sync_status = 'pending')::int AS pending")
        )
        .first();
    return {
        cardErrors: cards.errors,
        cardsPending: cards.pending,
        programErrors: programs.errors,
        programsPending: programs.pending,
    };
}

router.get('/summary', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Estado de Wallet', await summary(req.merchantId));
}));

// "Reintentar ahora": todo lo pendiente o con error del comercio, en el momento.
router.post('/retry', asyncHandler(async (req, res) => {
    const merchantId = req.merchantId;
    await retryNow('cards', { merchant_id: merchantId });
    await retryNow('loyalty_programs', { merchant_id: merchantId });

    const programs = await scoped('loyalty_programs', merchantId).where({ wallet_sync_status: 'pending' }).limit(20).pluck('id');
    for (const id of programs) await syncProgramClass(merchantId, id);
    const cards = await scoped('cards', merchantId).where({ wallet_sync_status: 'pending' }).limit(100).pluck('id');
    let ok = 0;
    for (const id of cards) if ((await syncCardToWallet(merchantId, id)) === 'ok') ok += 1;

    const after = await summary(merchantId);
    const message =
        cards.length === 0 && programs.length === 0
            ? 'No había nada pendiente'
            : after.cardErrors + after.cardsPending + after.programErrors + after.programsPending === 0
              ? 'Todo quedó al día en Wallet'
              : `Se actualizaron ${ok} de ${cards.length} tarjetas; el resto se seguirá reintentando`;
    ApiResponse.success(res, 200, message, after);
}));

export default router;
