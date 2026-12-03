// Sesión de usuarios del panel (FID-11): JWT HS256 en una cookie httpOnly.
// El JWT solo lleva el id del usuario; los datos se releen de la base en cada
// petición (ver authMiddleware), así desactivar una cuenta tiene efecto inmediato.
import jwt from 'jsonwebtoken';

export const SESSION_COOKIE = 'rebono_session';
const SESSION_DAYS = 7;
const SESSION_MAX_AGE_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;
const JWT_SECRET_MIN_LENGTH = 32;

/**
 * Falla al arrancar si JWT_SECRET falta o es corto: sin secreto fuerte
 * cualquiera podría fabricar sesiones.
 */
export function assertSessionConfig() {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < JWT_SECRET_MIN_LENGTH) {
        throw new Error(
            `JWT_SECRET falta o tiene menos de ${JWT_SECRET_MIN_LENGTH} caracteres.\n` +
            '   Genera uno con:  openssl rand -base64 48\n' +
            '   y ponlo en apps/backend/.env'
        );
    }
}

/** El token lleva el id y la versión de sesión del usuario (FID-13). */
export function signSession(userId, version = 1) {
    return jwt.sign({ sub: userId, ver: version }, process.env.JWT_SECRET, {
        algorithm: 'HS256',
        expiresIn: `${SESSION_DAYS}d`,
    });
}

/** Devuelve { userId, version } o null si el token es inválido o venció. */
export function verifySession(token) {
    try {
        const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
        if (typeof payload.sub !== 'string') return null;
        return { userId: payload.sub, version: Number.isInteger(payload.ver) ? payload.ver : 1 };
    } catch {
        return null;
    }
}

const cookieOptions = () => ({
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
});

export function setSessionCookie(res, token) {
    res.cookie(SESSION_COOKIE, token, { ...cookieOptions(), maxAge: SESSION_MAX_AGE_MS });
}

export function clearSessionCookie(res) {
    res.clearCookie(SESSION_COOKIE, cookieOptions());
}
