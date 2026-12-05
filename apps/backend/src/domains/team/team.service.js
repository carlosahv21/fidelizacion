import { randomInt } from 'crypto';
import knex from '#config/knex.js';
import AppError from '#shared/utils/AppError.js';
import { ROLES } from '@rebono/shared';
import { EMAIL_TAKEN, hashPassword } from '#domains/auth/auth.service.js';
import { createUserWithFlags, emailExists, setPassword } from '#domains/users/users.repository.js';
import { findMember, listMembers, lockOwners, updateMember } from './team.repository.js';

// Sin 0/O, 1/l/I: se dicta o se copia por WhatsApp sin confusiones.
const TEMP_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const TEMP_LENGTH = 12;

export function generateTemporaryPassword() {
    let out = '';
    for (let i = 0; i < TEMP_LENGTH; i += 1) out += TEMP_ALPHABET[randomInt(TEMP_ALPHABET.length)];
    return out;
}

const NOT_FOUND = () => new AppError('Miembro del equipo no encontrado', 404, 'NOT_FOUND');

const toMember = (row, currentUserId) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    phone: row.phone,
    isActive: row.is_active,
    mustChangePassword: row.must_change_password,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    isYou: row.id === currentUserId,
});

export async function getTeam(merchantId, currentUserId) {
    const rows = await listMembers(merchantId);
    return rows.map((r) => toMember(r, currentUserId));
}

/** Crea el miembro con una contraseña temporal que se devuelve UNA sola vez. */
export async function addMember(merchantId, currentUserId, { name, email, role, phone }) {
    if (await emailExists(email)) throw EMAIL_TAKEN();

    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(temporaryPassword);

    let memberId;
    try {
        memberId = await knex.transaction((trx) =>
            createUserWithFlags(trx, { merchantId, role, name, email, passwordHash, mustChangePassword: true, phone })
        );
    } catch (err) {
        if (err.code === '23505' && err.constraint === 'users_email_lower_unique') throw EMAIL_TAKEN();
        throw err;
    }

    const member = await findMember(merchantId, memberId);
    return { member: toMember(member, currentUserId), temporaryPassword };
}

/**
 * Cambia rol o estado. Reglas: nadie cambia su propio rol ni se desactiva, y
 * el comercio siempre conserva al menos un dueño activo.
 */
export async function changeMember(merchantId, currentUserId, memberId, changes) {
    await knex.transaction(async (trx) => {
        const owners = await lockOwners(merchantId, trx);
        const member = await findMember(merchantId, memberId, trx);
        if (!member) throw NOT_FOUND();

        const roleChanges = changes.role !== undefined && changes.role !== member.role;
        const deactivates = changes.isActive === false && member.is_active;

        if (member.id === currentUserId && (roleChanges || deactivates)) {
            throw new AppError('No puedes cambiar tu propio rol ni desactivarte', 409, 'SELF_CHANGE_NOT_ALLOWED');
        }

        // ¿Cuántos dueños activos quedan después del cambio?
        const finalRole = changes.role ?? member.role;
        const finalActive = changes.isActive ?? member.is_active;
        const otherActiveOwners = owners.filter((o) => o.is_active && o.id !== member.id).length;
        const remaining = otherActiveOwners + (finalRole === ROLES.OWNER && finalActive ? 1 : 0);
        if (remaining < 1) {
            throw new AppError('El comercio debe tener al menos un dueño activo', 409, 'LAST_OWNER');
        }

        await updateMember(merchantId, memberId, changes, trx);
    });

    const updated = await findMember(merchantId, memberId);
    return toMember(updated, currentUserId);
}

/** Nueva contraseña temporal: anula la anterior y cierra sus sesiones abiertas. */
export async function resetMemberPassword(merchantId, currentUserId, memberId) {
    const member = await findMember(merchantId, memberId);
    if (!member) throw NOT_FOUND();
    if (member.id === currentUserId) {
        throw new AppError('Para cambiar tu propia contraseña usa "Mi cuenta"', 409, 'SELF_RESET_NOT_ALLOWED');
    }

    const temporaryPassword = generateTemporaryPassword();
    await setPassword(member.id, await hashPassword(temporaryPassword), { mustChangePassword: true });

    const updated = await findMember(merchantId, memberId);
    return { member: toMember(updated, currentUserId), temporaryPassword };
}
