// FID-29 / FID-30: clientes inactivos y recordatorios de reactivación.
//   loyalty_programs: días para considerar inactivo, si se envían recordatorios y
//   sus textos (NULL = el texto por defecto).
//   customers.no_reminders: el cliente pidió no recibir recordatorios.
//   reactivation_messages: cada recordatorio enviado. La "racha" se identifica por
//   la fecha de la última actividad (last_activity_at): si el cliente vuelve, empieza otra.

export async function up(knex) {
    await knex.schema.alterTable('loyalty_programs', (table) => {
        table.integer('inactive_days').notNullable().defaultTo(30);
        table.boolean('reactivation_enabled').notNullable().defaultTo(true);
        table.string('reactivation_message', 300).nullable();
        table.string('reactivation_message_empty', 300).nullable();
    });
    await knex.raw('ALTER TABLE loyalty_programs ADD CONSTRAINT loyalty_programs_inactive_days_check CHECK (inactive_days BETWEEN 7 AND 180)');

    await knex.schema.alterTable('customers', (table) => {
        table.boolean('no_reminders').notNullable().defaultTo(false);
    });

    await knex.schema.createTable('reactivation_messages', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.uuid('merchant_id').notNullable().references('id').inTable('merchants').onDelete('CASCADE');
        table.uuid('card_id').notNullable().references('id').inTable('cards').onDelete('CASCADE');
        table.timestamp('last_activity_at', { useTz: true }).notNullable();
        table.smallint('sequence').notNullable();
        table.string('source', 10).notNullable().defaultTo('auto');
        table.uuid('sent_by').nullable().references('id').inTable('users').onDelete('SET NULL');
        table.string('status', 10).notNullable();
        table.string('error', 255).nullable();
        table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
        table.unique(['card_id', 'last_activity_at', 'sequence']);
        table.index(['merchant_id', 'created_at']);
    });
    await knex.raw(`
        ALTER TABLE reactivation_messages
            ADD CONSTRAINT reactivation_messages_sequence_check CHECK (sequence IN (1, 2)),
            ADD CONSTRAINT reactivation_messages_source_check CHECK (source IN ('auto', 'manual')),
            ADD CONSTRAINT reactivation_messages_status_check CHECK (status IN ('sent', 'failed'))
    `);
}

export async function down(knex) {
    await knex.schema.dropTableIfExists('reactivation_messages');
    await knex.schema.alterTable('customers', (table) => table.dropColumn('no_reminders'));
    await knex.raw('ALTER TABLE loyalty_programs DROP CONSTRAINT IF EXISTS loyalty_programs_inactive_days_check');
    await knex.schema.alterTable('loyalty_programs', (table) => {
        for (const c of ['inactive_days', 'reactivation_enabled', 'reactivation_message', 'reactivation_message_empty']) table.dropColumn(c);
    });
}
