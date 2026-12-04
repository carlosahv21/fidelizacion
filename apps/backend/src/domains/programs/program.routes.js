import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { requireUuidParam } from '#shared/utils/params.js';
import { validateBody } from '#shared/middlewares/validate.js';
import { requireRole } from '#shared/middlewares/authMiddleware.js';
import { ROLES, programSchema } from '@rebono/shared';
import { createProgram, editProgram, getActiveProgram } from './program.service.js';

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

export default router;
