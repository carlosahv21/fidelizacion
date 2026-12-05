import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import AppError from '#shared/utils/AppError.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { requireUuidParam } from '#shared/utils/params.js';
import { listCards, findCardById, findCardSyncState, addStamps, redeemReward, undoRedemption, undoStamp } from './cards.repository.js';
import { ROLES, TRANSACTION_ORIGINS, formatShortDate, isUuid } from '@rebono/shared';
import { getGoogleSaveUrl, syncCardToWallet } from '#services/googleWallet/googleWallet.service.js';
import { notifyRewardReady, postPassMessage } from '#services/googleWallet/walletNotifications.js';
import { lookupCard } from './scan.service.js';
import { getTransactions, parseFilters, parsePaging } from '#domains/transactions/transactions.service.js';
import migrationRoutes from './migration.routes.js';
import { reminderStatus, sendToCard } from '#domains/reactivation/reactivation.service.js';
import { migrationStatus } from './migration.repository.js';

const router = Router();
const NOT_FOUND = 'Tarjeta no encontrada';

// FID-26: pasar sellos de la tarjeta de cartón.
router.use(migrationRoutes);
const MAX_STAMPS_PER_REQUEST = 20;

const ORIGINS = Object.values(TRANSACTION_ORIGINS).filter((o) => o !== TRANSACTION_ORIGINS.SYSTEM);

/** origin opcional (FID-24): desde dónde se hizo. Sin origen se guarda NULL. */
function parseOrigin(value) {
    if (value === undefined || value === null || value === '') return null;
    if (!ORIGINS.includes(value)) throw new AppError('origin no es válido', 400, 'INVALID_ORIGIN');
    return value;
}

/** idempotencyKey opcional (FID-25): uuid que genera el panel por cada intención de sellar o canjear. */
function parseIdempotencyKey(value) {
    if (value === undefined || value === null || value === '') return null;
    if (!isUuid(value)) throw new AppError('idempotencyKey no es válida', 400, 'INVALID_IDEMPOTENCY_KEY');
    return value;
}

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
    const result = await lookupCard(req.merchantId, req.query.code);
    // FID-25: el panel avisa antes si es la tarjeta de quien está sellando.
    const ownCard = Boolean(req.user.phone) && req.user.phone === result.customer.phone;
    // FID-26: si ya se pasaron los sellos de su tarjeta de cartón.
    const migration = await migrationStatus(req.merchantId, result.card.id);
    ApiResponse.success(res, 200, 'Tarjeta', { ...result, ownCard, viewerRole: req.user.role, migration });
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

    const result = await addStamps(req.merchantId, id, quantity, req.user, {
        origin: parseOrigin(req.body?.origin),
        idempotencyKey: parseIdempotencyKey(req.body?.idempotencyKey),
        confirmRecent: req.body?.confirmRecent === true,
    });
    // Repetido (FID-25): ya se sincronizó y notificó la primera vez.
    const googleSync = result.replayed ? 'skipped' : await syncCardToWallet(req.merchantId, id);
    const notification = result.completed && !result.replayed ? await notifyRewardReady(req.merchantId, id) : 'skipped';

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

// FID-20: reintentar ya la actualización del pase de esta tarjeta (dueño y empleado).
router.post('/:id/wallet-sync', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    if (!(await findCardById(req.merchantId, id))) throw new AppError(NOT_FOUND, 404, 'NOT_FOUND');
    const result = await syncCardToWallet(req.merchantId, id);
    const row = await findCardSyncState(req.merchantId, id);
    const message = result === 'ok' ? 'Tarjeta al día en Wallet' : result === 'skipped' ? 'El cliente aún no guardó la tarjeta en Wallet' : 'Google no respondió: lo seguiremos intentando';
    ApiResponse.success(res, 200, message, { result, walletSync: row });
}));

// FID-30: recordatorio de reactivación a este cliente (dueño y empleado).
router.get('/:id/reminder', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    ApiResponse.success(res, 200, 'Recordatorio', await reminderStatus(req.merchantId, id));
}));

router.post('/:id/reminder', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    const data = await sendToCard(req.merchantId, id, req.user.id);
    const message =
        data.result === 'sent'
            ? 'Recordatorio enviado a su Wallet'
            : data.result === 'failed'
              ? 'Google no respondió: intenta de nuevo en unos minutos'
              : data.result === 'not_inactive'
                ? 'Este cliente ya no está sin venir'
                : data.reason ?? 'No se puede enviar ahora';
    ApiResponse.success(res, 200, message, data);
}));

// FID-24: historial de una tarjeta (dueño y empleado).
router.get('/:id/transactions', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    if (!(await findCardById(req.merchantId, id))) throw new AppError(NOT_FOUND, 404, 'NOT_FOUND');
    ApiResponse.success(res, 200, 'Movimientos', await getTransactions(req.merchantId, parseFilters(req.query, { cardId: id }), parsePaging(req.query)));
}));

// FID-23: canjear el premio. body.cycle = vuelta que vio el panel (evita canjes dobles).
router.post('/:id/redeem', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    const cycle = Number.isInteger(req.body?.cycle) ? req.body.cycle : null;

    const result = await redeemReward(req.merchantId, id, cycle, req.user, {
        origin: parseOrigin(req.body?.origin),
        idempotencyKey: parseIdempotencyKey(req.body?.idempotencyKey),
    });
    const googleSync = result.replayed ? 'skipped' : await syncCardToWallet(req.merchantId, id);
    const message = result.replayed
        ? 'skipped'
        : await postPassMessage(req.merchantId, id, {
              header: '¡Disfruta tu premio!',
              body: `Canjeaste tu premio el ${formatShortDate(new Date()).slice(0, 5)}. ¡Gracias por volver!`,
          });
    ApiResponse.success(res, 201, 'Premio canjeado', { ...result, googleSync, message, serverNow: new Date() });
}));

router.post('/:id/redemptions/:transactionId/undo', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    const transactionId = requireUuidParam(req.params.transactionId, 'No encontramos ese canje');

    const result = await undoRedemption(req.merchantId, id, transactionId, req.user, { isOwner: req.user.role === ROLES.OWNER });
    const googleSync = await syncCardToWallet(req.merchantId, id);
    ApiResponse.success(res, 200, 'Canje deshecho', { ...result, googleSync });
}));

export default router;
