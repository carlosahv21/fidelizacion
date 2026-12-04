import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import AppError from '#shared/utils/AppError.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { requireUuidParam } from '#shared/utils/params.js';
import { listCards, findCardById, addStamps, undoStamp } from './cards.repository.js';
import { ROLES } from '@rebono/shared';
import { getGoogleSaveUrl, syncCardToWallet } from '#services/googleWallet/googleWallet.service.js';
import { notifyRewardReady } from '#services/googleWallet/walletNotifications.js';
import { lookupCard } from './scan.service.js';

const router = Router();
const NOT_FOUND = 'Tarjeta no encontrada';
const MAX_STAMPS_PER_REQUEST = 20;

/** quantity opcional: entero entre 1 y 20 (1 por defecto). */
function parseQuantity(value) {
    if (value === undefined || value === null) return 1;
    if (!Number.isInteger(value) || value < 1 || value > MAX_STAMPS_PER_REQUEST) {
        throw new AppError(
            `quantity debe ser un número entero entre 1 y ${MAX_STAMPS_PER_REQUEST}`,
            400,
            'INVALID_QUANTITY'
        );
    }
    return value;
}

router.get('/', asyncHandler(async (req, res) => {
    const cards = await listCards(req.merchantId);
    ApiResponse.success(res, 200, 'Tarjetas del comercio', cards);
}));

// FID-21: escáner de caja. ?code= uuid del QR o código corto de 8 caracteres.
router.get('/lookup', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Tarjeta', await lookupCard(req.merchantId, req.query.code));
}));

router.get('/:id', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    const card = await findCardById(req.merchantId, id);
    if (!card) throw new AppError(NOT_FOUND, 404, 'NOT_FOUND');
    ApiResponse.success(res, 200, 'Tarjeta', card);
}));

// FID-9: emite la tarjeta en Google Wallet y devuelve el enlace "Agregar a Google Wallet".
router.post('/:id/google-wallet', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    const saveUrl = await getGoogleSaveUrl(req.merchantId, id);
    ApiResponse.success(res, 200, 'Enlace para agregar a Google Wallet', { saveUrl });
}));

// FID-9 (mínimo): suma sellos y actualiza la tarjeta en Google.
// FID-15 aplica las reglas del programa y avisa al cliente cuando completa.
// FID-22 le agrega el escáner y la pantalla; FID-23 la redención.
router.post('/:id/stamps', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    const quantity = parseQuantity(req.body?.quantity);

    const result = await addStamps(req.merchantId, id, quantity, req.user?.id ?? null);
    const googleSync = await syncCardToWallet(req.merchantId, id);
    const notification = result.completed ? await notifyRewardReady(req.merchantId, id) : 'skipped';

    ApiResponse.success(res, 201, 'Sello registrado', { ...result, googleSync, notification, serverNow: new Date() });
}));

// FID-22: deshacer un sello (5 minutos; quien lo dio o el dueño).
router.post('/:id/stamps/:transactionId/undo', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    const transactionId = requireUuidParam(req.params.transactionId, 'No encontramos ese sello');

    const result = await undoStamp(req.merchantId, id, transactionId, req.user, { isOwner: req.user.role === ROLES.OWNER });
    const googleSync = await syncCardToWallet(req.merchantId, id);
    ApiResponse.success(res, 200, 'Sello deshecho', { ...result, googleSync });
}));

export default router;
