// Autenticación por la cookie de sesión (FID-11). Reemplaza al header temporal
// X-Merchant-Id de FID-10.
//
//   authenticate      → exige sesión válida; fija req.user y req.merchantId
//   requireMerchant   → además exige un usuario de comercio (el superadmin no)
//   requireRole(...)  → restringe por rol
//   requirePasswordChanged → bloquea si la contraseña es temporal (FID-13)
import AppError from '#shared/utils/AppError.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { SESSION_COOKIE, verifySession, clearSessionCookie } from '#config/session.js';
import { findSessionUserById } from '#domains/users/users.repository.js';
import { assertCanSignIn } from '#domains/auth/auth.service.js';
import { ROLES } from '@rebono/shared';

const unauthorized = () => new AppError('Inicia sesión para continuar', 401, 'AUTH_REQUIRED');

export const authenticate = asyncHandler(async (req, res, next) => {
    const token = req.cookies?.[SESSION_COOKIE];
    if (!token) throw unauthorized();

    const claims = verifySession(token);
    const row = claims ? await findSessionUserById(claims.userId) : null;
    // session_version distinta: la sesión se cerró (desactivado o contraseña cambiada).
    if (!row || row.session_version !== claims.version) {
        clearSessionCookie(res);
        throw unauthorized();
    }

    try {
        assertCanSignIn(row);
    } catch (err) {
        clearSessionCookie(res);
        throw err;
    }

    req.session = row;
    req.user = { id: row.id, role: row.role, name: row.name, email: row.email, phone: row.phone ?? null };
    req.merchantId = row.merchant_id; // null para el superadmin
    next();
});

/** Con contraseña temporal solo se puede cambiar la contraseña (FID-13). */
export const requirePasswordChanged = (req, res, next) => {
    if (req.session?.must_change_password) {
        return next(new AppError('Debes cambiar tu contraseña temporal para continuar', 403, 'PASSWORD_CHANGE_REQUIRED'));
    }
    return next();
};

export const requireMerchant = (req, res, next) => {
    if (!req.merchantId || req.user?.role === ROLES.SUPERADMIN) {
        return next(new AppError('Esta sección es solo para comercios', 403, 'MERCHANT_REQUIRED'));
    }
    return next();
};

export const requireRole = (...roles) => (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
        return next(new AppError('No tienes permiso para esta acción', 403, 'FORBIDDEN'));
    }
    return next();
};
