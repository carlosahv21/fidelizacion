import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { requireUuidParam } from '#shared/utils/params.js';
import { validateBody } from '#shared/middlewares/validate.js';
import { memberCreateSchema, memberUpdateSchema } from '@rebono/shared';
import { addMember, changeMember, getTeam, resetMemberPassword } from './team.service.js';

// Montado en /api/team detrás de authenticate, requireMerchant y requireRole(OWNER).
const router = Router();
const NOT_FOUND = 'Miembro del equipo no encontrado';

router.get('/', asyncHandler(async (req, res) => {
    ApiResponse.success(res, 200, 'Equipo del comercio', await getTeam(req.merchantId, req.user.id));
}));

// La contraseña temporal solo viaja en esta respuesta; nunca se guarda en texto plano.
router.post('/', validateBody(memberCreateSchema), asyncHandler(async (req, res) => {
    ApiResponse.success(res, 201, 'Miembro agregado', await addMember(req.merchantId, req.user.id, req.body));
}));

router.patch('/:id', validateBody(memberUpdateSchema), asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    ApiResponse.success(res, 200, 'Cambios guardados', await changeMember(req.merchantId, req.user.id, id, req.body));
}));

router.post('/:id/reset-password', asyncHandler(async (req, res) => {
    const id = requireUuidParam(req.params.id, NOT_FOUND);
    ApiResponse.success(res, 200, 'Nueva contraseña temporal generada', await resetMemberPassword(req.merchantId, req.user.id, id));
}));

export default router;
