// Clientes del comercio (FID-19, FID-28). Ver la migración customer_management
// para la papelera: deleted_at = en la papelera; anonymized_at = borrado definitivo.
import knex from '#config/knex.js';
import { scoped } from '#shared/db/scoped.js';
import { ANONYMIZED_CUSTOMER_NAME, APP_TIMEZONE, CARD_STATUS } from '@rebono/shared';

// ── Clientes con su tarjeta del programa activo ────────────────────────

/** Tarjetas del programa ACTIVO del comercio (subconsulta para unir a clientes). */
function activeProgramCards(merchantId, trx = knex) {
    return scoped('cards as ac', merchantId, trx)
        .join('loyalty_programs as ap', function joinProgram() {
            this.on('ap.id', 'ac.program_id').andOn('ap.merchant_id', 'ac.merchant_id');
        })
        .where('ap.is_active', true)
        .select(
            'ac.customer_id',
            'ac.id as card_id',
            'ac.current_stamps',
            'ac.status as card_status',
            'ac.reward_expires_at',
            'ac.last_stamp_at',
            'ac.rewards_redeemed',
            'ac.google_wallet_object_id',
            'ap.stamps_required',
            'ac.cycle',
            'ac.wallet_sync_status',
            'ac.wallet_synced_at',
            'ac.wallet_sync_error',
            // FID-29: para saber si está inactivo y cuándo se le recordó.
            'ac.created_at as card_created_at',
            'ap.inactive_days',
            trx.raw(`(SELECT max(rm.created_at) FROM reactivation_messages rm WHERE rm.card_id = ac.id AND rm.status = 'sent') AS last_reminder_at`),
            // FID-26: ya se pasaron los sellos de su tarjeta de cartón (y no se deshizo).
            trx.raw(`EXISTS (
                SELECT 1 FROM card_transactions m
                 WHERE m.card_id = ac.id AND m.type = 'migration'
                   AND NOT EXISTS (SELECT 1 FROM card_transactions r WHERE r.reverses_transaction_id = m.id)
            ) AS has_migration`)
        );
}

/** Clientes (de la lista, no de la papelera) con su tarjeta; null si no tienen en el programa activo. */
function customersWithCard(merchantId, trx = knex) {
    return scoped('customers as cu', merchantId, trx)
        .whereNull('cu.deleted_at')
        .leftJoin(activeProgramCards(merchantId, trx).as('c'), 'c.customer_id', 'cu.id')
        .select(
            'cu.id',
            'cu.name',
            'cu.phone',
            'cu.birth_date',
            'cu.source',
            'cu.created_at',
            'c.card_id',
            'c.current_stamps',
            'c.card_status',
            'c.reward_expires_at',
            'c.last_stamp_at',
            'c.rewards_redeemed',
            'c.google_wallet_object_id',
            'c.stamps_required',
            'c.cycle',
            'c.has_migration',
            'c.wallet_sync_status',
            'c.wallet_synced_at',
            'c.wallet_sync_error',
            'c.last_reminder_at',
            'cu.no_reminders',
            trx.raw(`(${INACTIVE_SQL}) AS is_inactive`)
        );
}

export function findCustomerWithCard(merchantId, id, trx = knex) {
    return customersWithCard(merchantId, trx).where('cu.id', id).first();
}

// Búsqueda sin tildes ni mayúsculas (no requiere la extensión unaccent).
const ACCENTS_FROM = 'áéíóúüñÁÉÍÓÚÜÑ';
const ACCENTS_TO = 'aeiouunAEIOUUN';
const plain = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Filtro por nombre (sin tildes) o por dígitos del celular (desde 3 dígitos). */
function applySearch(query, q) {
    const term = plain(q || '');
    if (!term) return query;
    const digits = term.replace(/\D/g, '');
    return query.where(function search() {
        this.whereRaw('lower(translate(cu.name, ?, ?)) LIKE ?', [ACCENTS_FROM, ACCENTS_TO, `%${term.replace(/[%_\\]/g, '')}%`]);
        if (digits.length >= 3) this.orWhere('cu.phone', 'like', `%${digits}%`);
    });
}

/** Filtros rápidos (FID-28). */
/**
 * Inactivo (FID-29): tarjeta activa, sin premio listo y N días (del programa)
 * sin sello; si nunca recibió uno, N días desde que se creó la tarjeta.
 */
