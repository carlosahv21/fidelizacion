// FID-22: "Deshacer" un sello. El historial sigue siendo solo de inserción: el
// deshacer es un ajuste negativo que apunta al sello original. El índice único
// impide deshacer dos veces el mismo sello (incluso con dos clics simultáneos).

export async function up(knex) {
    await knex.schema.alterTable('card_transactions', (table) => {
        table.uuid('reverses_transaction_id').nullable()
            .references('id').inTable('card_transactions').onDelete('RESTRICT');
    });
    await knex.raw(`
        CREATE UNIQUE INDEX card_transactions_reverses_once
            ON card_transactions (reverses_transaction_id)
            WHERE reverses_transaction_id IS NOT NULL
    `);
    await knex.raw(`
        ALTER TABLE card_transactions
            ADD CONSTRAINT card_transactions_reversal_check CHECK (
                reverses_transaction_id IS NULL OR (type = 'adjustment' AND quantity < 0)
            )
    `);
}

export async function down(knex) {
    await knex.raw('ALTER TABLE card_transactions DROP CONSTRAINT IF EXISTS card_transactions_reversal_check');
    await knex.raw('DROP INDEX IF EXISTS card_transactions_reverses_once');
    await knex.schema.alterTable('card_transactions', (table) => {
        table.dropColumn('reverses_transaction_id');
    });
}
