// FID-25: prevención de fraude.
//   - card_transactions.idempotency_key: un doble toque o un reintento no da dos sellos.
//   - card_transactions.flag: 'self_stamp' cuando el dueño sella o canjea su propia tarjeta.
//   - users.phone: celular del miembro del equipo, para detectar autosellos.
//   - users.failed_login_count / locked_until: bloqueo de 15 minutos tras 10 intentos fallidos.
//   - fraud_alert_reviews: alertas de "Actividad para revisar" que el dueño ya revisó.

export async function up(knex) {
    await knex.schema.alterTable('card_transactions', (table) => {
        table.uuid('idempotency_key').nullable();
        table.string('flag', 20).nullable();
    });
    await knex.raw(`
        ALTER TABLE card_transactions
            ADD CONSTRAINT card_transactions_flag_check CHECK (flag IS NULL OR flag IN ('self_stamp'))
    `);
    await knex.raw(`
        CREATE UNIQUE INDEX card_transactions_idempotency_unique
            ON card_transactions (merchant_id, idempotency_key)
            WHERE idempotency_key IS NOT NULL
    `);

    await knex.schema.alterTable('users', (table) => {
        table.string('phone', 10).nullable();
        table.integer('failed_login_count').notNullable().defaultTo(0);
        table.timestamp('locked_until', { useTz: true }).nullable();
    });
    await knex.raw(`ALTER TABLE users ADD CONSTRAINT users_phone_format CHECK (phone IS NULL OR phone ~ '^3[0-9]{9}$')`);

    await knex.schema.createTable('fraud_alert_reviews', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.uuid('merchant_id').notNullable().references('id').inTable('merchants').onDelete('CASCADE');
        table.string('alert_key', 200).notNullable();
        table.uuid('reviewed_by').nullable().references('id').inTable('users').onDelete('SET NULL');
        table.timestamp('reviewed_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
        table.unique(['merchant_id', 'alert_key']);
    });
}

export async function down(knex) {
    await knex.schema.dropTableIfExists('fraud_alert_reviews');
    await knex.raw('ALTER TABLE users DROP CONSTRAINT IF EXISTS users_phone_format');
    await knex.schema.alterTable('users', (table) => {
        table.dropColumn('phone');
        table.dropColumn('failed_login_count');
        table.dropColumn('locked_until');
    });
    await knex.raw('DROP INDEX IF EXISTS card_transactions_idempotency_unique');
    await knex.raw('ALTER TABLE card_transactions DROP CONSTRAINT IF EXISTS card_transactions_flag_check');
    await knex.schema.alterTable('card_transactions', (table) => {
        table.dropColumn('idempotency_key');
        table.dropColumn('flag');
    });
}
