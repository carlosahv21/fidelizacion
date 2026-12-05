// FID-25: la revisión de una alerta guarda qué se decidió ("Está bien" o "Hay un
// problema"), una nota, los sellos que se quitaron y una copia de la alerta para
// el historial de "Revisadas" (las alertas se calculan y pueden dejar de existir).

export async function up(knex) {
    await knex.schema.alterTable('fraud_alert_reviews', (table) => {
        table.string('outcome', 10).notNullable().defaultTo('ok');
        table.string('note', 300).nullable();
        table.integer('stamps_removed').notNullable().defaultTo(0);
        table.string('alert_kind', 30).nullable();
        table.string('alert_title', 120).nullable();
        table.string('alert_detail', 400).nullable();
        table.timestamp('alert_at', { useTz: true }).nullable();
    });
    await knex.raw(`ALTER TABLE fraud_alert_reviews ADD CONSTRAINT fraud_alert_reviews_outcome_check CHECK (outcome IN ('ok', 'problem'))`);
    await knex.raw('CREATE INDEX fraud_alert_reviews_merchant_reviewed_idx ON fraud_alert_reviews (merchant_id, reviewed_at DESC)');
}

export async function down(knex) {
    await knex.raw('DROP INDEX IF EXISTS fraud_alert_reviews_merchant_reviewed_idx');
    await knex.raw('ALTER TABLE fraud_alert_reviews DROP CONSTRAINT IF EXISTS fraud_alert_reviews_outcome_check');
    await knex.schema.alterTable('fraud_alert_reviews', (table) => {
        for (const column of ['outcome', 'note', 'stamps_removed', 'alert_kind', 'alert_title', 'alert_detail', 'alert_at']) table.dropColumn(column);
    });
}
