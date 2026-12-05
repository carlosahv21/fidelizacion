import bcrypt from 'bcryptjs';
import knex from '#config/knex.js';
import AppError from '#shared/utils/AppError.js';
import { MERCHANT_STATUS, NOTIFICATION_KINDS, ROLES, formatTime } from '@rebono/shared';
import { notify } from '#domains/notifications/notifications.service.js';
import { createMerchant } from '#domains/merchants/merchants.repository.js';
import { publicUrl } from '#services/storage/fileStorage.js';
import {
    createUser,
    emailExists,
    findSessionUserById,
    findUserForLogin,
    registerFailedLogin,
    touchLastLogin,
} from '#domains/users/users.repository.js';

export const BCRYPT_ROUNDS = 12;

export const hashPassword = (password) => bcrypt.hash(password, BCRYPT_ROUNDS);
const INVALID_CREDENTIALS = 'Correo o contraseña incorrectos';

// Hash de relleno: si el correo no existe igual se compara una contraseña,
// para que el tiempo de respuesta no delate qué correos están registrados.
const DUMMY_HASH = bcrypt.hashSync('rebono-dummy-password', BCRYPT_ROUNDS);

// FID-25: 10 contraseñas incorrectas seguidas bloquean la cuenta 15 minutos.
const LOGIN_MAX_ATTEMPTS = 10;
const LOGIN_LOCK_MINUTES = 15;
const ACCOUNT_LOCKED = () =>
    new AppError(`Demasiados intentos, intenta en ${LOGIN_LOCK_MINUTES} minutos`, 429, 'ACCOUNT_LOCKED');

/** Lo que el API muestra de la sesión. Nunca incluye password_hash. */
export function toSessionPayload(row) {
    return {
        user: {
            id: row.id,
            name: row.name,
            email: row.email,
            role: row.role,
            phone: row.phone ?? null,
            mustChangePassword: Boolean(row.must_change_password),
        },
        merchant: row.merchant_id
            ? {
                  id: row.merchant_id,
                  name: row.merchant_name,
                  slug: row.merchant_slug,
                  logoUrl: publicUrl(row.merchant_logo_path),
                  brandColor: row.merchant_brand_color,
              }
            : null,
    };
}

/** Lanza 403 si el usuario o su comercio no pueden entrar. */
export function assertCanSignIn(row) {
    if (!row.is_active) {
        throw new AppError('Tu usuario está desactivado', 403, 'USER_INACTIVE');
    }
    if (row.merchant_id && row.merchant_status !== MERCHANT_STATUS.ACTIVE) {
        throw new AppError('El comercio está suspendido', 403, 'MERCHANT_SUSPENDED');
    }
}

export const EMAIL_TAKEN = () => new AppError('Ya existe una cuenta con ese correo', 409, 'EMAIL_TAKEN');

/** Crea comercio + dueño en una transacción. Devuelve la sesión del nuevo dueño. */
export async function registerOwner({ businessName, ownerName, email, password }) {
    if (await emailExists(email)) throw EMAIL_TAKEN();

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    let userId;
    try {
        userId = await knex.transaction(async (trx) => {
            const merchant = await createMerchant(trx, businessName);
            return createUser(trx, {
                merchantId: merchant.id,
                role: ROLES.OWNER,
                name: ownerName,
                email,
                passwordHash,
            });
        });
    } catch (err) {
        // Dos registros simultáneos con el mismo correo: lo frena el índice único.
        if (err.code === '23505' && err.constraint === 'users_email_lower_unique') throw EMAIL_TAKEN();
        throw err;
    }

    return findSessionUserById(userId);
}

/** FID-48: el dueño se entera de que una cuenta de su equipo quedó bloqueada. */
function notifyLocked(user) {
    return notify({
        merchantId: user.merchant_id,
        kind: NOTIFICATION_KINDS.USER_LOCKED,
        dedupeKey: `user-locked:${user.id}:${new Date(user.locked_until).toISOString()}`,
        title: `La cuenta de ${user.name} se bloqueó ${LOGIN_LOCK_MINUTES} minutos`,
        body: `Se escribió mal la contraseña ${LOGIN_MAX_ATTEMPTS} veces seguidas. Podrá volver a entrar a las ${formatTime(user.locked_until)}.`,
        link: '/panel/equipo',
    });
}

/** Verifica correo y contraseña. Devuelve la fila de sesión o lanza 401/403. */
export async function login({ email, password }) {
    const row = await findUserForLogin(email);

    const ok = await bcrypt.compare(password, row?.password_hash || DUMMY_HASH);
    // Bloqueada: ni la contraseña correcta entra hasta que pase el tiempo.
    if (row?.is_locked) throw ACCOUNT_LOCKED();
    if (!row || !row.password_hash || !ok) {
        if (row?.password_hash) {
            const [updated] = await registerFailedLogin(row.id, { maxAttempts: LOGIN_MAX_ATTEMPTS, lockMinutes: LOGIN_LOCK_MINUTES });
            if (updated?.just_locked && updated.merchant_id) await notifyLocked(updated);
        }
        throw new AppError(INVALID_CREDENTIALS, 401, 'INVALID_CREDENTIALS');
    }

    assertCanSignIn(row);
    await touchLastLogin(row.id);
    const { password_hash: _omit, is_locked: _locked, ...sessionRow } = row;
    return sessionRow;
}
