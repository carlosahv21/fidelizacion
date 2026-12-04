// Enlaces públicos de registro (FID-17). Ver la migración create_registration_links.
import knex from '#config/knex.js';
import { scoped } from '#shared/db/scoped.js';

const LINK_COLUMNS = ['id', 'program_id', 'code', 'active', 'created_at', 'revoked_at'];

export function findActiveLink(merchantId, programId, trx = knex) {
    return scoped('registration_links', merchantId, trx)
        .where({ program_id: programId, active: true })
        .first(LINK_COLUMNS);
}

export function codeExists(code, trx = knex) {
    return trx('registration_links').where({ code }).first('id');
}

export async function insertLink(merchantId, programId, code, trx = knex) {
    const [row] = await trx('registration_links')
        .insert({ merchant_id: merchantId, program_id: programId, code })
        .returning(LINK_COLUMNS);
    return row;
}

export function revokeActiveLink(merchantId, programId, trx = knex) {
    return scoped('registration_links', merchantId, trx)
        .where({ program_id: programId, active: true })
        .update({ active: false, revoked_at: trx.fn.now() });
}

/**
 * Búsqueda PÚBLICA por código (la página /r/<code>): sin sesión ni merchantId.
 * Devuelve solo lo que se muestra al cliente: nada de otros clientes ni del equipo.
 */
export function findLinkByCodePublic(code) {
    return knex('registration_links as l')
        .join('loyalty_programs as p', function joinProgram() {
            this.on('p.id', 'l.program_id').andOn('p.merchant_id', 'l.merchant_id');
        })
        .join('merchants as m', 'm.id', 'l.merchant_id')
        .where('l.code', code)
        .first(
            'l.code',
            'l.active',
            'l.merchant_id',
            'l.program_id',
            'm.name as merchant_name',
            'm.status as merchant_status',
            'm.logo_path as merchant_logo_path',
            'm.brand_color as merchant_brand_color',
            'm.phone as merchant_phone',
            'm.city as merchant_city',
            'p.is_active as program_active',
            'p.name as program_name',
            'p.stamps_required',
            'p.reward_description',
            'p.template',
            'p.background_color',
            'p.stamp_icon',
            'p.stamp_mode',
            'p.max_stamps_per_day',
            'p.reward_expiry_days',
            'p.conditions'
        );
}

// ── Registro de clientes desde el QR (FID-18) ─────────────────────────

/** Registros por QR del comercio en la última hora (tope anti abuso). */
export async function countRecentQrSignups(merchantId, trx = knex) {
    const row = await scoped('customers', merchantId, trx)
        .where({ source: 'qr' })
        .where('created_at', '>', trx.raw("now() - interval '1 hour'"))
        .count('* as total')
        .first();
    return Number(row?.total ?? 0);
}

export function findCustomerByPhone(merchantId, phone, trx = knex) {
    return scoped('customers', merchantId, trx).where({ phone }).first('id', 'deleted_at');
}

/** Crea el cliente (con su constancia de autorización) y su tarjeta en el programa. */
export async function insertQrCustomerWithCard(merchantId, programId, data, trx) {
    const [customer] = await trx('customers')
        .insert({
            merchant_id: merchantId,
            name: data.name,
            phone: data.phone,
            birth_date: data.birthDate,
            source: 'qr',
            consent_accepted_at: trx.fn.now(),
            consent_version: data.consentVersion,
        })
        .returning(['id', 'name']);

    const [card] = await trx('cards')
        .insert({ merchant_id: merchantId, customer_id: customer.id, program_id: programId })
        .returning(['id']);

    return { customerId: customer.id, customerName: customer.name, cardId: card.id };
}
