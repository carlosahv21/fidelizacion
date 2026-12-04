// FID-24: desde dónde se hizo cada movimiento (Escáner con QR, código o búsqueda;
// Clientes; Sistema). Los movimientos anteriores quedan en NULL ("—").

export async function up(knex) {
    await knex.schema.alterTable('card_transactions', (table) => {
        table.string('origin', 20).nullable();
    });
    await knex.raw(`
        ALTER TABLE card_transactions
            ADD CONSTRAINT card_transactions_origin_check CHECK (
                origin IS NULL OR origin IN ('escaner_qr', 'escaner_codigo', 'escaner_busqueda', 'clientes', 'sistema')
            )
    `);
    // Página Movimientos: todo el comercio por fecha.
    await knex.raw('CREATE INDEX card_transactions_merchant_created_idx ON card_transactions (merchant_id, created_at)');
}

export async function down(knex) {
    await knex.raw('DROP INDEX IF EXISTS card_transactions_merchant_created_idx');
    await knex.raw('ALTER TABLE card_transactions DROP CONSTRAINT IF EXISTS card_transactions_origin_check');
    await knex.schema.alterTable('card_transactions', (table) => {
        table.dropColumn('origin');
    });
}
