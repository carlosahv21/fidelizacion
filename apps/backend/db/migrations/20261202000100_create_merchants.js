// Los comercios son la raíz del multi-tenant: nacen antes que todo para que
// cada tabla del comercio declare su FK merchant_id en su propia migración.
// gen_random_uuid() es nativo desde PostgreSQL 13 (no requiere extensiones).

export async function up(knex) {
    await knex.schema.createTable('merchants', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.string('name', 150).notNullable();
        // Enlace público del QR de registro: /r/<slug>
        table.string('slug', 80).notNullable().unique();
        table.string('status', 20).notNullable().defaultTo('active');
        table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
        table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    });

    await knex.raw(`
        ALTER TABLE merchants
            ADD CONSTRAINT merchants_status_check CHECK (status IN ('active', 'suspended')),
            ADD CONSTRAINT merchants_slug_format_check CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
    `);
}

export async function down(knex) {
    await knex.schema.dropTableIfExists('merchants');
}
