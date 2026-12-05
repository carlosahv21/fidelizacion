// Miembros del equipo de un comercio (FID-13). users se filtra con scoped():
// un dueño solo ve y toca usuarios de su propio comercio.
import knex from '#config/knex.js';
import { scoped } from '#shared/db/scoped.js';
import { ROLES } from '@rebono/shared';

const MEMBER_COLUMNS = ['id', 'name', 'email', 'role', 'phone', 'is_active', 'must_change_password', 'last_login_at', 'created_at'];

export function listMembers(merchantId) {
    return scoped('users', merchantId)
        .select(MEMBER_COLUMNS)
        .orderByRaw("CASE WHEN role = 'owner' THEN 0 ELSE 1 END")
        .orderBy('created_at', 'asc');
}

export function findMember(merchantId, memberId, trx = knex) {
    return scoped('users', merchantId, trx).where({ id: memberId }).first(MEMBER_COLUMNS);
}

/**
 * Bloquea las filas de los dueños del comercio y cuenta los activos. Se usa
 * dentro de la transacción del cambio, para que dos cambios simultáneos no
 * dejen el comercio sin dueño.
 */
export async function lockOwners(merchantId, trx) {
    return scoped('users', merchantId, trx).where({ role: ROLES.OWNER }).forUpdate().select('id', 'is_active');
}

export async function updateMember(merchantId, memberId, changes, trx) {
    const patch = { updated_at: trx.fn.now() };
    if (changes.role !== undefined) patch.role = changes.role;
    if (changes.phone !== undefined) patch.phone = changes.phone;
    if (changes.isActive !== undefined) {
        patch.is_active = changes.isActive;
        // Desactivar cierra todas sus sesiones abiertas.
        if (changes.isActive === false) patch.session_version = trx.raw('session_version + 1');
    }
    await scoped('users', merchantId, trx).where({ id: memberId }).update(patch);
}
