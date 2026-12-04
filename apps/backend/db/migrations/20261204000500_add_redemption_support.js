// FID-23: canje del premio.
//
// card_transactions.metadata (jsonb): el canje guarda cómo estaba la tarjeta antes
// (completed_at, reward_expires_at, cycle) para poder deshacerlo exactamente.
//
// La reversión ("deshacer") ahora puede ser un ajuste positivo (devuelve los sellos
// de un canje) o negativo (quita los de un sello). El signo lo valida el servicio;
// el índice único sigue impidiendo revertir dos veces el mismo movimiento.

export async function up(knex) {
    await knex.schema.alterTable('card_transactions', (table) => {
        table.jsonb('metadata').nullable();
    });
    await knex.raw('ALTER TABLE card_transactions DROP CONSTRAINT card_transactions_reversal_check');
    await knex.raw(`
        ALTER TABLE card_transactions
            ADD CONSTRAINT card_transactions_reversal_check CHECK (
                reverses_transaction_id IS NULL OR type = 'adjustment'
            )
    `);
}

export async function down(knex) {
    await knex.raw('ALTER TABLE card_transactions DROP CONSTRAINT card_transactions_reversal_check');
    // Falla a propósito si ya hay canjes deshechos (ajustes positivos vinculados).
    await knex.raw(`
        ALTER TABLE card_transactions
            ADD CONSTRAINT card_transactions_reversal_check CHECK (
                reverses_transaction_id IS NULL OR (type = 'adjustment' AND quantity < 0)
            )
    `);
    await knex.schema.alterTable('card_transactions', (table) => {
        table.dropColumn('metadata');
    });
}
