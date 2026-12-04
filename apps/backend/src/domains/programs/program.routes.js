import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { requireUuidParam } from '#shared/utils/params.js';
import { validateBody } from '#shared/middlewares/validate.js';
import { requireRole } from '#shared/middlewares/authMiddleware.js';
import { ROLES, programSchema } from '@rebono/shared';
import { createProgram, editProgram, getActiveProgram } from './program.service.js';
import {
    getPosterDownload,
    getQrDownload,
    getRegistrationLink,
    regenerateRegistrationLink,
} from '#domains/registration/registration.service.js';

// Montado en /api/programs (sesión de comercio). Ver: dueño y empleado; editar: dueño.
const router = Router();
const ownerOnly = requireRole(ROLES.OWNER);

router.get('/active', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Programa activo', await getActiveProgram(req.merchantId));
}));

router.post('/', ownerOnly, validateBody(programSchema), asyncHandler(async (req, res) => {
    ApiResponse.success(res, 201, 'Programa creado', await createProgram(req.merchantId, req.body));
}));

router.put('/:id', ownerOnly, validateBody(programSchema), asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, 'Programa no encontrado');
    ApiResponse.success(res, 200, 'Programa guardado', await editProgram(req.merchantId, id, req.body));
}));

// ── Enlace de registro, QR y afiche (FID-17). Ver: dueño y empleado; regenerar: dueño.
const programId = (req) => requireUuidParam(req.params.id, 'Programa no encontrado');

router.get('/:id/registration-link', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Enlace de registro', await getRegistrationLink(req.merchantId, programId(req)));
}));

router.post('/:id/registration-link/regenerate', ownerOnly, asyncHandler(async (req, res) => {
    ApiResponse.success(res, 201, 'Enlace regenerado', await regenerateRegistrationLink(req.merchantId, programId(req)));
}));

router.get('/:id/registration-link/qr.png', asyncHandler(async (req, res) => {
    const { png, filename } = await getQrDownload(req.merchantId, programId(req));
    res.set('Cache-Control', 'no-store').attachment(filename).type('png').send(png);
}));

router.get('/:id/registration-link/poster.pdf', asyncHandler(async (req, res) => {
    const { pdf, filename } = await getPosterDownload(req.merchantId, programId(req));
    res.set('Cache-Control', 'no-store').attachment(filename).type('pdf').send(pdf);
}));

export default router;
