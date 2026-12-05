// FID-20: estado de sincronización con Google Wallet y reintentos.
//   cards / loyalty_programs: ok | pending | error, cuándo se actualizó, último
//   error, intentos y cuándo reintentar. Una tarjeta sin pase guardado queda en NULL.
//   wallet_notifications: los avisos que fallaron se reintentan si siguen vigentes.

const SYNC_COLUMNS = (table) => {
    table.string('wallet_sync_status', 10).nullable();
    table.timestamp('wallet_synced_at', { useTz: true }).nullable();
    table.string('wallet_sync_error', 255).nullable();
    table.integer('wallet_sync_attempts').notNullable().defaultTo(0);
    table.timestamp('wallet_next_retry_at', { useTz: true }).nullable();
    table.timestamp('wallet_pending_since', { useTz: true }).nullable();
};

export async function up(knex) {
    await knex.schema.alterTable('cards', SYNC_COLUMNS);
    await knex.schema.alterTable('loyalty_programs', SYNC_COLUMNS);
    for (const t of ['cards', 'loyalty_programs']) {
        await knex.raw(`ALTER TABLE ${t} ADD CONSTRAINT ${t}_wallet_sync_status_check CHECK (wallet_sync_status IS NULL OR wallet_sync_status IN ('ok', 'pending', 'error'))`);
        await knex.raw(`CREATE INDEX ${t}_wallet_retry_idx ON ${t} (wallet_next_retry_at) WHERE wallet_sync_status = 'pending'`);
    }

    await knex.schema.alterTable('wallet_notifications', (table) => {
        table.integer('attempts').notNullable().defaultTo(1);
        table.timestamp('next_retry_at', { useTz: true }).nullable();
    });
    await knex.raw('ALTER TABLE wallet_notifications DROP CONSTRAINT wallet_notifications_status_check');
    await knex.raw(`ALTER TABLE wallet_notifications ADD CONSTRAINT wallet_notifications_status_check CHECK (status IN ('pending', 'sent', 'failed', 'discarded'))`);
    // Los que ya fallaron antes de esto se reintentan una vez (si siguen vigentes).
    await knex('wallet_notifications').where({ status: 'failed' }).update({ next_retry_at: knex.fn.now() });
}

export async function down(knex) {
    await knex('wallet_notifications').where({ status: 'discarded' }).update({ status: 'failed' });
    await knex.raw('ALTER TABLE wallet_notifications DROP CONSTRAINT wallet_notifications_status_check');
    await knex.raw(`ALTER TABLE wallet_notifications ADD CONSTRAINT wallet_notifications_status_check CHECK (status IN ('pending', 'sent', 'failed'))`);
    await knex.schema.alterTable('wallet_notifications', (table) => {
        table.dropColumn('attempts');
        table.dropColumn('next_retry_at');
    });
    for (const t of ['cards', 'loyalty_programs']) {
        await knex.raw(`DROP INDEX IF EXISTS ${t}_wallet_retry_idx`);
        await knex.raw(`ALTER TABLE ${t} DROP CONSTRAINT IF EXISTS ${t}_wallet_sync_status_check`);
        await knex.schema.alterTable(t, (table) => {
            for (const c of ['wallet_sync_status', 'wallet_synced_at', 'wallet_sync_error', 'wallet_sync_attempts', 'wallet_next_retry_at', 'wallet_pending_since']) {
                table.dropColumn(c);
            }
        });
    }
}
