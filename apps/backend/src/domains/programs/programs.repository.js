import knex from '#config/knex.js';
import { scoped } from '#shared/db/scoped.js';

const PROGRAM_COLUMNS = [
    'id',
    'name',
    'stamps_required',
    'reward_description',
    'template',
    'background_color',
    'stamp_icon',
    'design_version',
    'stamp_mode',
    'max_stamps_per_day',
    'reward_expiry_days',
    'conditions',
    'inactive_days',
    'reactivation_enabled',
    'reactivation_message',
    'reactivation_message_empty',
    'logo_url',
    'is_active',
    'google_wallet_class_id',
];

/** Programas del comercio que ya tienen plantilla en Google Wallet (FID-12). */
export function listProgramsWithGoogleClass(merchantId) {
    return scoped('loyalty_programs', merchantId)
        .whereNotNull('google_wallet_class_id')
        .select(PROGRAM_COLUMNS);
}

export function setProgramGoogleClassId(merchantId, programId, classId) {
    return scoped('loyalty_programs', merchantId)
        .where({ id: programId })
        .update({ google_wallet_class_id: classId, updated_at: knex.fn.now() });
}

// ── Editor de programas (FID-14) ──────────────────────────────────────

export function findActiveProgram(merchantId) {
    return scoped('loyalty_programs', merchantId).where({ is_active: true }).first(PROGRAM_COLUMNS);
}

export function findProgram(merchantId, programId, trx = knex) {
    return scoped('loyalty_programs', merchantId, trx).where({ id: programId }).first(PROGRAM_COLUMNS);
}

const toRow = (data) => ({
    name: data.name,
    stamps_required: data.stampsRequired,
    reward_description: data.rewardDescription,
    template: data.template,
    background_color: data.backgroundColor,
    stamp_icon: data.stampIcon,
    stamp_mode: data.stampMode,
    max_stamps_per_day: data.maxStampsPerDay,
    reward_expiry_days: data.rewardExpiryDays,
    conditions: data.conditions,
    inactive_days: data.inactiveDays,
    reactivation_enabled: data.reactivationEnabled,
    reactivation_message: data.reactivationMessage,
    reactivation_message_empty: data.reactivationMessageEmpty,
});

export async function insertProgram(merchantId, data) {
    const [row] = await knex('loyalty_programs')
        .insert({ merchant_id: merchantId, ...toRow(data), is_active: true })
        .returning('id');
    return row.id;
}

export function updateProgram(merchantId, programId, data, { bumpDesign }, trx = knex) {
    return scoped('loyalty_programs', merchantId, trx)
        .where({ id: programId })
        .update({
            ...toRow(data),
            ...(bumpDesign ? { design_version: trx.raw('design_version + 1') } : {}),
            updated_at: trx.fn.now(),
        });
}

/** Mayor cantidad de sellos que tiene hoy algún cliente del programa. */
export async function maxStampsInProgram(merchantId, programId, trx = knex) {
    const row = await scoped('cards', merchantId, trx).where({ program_id: programId }).max('current_stamps as max').first();
    return Number(row?.max ?? 0);
}

/** Clientes con el premio ganado y sin reclamar (FID-15). */
export async function countPendingRewards(merchantId, programId, trx = knex) {
    const row = await scoped('cards', merchantId, trx)
        .where({ program_id: programId })
        .whereNotNull('completed_at')
        .count('* as total')
        .first();
    return Number(row?.total ?? 0);
}

/**
 * Tras bajar la meta, las tarjetas que ya la alcanzan quedan completas: empieza
 * el plazo del premio. Devuelve sus ids para notificar a esos clientes.
 */
export async function completeCardsReachingGoal(merchantId, programId, trx = knex) {
    const program = await findProgram(merchantId, programId, trx);
    const rows = await scoped('cards', merchantId, trx)
        .where({ program_id: programId })
        .whereNull('completed_at')
        .where('current_stamps', '>=', program.stamps_required)
        .update({
            completed_at: trx.fn.now(),
            reward_expires_at: program.reward_expiry_days
                ? trx.raw('now() + make_interval(days => ?)', [program.reward_expiry_days])
                : null,
            updated_at: trx.fn.now(),
        })
        .returning('id');
    return rows.map((r) => r.id);
}

/** Tarjetas del programa ya emitidas en Google Wallet. */
export function listProgramWalletCards(merchantId, programId) {
    return scoped('cards', merchantId)
        .where({ program_id: programId })
        .whereNotNull('google_wallet_object_id')
        .select('id', 'current_stamps', 'reward_expires_at', 'google_wallet_object_id');
}

/** Para el banner público: solo datos de diseño, nada personal ni del comercio. */
export function findProgramDesignById(programId) {
    return knex('loyalty_programs')
        .where({ id: programId })
        .first('id', 'stamps_required', 'template', 'background_color', 'stamp_icon', 'design_version');
}