const INACTIVE_SQL = `c.card_status = 'active' AND c.current_stamps < c.stamps_required
    AND coalesce(c.last_stamp_at, c.card_created_at) <= now() - make_interval(days => c.inactive_days)`;

function applyFilter(query, filter) {
    if (filter === 'inactive') return query.whereRaw(INACTIVE_SQL);
    if (filter === 'ready') return query.whereRaw('c.current_stamps >= c.stamps_required');
    if (filter === 'new_month') {
        return query.where(
            'cu.created_at',
            '>=',
            knex.raw("date_trunc('month', now() AT TIME ZONE ?) AT TIME ZONE ?", [APP_TIMEZONE, APP_TIMEZONE])
        );
    }
    return query;
}

// Lista blanca de orden: clave del API → expresión SQL.
const SORT_COLUMNS = {
    name: 'lower(cu.name)',
    stamps: 'c.current_stamps',
    last_stamp: 'c.last_stamp_at',
    created_at: 'cu.created_at',
};

/**
 * Página de clientes para el panel.
 * @param {{ q?: string, filter: string, sort: string, dir: 'asc'|'desc', page: number, pageSize: number }} params
 * @returns {Promise<{ rows: object[], total: number }>}
 */
export async function listCustomersPage(merchantId, { q, filter, sort, dir, page, pageSize }) {
    const column = SORT_COLUMNS[sort] ?? SORT_COLUMNS.created_at;
    const direction = dir === 'asc' ? 'ASC' : 'DESC';

    const rows = await applyFilter(applySearch(customersWithCard(merchantId), q), filter)
        .orderByRaw(`${column} ${direction} NULLS LAST`)
        .orderBy('cu.id')
        .limit(pageSize)
        .offset((page - 1) * pageSize);

    const countQuery = applyFilter(
        applySearch(
            scoped('customers as cu', merchantId)
                .whereNull('cu.deleted_at')
                .leftJoin(activeProgramCards(merchantId).as('c'), 'c.customer_id', 'cu.id'),
            q
        ),
        filter
    );
    const countRow = await countQuery.count('* as total').first();
    return { rows, total: Number(countRow?.total ?? 0) };
}

// ── Crear y editar (FID-28) ───────────────────────────────────────────

/** Cualquier cliente con ese celular, esté en la lista o en la papelera. */
export function findCustomerByPhone(merchantId, phone, trx = knex) {
    return scoped('customers', merchantId, trx).where({ phone }).first('id', 'deleted_at');
}

export async function insertPanelCustomer(merchantId, data, userId, trx) {
    const [row] = await trx('customers')
        .insert({
            merchant_id: merchantId,
            name: data.name,
            phone: data.phone,
            birth_date: data.birthDate,
            source: 'panel',
            consent_accepted_at: trx.fn.now(),
            consent_version: data.consentVersion,
            consent_registered_by: userId,
        })
        .returning('id');
    return row.id;
}

export async function insertCard(merchantId, customerId, programId, trx) {
    const [row] = await trx('cards')
        .insert({ merchant_id: merchantId, customer_id: customerId, program_id: programId })
        .returning('id');
    return row.id;
}

/** Edita un cliente de la lista. Devuelve cuántas filas cambió (0 = no existe o está en la papelera). */
export function updateCustomer(merchantId, id, data, trx = knex) {
    return scoped('customers', merchantId, trx)
        .where({ id })
        .whereNull('deleted_at')
        .update({ name: data.name, phone: data.phone, birth_date: data.birthDate, updated_at: trx.fn.now() });
}

// ── Papelera (FID-28) ─────────────────────────────────────────────────

/** Tarjetas del cliente que tienen pase en Google Wallet (para activarlo o desactivarlo). */
export function listCustomerWalletCards(merchantId, customerId, trx = knex) {
    return scoped('cards', merchantId, trx)
        .where({ customer_id: customerId })
        .whereNotNull('google_wallet_object_id')
        .select('id', 'google_wallet_object_id');
}

