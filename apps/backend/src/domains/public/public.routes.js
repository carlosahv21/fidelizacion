// Rutas públicas, sin sesión (FID-14). Nunca exponen datos personales.
import { Router } from 'express';
import helmet from 'helmet';
import ApiResponse from '#shared/utils/apiResponse.js';
import AppError from '#shared/utils/AppError.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { requireUuidParam } from '#shared/utils/params.js';
import { findProgramDesignById } from '#domains/programs/programs.repository.js';
import { getBannerFile } from '#services/banner/bannerService.js';
import { publicLimiter } from '#shared/middlewares/rateLimiter.js';
import { getPublicRegistration } from '#domains/registration/registration.service.js';

const router = Router();

// Google Wallet descarga el banner desde sus servidores.
router.get(
    '/programs/:id/banner/:filled.png',
    helmet.crossOriginResourcePolicy({ policy: 'cross-origin' }),
    asyncHandler(async (req, res) => {
        const id = requireUuidParam(req.params.id, 'Banner no encontrado');
        const filled = Number(req.params.filled);

        const program = await findProgramDesignById(id);
        if (!program || !Number.isInteger(filled) || filled < 0 || filled > program.stamps_required) {
            throw new AppError('Banner no encontrado', 404, 'NOT_FOUND');
        }

        const file = await getBannerFile(program, filled);
        res.set('Cache-Control', 'public, max-age=86400');
        res.type('png').sendFile(file);
    })
);

// FID-17: página de registro /r/<code> (el QR del mostrador). Solo datos de vitrina.
router.get('/r/:code', publicLimiter, asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Registro', await getPublicRegistration(String(req.params.code).toLowerCase()));
}));

export default router;
