// FID-35: panel de superadministrador.
//   admin_actions: registro de lo que hace el superadmin (suspender, reactivar,
//   restablecer contraseña, crear comercio, avisos). Nunca guarda contraseñas.
//   merchants: motivo y fecha de la suspensión vigente.

export async function up(knex) {
    await knex.schema.createTable('admin_actions', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.uuid('admin_user_id').nullable().references('id').inTable('users').onDelete('SET NULL');
        table.string('action', 40).notNullable();
        table.uuid('merchant_id').nullable().references('id').inTable('merchants').onDelete('SET NULL');
        table.jsonb('detail').notNullable().defaultTo('{}');
        table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
        table.index(['created_at']);
        table.index(['merchant_id', 'created_at']);
    });

    await knex.schema.alterTable('merchants', (table) => {
        table.string('suspended_reason', 300).nullable();
        table.timestamp('suspended_at', { useTz: true }).nullable();
    });
}

export async function down(knex) {
    await knex.schema.alterTable('merchants', (table) => {
        table.dropColumn('suspended_reason');
        table.dropColumn('suspended_at');
    });
    await knex.schema.dropTableIfExists('admin_actions');
}