/** Mueve el cliente a la papelera y bloquea sus tarjetas. false si no estaba en la lista. */
export function moveCustomerToTrash(merchantId, id, userId) {
    return knex.transaction(async (trx) => {
        const updated = await scoped('customers', merchantId, trx)
            .where({ id })
            .whereNull('deleted_at')
            .update({ deleted_at: trx.fn.now(), deleted_by: userId, updated_at: trx.fn.now() });
        if (!updated) return false;

        await scoped('cards', merchantId, trx)
            .where({ customer_id: id })
            .update({ status: CARD_STATUS.BLOCKED, updated_at: trx.fn.now() });
        return true;
    });
}

/** Saca al cliente de la papelera y reactiva sus tarjetas. false si no estaba en la papelera. */
export function restoreCustomer(merchantId, id) {
    return knex.transaction(async (trx) => {
        const updated = await scoped('customers', merchantId, trx)
            .where({ id })
            .whereNotNull('deleted_at')
            .whereNull('anonymized_at')
            .update({ deleted_at: null, deleted_by: null, updated_at: trx.fn.now() });
        if (!updated) return false;

        await scoped('cards', merchantId, trx)
            .where({ customer_id: id })
            .update({ status: CARD_STATUS.ACTIVE, updated_at: trx.fn.now() });
        return true;
    });
}

/**
 * Borrado definitivo: quita los datos personales y deja el registro anónimo
 * (sus sellos siguen en el historial). Se conserva la constancia de autorización.
 * Solo aplica a clientes que están en la papelera. false si no correspondía.
 */
export async function anonymizeCustomer(merchantId, id, trx = knex) {
    const updated = await scoped('customers', merchantId, trx)
        .where({ id })
        .whereNotNull('deleted_at')
        .whereNull('anonymized_at')
        .update({
            name: ANONYMIZED_CUSTOMER_NAME,
            phone: null,
            birth_date: null,
            anonymized_at: trx.fn.now(),
            updated_at: trx.fn.now(),
        });
    return updated > 0;
}

/** Base de la papelera: clientes eliminados sin anonimizar, con su tarjeta del programa activo. */
function trashQuery(merchantId) {
    return scoped('customers as cu', merchantId)
        .whereNotNull('cu.deleted_at')
        .whereNull('cu.anonymized_at')
        .leftJoin(activeProgramCards(merchantId).as('c'), 'c.customer_id', 'cu.id');
}

const TRASH_SORT_COLUMNS = {
    name: 'lower(cu.name)',
    stamps: 'c.current_stamps',
    deleted_at: 'cu.deleted_at',
};

/** Página de la papelera (misma búsqueda que la lista de clientes). */
export async function listTrashPage(merchantId, { q, sort, dir, page, pageSize }) {
    const column = TRASH_SORT_COLUMNS[sort] ?? TRASH_SORT_COLUMNS.deleted_at;
    const direction = dir === 'asc' ? 'ASC' : 'DESC';

    const rows = await applySearch(trashQuery(merchantId), q)
        .leftJoin('users as u', function joinUser() {
            this.on('u.id', 'cu.deleted_by').andOn('u.merchant_id', 'cu.merchant_id');
        })
        .orderByRaw(`${column} ${direction} NULLS LAST`)
        .orderBy('cu.id')
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .select(
            'cu.id',
            'cu.name',
            'cu.phone',
            'cu.source',
            'cu.created_at',
            'cu.deleted_at',
            'u.name as deleted_by_name',
            'c.current_stamps',
            'c.stamps_required'
        );

    const countRow = await applySearch(trashQuery(merchantId), q).count('* as total').first();
    return { rows, total: Number(countRow?.total ?? 0) };
}

/**
 * Proceso horario: clientes de CUALQUIER comercio que llevan `days` días en la
 * papelera. Solo devuelve ids; el borrado se hace con anonymizeCustomer.
 */
export function listTrashToPurgeAllMerchants(days, limit = 500) {
    return knex('customers')
        .whereNotNull('deleted_at')
        .whereNull('anonymized_at')
        .where('deleted_at', '<=', knex.raw('now() - make_interval(days => ?)', [days]))
        .limit(limit)
        .select('id', 'merchant_id');
}

/** FID-30: activar o apagar los recordatorios de reactivación del cliente. */
export async function setCustomerReminders(merchantId, customerId, enabled) {
    const count = await scoped('customers', merchantId)
        .where({ id: customerId })
        .whereNull('deleted_at')
        .update({ no_reminders: !enabled, updated_at: knex.fn.now() });
    return count > 0;
}
