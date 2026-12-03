import knex from '#config/knex.js';
import { scoped } from '#shared/db/scoped.js';

export function setProgramGoogleClassId(merchantId, programId, classId) {
    return scoped('loyalty_programs', merchantId)
        .where({ id: programId })
        .update({ google_wallet_class_id: classId, updated_at: knex.fn.now() });
}
