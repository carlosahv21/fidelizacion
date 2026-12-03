import { Router } from 'express';
import multer from 'multer';
import ApiResponse from '#shared/utils/apiResponse.js';
import AppError from '#shared/utils/AppError.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { validateBody } from '#shared/middlewares/validate.js';
import { requireRole } from '#shared/middlewares/authMiddleware.js';
import { ROLES, merchantProfileSchema } from '@rebono/shared';
import { getProfile, removeLogo, replaceLogo, saveProfile } from './merchant.service.js';

const router = Router();
const ownerOnly = requireRole(ROLES.OWNER);

const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: LOGO_MAX_BYTES, files: 1 },
    fileFilter: (req, file, cb) => {
        if (LOGO_TYPES.includes(file.mimetype)) return cb(null, true);
        return cb(new AppError('El logo debe ser una imagen PNG, JPG o WebP', 400, 'INVALID_IMAGE_TYPE'));
    },
});

/** Pasa los errores de multer a mensajes claros en español. */
const uploadLogo = (req, res, next) =>
    upload.single('logo')(req, res, (err) => {
        if (!err) return next();
        if (err instanceof multer.MulterError) {
            const message =
                err.code === 'LIMIT_FILE_SIZE' ? 'El logo no puede pesar más de 2 MB' : 'No se pudo subir el archivo';
            return next(new AppError(message, 400, err.code));
        }
        return next(err);
    });

// Dueño y empleado pueden ver el perfil; solo el dueño lo edita.
router.get('/profile', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Perfil del negocio', await getProfile(req.merchantId));
}));

router.put('/profile', ownerOnly, validateBody(merchantProfileSchema), asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Cambios guardados', await saveProfile(req.merchantId, req.body));
}));

router.post('/logo', ownerOnly, uploadLogo, asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError('Elige una imagen para el logo', 400, 'LOGO_REQUIRED');
    ApiResponse.success(res, 200, 'Logo actualizado', await replaceLogo(req.merchantId, req.file.buffer));
}));

router.delete('/logo', ownerOnly, asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Logo eliminado', await removeLogo(req.merchantId));
}));

export default router;
