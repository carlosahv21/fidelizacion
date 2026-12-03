import { Router } from 'express';
import ApiResponse from '#shared/utils/apiResponse.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { validateBody } from '#shared/middlewares/validate.js';
import { authLimiter } from '#shared/middlewares/rateLimiter.js';
import { authenticate } from '#shared/middlewares/authMiddleware.js';
import { signSession, setSessionCookie, clearSessionCookie } from '#config/session.js';
import { registerSchema, loginSchema } from '@rebono/shared';
import { registerOwner, login, toSessionPayload } from './auth.service.js';

const router = Router();

const startSession = (res, row) => setSessionCookie(res, signSession(row.id, row.session_version));

router.post('/register', authLimiter, validateBody(registerSchema), asyncHandler(async (req, res) => {
    const row = await registerOwner(req.body);
    startSession(res, row);
    ApiResponse.success(res, 201, 'Cuenta creada', toSessionPayload(row));
}));

router.post('/login', authLimiter, validateBody(loginSchema), asyncHandler(async (req, res) => {
    const row = await login(req.body);
    startSession(res, row);
    ApiResponse.success(res, 200, 'Sesión iniciada', toSessionPayload(row));
}));

router.post('/logout', (req, res) => {
    clearSessionCookie(res);
    ApiResponse.success(res, 200, 'Sesión cerrada', null);
});

router.get('/me', authenticate, (req, res) => {
    ApiResponse.success(res, 200, 'Sesión activa', toSessionPayload(req.session));
});

export default router;
