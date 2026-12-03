import knex from '#config/knex.js';
import { scoped } from '#shared/db/scoped.js';

/** Programas del comercio que ya tienen plantilla en Google Wallet (FID-12). */
export function listProgramsWithGoogleClass(merchantId) {
    return scoped('loyalty_programs', merchantId)
        .whereNotNull('google_wallet_class_id')
        .select('id', 'name', 'logo_url', 'background_color', 'google_wallet_class_id');
}

export function setProgramGoogleClassId(merchantId, programId, classId) {
    return scoped('loyalty_programs', merchantId)
        .where({ id: programId })
        .update({ google_wallet_class_id: classId, updated_at: knex.fn.now() });
}
