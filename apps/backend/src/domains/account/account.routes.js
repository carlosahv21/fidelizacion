// "Mi cuenta" (FID-13): cualquier usuario con sesión cambia su nombre y su contraseña.
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import ApiResponse from '#shared/utils/apiResponse.js';
import AppError from '#shared/utils/AppError.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { validateBody } from '#shared/middlewares/validate.js';
import { authLimiter } from '#shared/middlewares/rateLimiter.js';
import { authenticate, requirePasswordChanged } from '#shared/middlewares/authMiddleware.js';
import { setSessionCookie, signSession } from '#config/session.js';
import { accountProfileSchema, changePasswordSchema } from '@rebono/shared';
import { hashPassword, toSessionPayload } from '#domains/auth/auth.service.js';
import { findSessionUserById, findUserWithHash, setPassword, updateUserName } from '#domains/users/users.repository.js';

const router = Router();

router.use(authenticate);

router.patch('/profile', requirePasswordChanged, validateBody(accountProfileSchema), asyncHandler(async (req, res) => {
    await updateUserName(req.user.id, req.body.name);
    ApiResponse.success(res, 200, 'Cambios guardados', toSessionPayload(await findSessionUserById(req.user.id)));
}));

// Única ruta disponible con contraseña temporal. Limitada como el login: pide la contraseña actual.
router.post('/password', authLimiter, validateBody(changePasswordSchema), asyncHandler(async (req, res) => {
    const user = await findUserWithHash(req.user.id);
    const ok = user?.password_hash && (await bcrypt.compare(req.body.currentPassword, user.password_hash));
    if (!ok) {
        const err = new AppError('Revisa los datos del formulario', 400, 'VALIDATION_ERROR');
        err.data = { fields: { currentPassword: 'La contraseña actual no es correcta' } };
        throw err;
    }

    const version = await setPassword(req.user.id, await hashPassword(req.body.newPassword), { mustChangePassword: false });

    // Las demás sesiones se cierran; esta sigue abierta con una cookie nueva.
    setSessionCookie(res, signSession(req.user.id, version));
    ApiResponse.success(res, 200, 'Contraseña actualizada', toSessionPayload(await findSessionUserById(req.user.id)));
}));

export default router;
