// Migración de tarjetas físicas (FID-26). Se monta dentro de /api/cards.
import { Router } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import ApiResponse from '#shared/utils/apiResponse.js';
import AppError from '#shared/utils/AppError.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { requireRole } from '#shared/middlewares/authMiddleware.js';
import { requireUuidParam } from '#shared/utils/params.js';
import { ROLES, TRANSACTION_ORIGINS, isUuid, stampsLabel } from '@rebono/shared';
import { readFile, saveFile } from '#services/storage/fileStorage.js';
import { syncCardToWallet } from '#services/googleWallet/googleWallet.service.js';
import { notifyRewardReady, postPassMessage } from '#services/googleWallet/walletNotifications.js';
import { correctMigration, migrateStamps, migrationPhotoPath, undoMigration } from './migration.repository.js';

const router = Router();
const NOT_FOUND = 'Tarjeta no encontrada';
const MAX_STAMPS = 50;
const PHOTO_MAX_BYTES = 8 * 1024 * 1024;
const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif'];
const ORIGINS = Object.values(TRANSACTION_ORIGINS).filter((o) => o !== TRANSACTION_ORIGINS.SYSTEM);

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: PHOTO_MAX_BYTES, files: 1 },
    fileFilter: (req, file, cb) => {
        if (PHOTO_TYPES.includes(file.mimetype)) return cb(null, true);
        return cb(new AppError('La foto debe ser una imagen (JPG, PNG o WebP)', 400, 'INVALID_IMAGE_TYPE'));
    },
});

const uploadPhoto = (req, res, next) =>
    upload.single('photo')(req, res, (err) => {
        if (!err) return next();
        if (err instanceof multer.MulterError) {
            const message = err.code === 'LIMIT_FILE_SIZE' ? 'La foto no puede pesar más de 8 MB' : 'No se pudo subir la foto';
            return next(new AppError(message, 400, err.code));
        }
        return next(err);
    });

function parseQuantity(value, { allowZero = false } = {}) {
    const quantity = Number(value);
    const min = allowZero ? 0 : 1;
    if (!Number.isInteger(quantity) || quantity < min || quantity > MAX_STAMPS) {
        throw new AppError(`Escribe cuántos sellos tenía (entre ${min} y ${MAX_STAMPS})`, 400, 'INVALID_QUANTITY');
    }
    return quantity;
}

const cleanNote = (value) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, 200) : null);

/** Foto del cartón: se gira según el celular, se achica a 1600 px y se guarda como JPG (privada). */
async function storePhoto(merchantId, file) {
    if (!file) return null;
    let jpg;
    try {
        jpg = await sharp(file.buffer).rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
    } catch {
        throw new AppError('El archivo no es una imagen válida', 400, 'INVALID_IMAGE');
    }
    return saveFile(`migrations/${merchantId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`, jpg);
}

// Pasar los sellos del cartón (dueño y empleado). multipart: quantity, note?, origin?, idempotencyKey?, photo?
router.post('/:id/migration', uploadPhoto, asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    const quantity = parseQuantity(req.body?.quantity);
    const origin = ORIGINS.includes(req.body?.origin) ? req.body.origin : null;
    const idempotencyKey = isUuid(req.body?.idempotencyKey) ? req.body.idempotencyKey : null;
    const photoPath = await storePhoto(req.merchantId, req.file);

    const result = await migrateStamps(req.merchantId, id, quantity, req.user, { origin, note: cleanNote(req.body?.note), photoPath, idempotencyKey });

    let googleSync = 'skipped';
    let notification = 'skipped';
    if (!result.replayed) {
        googleSync = await syncCardToWallet(req.merchantId, id);
        // Cartón lleno: el aviso normal de premio listo. Si no, un mensaje sin sonido.
        notification = result.completed
            ? await notifyRewardReady(req.merchantId, id)
            : await postPassMessage(req.merchantId, id, {
                  header: 'Tus sellos ya están aquí',
                  body: `Pasamos tus ${stampsLabel(quantity)} de la tarjeta de cartón. ¡Gracias por seguir con nosotros!`,
              });
    }
    ApiResponse.success(res, 201, `${stampsLabel(quantity)} pasados a la tarjeta digital`, { ...result, googleSync, notification, serverNow: new Date() });
}));

router.post('/:id/migration/:transactionId/undo', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    const transactionId = requireUuidParam(req.params.transactionId, 'Migración no encontrada');
    const result = await undoMigration(req.merchantId, id, transactionId, req.user, { isOwner: req.user.role === ROLES.OWNER });
    const googleSync = await syncCardToWallet(req.merchantId, id);
    ApiResponse.success(res, 200, 'Migración deshecha', { ...result, googleSync });
}));

// Corregir (solo dueño): { quantity: sellos correctos del cartón, note? }
router.put('/:id/migration', requireRole(ROLES.OWNER), asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    const quantity = parseQuantity(req.body?.quantity, { allowZero: true });
    const result = await correctMigration(req.merchantId, id, quantity, req.user, cleanNote(req.body?.note));
    const googleSync = await syncCardToWallet(req.merchantId, id);
    const notification = result.completed ? await notifyRewardReady(req.merchantId, id) : 'skipped';
    ApiResponse.success(res, 200, `Migración corregida: ${result.before} → ${result.after}`, { ...result, googleSync, notification });
}));

// Foto del cartón (con sesión: dueño y empleado del comercio).
router.get('/:id/migration/:transactionId/photo', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    const transactionId = requireUuidParam(req.params.transactionId, 'Migración no encontrada');
    const row = await migrationPhotoPath(req.merchantId, id, transactionId);
    const file = row?.photo_path ? await readFile(row.photo_path) : null;
    if (!file) throw new AppError('Esta migración no tiene foto', 404, 'NOT_FOUND');
    res.set('Cache-Control', 'private, max-age=3600').type('image/jpeg').send(file);
}));

export default router;
