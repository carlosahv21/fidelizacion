// FID-48: notificaciones del panel.
//   notifications: un aviso para el equipo de un comercio, o de Rebono para todos
//   los comercios (merchant_id NULL). dedupe_key evita repetirlo: los avisos que se
//   agrupan (p. ej. "clientes nuevos hoy") se actualizan y suben su conteo.
//   notification_reads: quién leyó qué. Una fila = leída por ese usuario.

export async function up(knex) {
    await knex.schema.createTable('notifications', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.uuid('merchant_id').nullable().references('id').inTable('merchants').onDelete('CASCADE');
        table.string('audience', 10).notNullable().defaultTo('owner');
        table.string('kind', 30).notNullable();
        table.string('title', 160).notNullable();
        table.string('body', 500).nullable();
        table.string('link', 300).nullable();
        table.string('dedupe_key', 200).notNullable();
        table.integer('count').notNullable().defaultTo(1);
        table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
        table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
        table.index(['merchant_id', 'updated_at']);
        table.index(['updated_at']);
    });
    await knex.raw(`
        ALTER TABLE notifications
            ADD CONSTRAINT notifications_audience_check CHECK (audience IN ('owner', 'all'))
    `);
    // Un índice único por caso: los del comercio y los de Rebono (merchant_id NULL).
    await knex.raw('CREATE UNIQUE INDEX notifications_merchant_dedupe_unique ON notifications (merchant_id, dedupe_key) WHERE merchant_id IS NOT NULL');
    await knex.raw('CREATE UNIQUE INDEX notifications_global_dedupe_unique ON notifications (dedupe_key) WHERE merchant_id IS NULL');

    await knex.schema.createTable('notification_reads', (table) => {
        table.uuid('notification_id').notNullable().references('id').inTable('notifications').onDelete('CASCADE');
        table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
        table.timestamp('read_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
        table.primary(['notification_id', 'user_id']);
        table.index(['user_id']);
    });
}

export async function down(knex) {
    await knex.schema.dropTableIfExists('notification_reads');
    await knex.schema.dropTableIfExists('notifications');
}
